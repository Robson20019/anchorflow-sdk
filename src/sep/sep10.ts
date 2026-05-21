/**
 * AnchorFlow SDK – SEP-10: Web Authentication
 */

import { HttpClient } from '../utils/http';
import { Cache } from '../utils/cache';
import { AuthError } from '../errors';
import { validate, Schemas } from '../utils/validation';
import type { Sep10AuthResult, Sep10ChallengeResponse, StellarToml } from '../types';

export interface Sep10Options {
  account: string;
  memo?: string;
  signTransaction: (xdr: string, networkPassphrase: string) => Promise<string>;
}

export class Sep10Client {
  private readonly http: HttpClient;
  private readonly cache: Cache<Sep10AuthResult>;

  constructor(http: HttpClient, cacheTtlMs: number = 3_600_000) {
    this.http = http;
    this.cache = new Cache<Sep10AuthResult>(cacheTtlMs);
  }

  async authenticate(toml: StellarToml, options: Sep10Options): Promise<Sep10AuthResult> {
    const webAuthEndpoint = toml.WEB_AUTH_ENDPOINT;
    if (!webAuthEndpoint) {
      throw new AuthError(
        'AUTH_CHALLENGE_FAILED',
        'Anchor does not support SEP-10 (WEB_AUTH_ENDPOINT missing from stellar.toml)'
      );
    }

    const cacheKey = `auth:${webAuthEndpoint}:${options.account}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > new Date()) return cached;

    // Step 1: Fetch challenge
    let challenge: Sep10ChallengeResponse;
    try {
      const raw = await this.http.get<unknown>(webAuthEndpoint, {
        params: {
          account: options.account,
          ...(options.memo ? { memo: options.memo } : {}),
        },
      });
      challenge = validate(Schemas.Sep10Challenge, raw, 'SEP-10 GET /auth');
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('AUTH_CHALLENGE_FAILED', 'Failed to fetch SEP-10 challenge', {
        originalError: error,
      });
    }

    // Step 2: Sign challenge
    let signedXdr: string;
    try {
      signedXdr = await options.signTransaction(
        challenge.transaction,
        challenge.network_passphrase
      );
    } catch (error) {
      throw new AuthError('AUTH_SIGN_FAILED', 'Failed to sign SEP-10 challenge transaction', {
        originalError: error,
      });
    }

    // Step 3: Submit signed transaction
    let tokenResponse: { token: string };
    try {
      const raw = await this.http.post<unknown>(webAuthEndpoint, {
        transaction: signedXdr,
      });
      tokenResponse = validate(Schemas.Sep10Token, raw, 'SEP-10 POST /auth');
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('AUTH_SUBMIT_FAILED', 'Failed to submit signed challenge to anchor', {
        originalError: error,
      });
    }

    const expiresAt = this.extractTokenExpiry(tokenResponse.token);
    const domain = this.extractDomain(webAuthEndpoint);

    const result: Sep10AuthResult = {
      token: tokenResponse.token,
      expiresAt,
      account: options.account,
      anchorDomain: domain,
    };

    this.cache.set(cacheKey, result);
    return result;
  }

  isTokenValid(authResult: Sep10AuthResult): boolean {
    return authResult.expiresAt > new Date(Date.now() + 60_000);
  }

  invalidateSession(webAuthEndpoint: string, account: string): void {
    this.cache.delete(`auth:${webAuthEndpoint}:${account}`);
  }

  clearAllSessions(): void {
    this.cache.clear();
  }

  private extractTokenExpiry(token: string): Date {
    try {
      const payload = token.split('.')[1];
      if (!payload) return new Date(Date.now() + 3_600_000);
      const decoded = JSON.parse(
        Buffer.from(payload, 'base64').toString('utf-8')
      ) as { exp?: number };
      if (decoded.exp) return new Date(decoded.exp * 1000);
    } catch {
      // Fall through
    }
    return new Date(Date.now() + 3_600_000);
  }

  private extractDomain(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  }
}