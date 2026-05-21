import { HttpClient } from '../utils/http';
import { Cache } from '../utils/cache';
import { TomlError } from '../errors';
import type { StellarToml, AnchorCapabilities, AnchorInfo } from '../types';

function parseTomlValue(raw: string): unknown {
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const num = Number(raw);
  if (!isNaN(num) && raw !== '') return num;
  if (raw.startsWith('[') && raw.endsWith(']')) {
    const inner = raw.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((v) => parseTomlValue(v.trim()));
  }
  return raw;
}

function parseToml(raw: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = raw.split('\n');
  let currentSection: string | null = null;
  let currentArray: Record<string, unknown>[] | null = null;
  let currentArrayKey: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('[[') && line.endsWith(']]')) {
      currentArrayKey = line.slice(2, -2).trim();
      if (!result[currentArrayKey]) {
        currentArray = [];
        result[currentArrayKey] = currentArray;
      } else {
        currentArray = result[currentArrayKey] as Record<string, unknown>[];
      }
      currentSection = null;
      currentArray.push({});
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']') && !line.startsWith('[[')) {
      currentSection = line.slice(1, -1).trim();
      currentArray = null;
      currentArrayKey = null;
      if (!result[currentSection]) result[currentSection] = {};
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    const value = parseTomlValue(rawValue);

    if (currentArray && currentArrayKey) {
      const lastEntry = currentArray[currentArray.length - 1];
      if (lastEntry) lastEntry[key] = value;
    } else if (currentSection) {
      (result[currentSection] as Record<string, unknown>)[key] = value;
    } else {
      result[key] = value;
    }
  }

  return result;
}

export class Sep1Client {
  private readonly http: HttpClient;
  private readonly cache: Cache<StellarToml>;

  constructor(http: HttpClient, cacheTtlMs: number = 300_000) {
    this.http = http;
    this.cache = new Cache<StellarToml>(cacheTtlMs);
  }

  async fetchToml(anchorDomain: string): Promise<StellarToml> {
    const cacheKey = `toml:${anchorDomain}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const url = `https://${anchorDomain}/.well-known/stellar.toml`;
    let raw: string;
    try {
      raw = await this.http.get<string>(url);
    } catch (error) {
      throw new TomlError('TOML_FETCH_FAILED', `Failed to fetch stellar.toml from ${anchorDomain}`, {
        anchorDomain,
        originalError: error,
      });
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = parseToml(raw);
    } catch (error) {
      throw new TomlError('TOML_PARSE_FAILED', `Failed to parse stellar.toml from ${anchorDomain}`, {
        anchorDomain,
        originalError: error,
      });
    }

    const toml = parsed as StellarToml;
    this.cache.set(cacheKey, toml);
    return toml;
  }

  detectCapabilities(toml: StellarToml): AnchorCapabilities {
    const sep6 = !!toml.TRANSFER_SERVER;
    const sep10 = !!toml.WEB_AUTH_ENDPOINT;
    const sep12 = !!toml.KYC_SERVER;
    const sep24 = !!toml.TRANSFER_SERVER_SEP0024;
    const sep31 = !!toml.DIRECT_PAYMENT_SERVER;
    const sep38 = !!toml.QUOTE_SERVER;
    const preferredDepositProtocol: 'SEP-6' | 'SEP-24' = sep24 ? 'SEP-24' : 'SEP-6';
    return { sep6, sep10, sep12, sep24, sep31, sep38, preferredDepositProtocol };
  }

  async getAnchorInfo(anchorDomain: string): Promise<AnchorInfo> {
    const toml = await this.fetchToml(anchorDomain);
    const capabilities = this.detectCapabilities(toml);
    return { domain: anchorDomain, toml, capabilities };
  }

  requireTomlField<K extends keyof StellarToml>(
    toml: StellarToml,
    field: K,
    anchorDomain: string
  ): NonNullable<StellarToml[K]> {
    const value = toml[field];
    if (!value) {
      throw new TomlError(
        'TOML_MISSING_FIELD',
        `stellar.toml from ${anchorDomain} is missing required field: ${field}`,
        { anchorDomain }
      );
    }
    return value as NonNullable<StellarToml[K]>;
  }

  invalidateCache(anchorDomain: string): void {
    this.cache.delete(`toml:${anchorDomain}`);
  }

  clearCache(): void {
    this.cache.clear();
  }
}