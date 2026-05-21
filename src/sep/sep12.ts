/**
 * AnchorFlow SDK – SEP-12: KYC (Know Your Customer)
 */

import { HttpClient } from '../utils/http';
import { Cache } from '../utils/cache';
import { KycError } from '../errors';
import type { KycCustomerInfo, KycCustomerData, KycStatus, StellarToml } from '../types';

export class Sep12Client {
  private readonly http: HttpClient;
  private readonly cache: Cache<KycCustomerInfo>;

  constructor(http: HttpClient, cacheTtlMs: number = 3_600_000) {
    this.http = http;
    this.cache = new Cache<KycCustomerInfo>(cacheTtlMs);
  }

  async getCustomer(
    toml: StellarToml,
    jwtToken: string,
    params?: { id?: string; account?: string; memo?: string; type?: string }
  ): Promise<KycCustomerInfo> {
    const kycServer = toml.KYC_SERVER;
    if (!kycServer) {
      throw new KycError(
        'KYC_FETCH_FAILED',
        'Anchor does not support SEP-12 (KYC_SERVER missing)'
      );
    }

    const cacheKey = `kyc:${kycServer}:${params?.account ?? params?.id ?? 'default'}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    try {
      const info = await this.http.get<KycCustomerInfo>(
        `${kycServer}/customer`,
        { params, jwtToken }
      );
      this.cache.set(cacheKey, info);
      return info;
    } catch (error) {
      throw new KycError('KYC_FETCH_FAILED', 'Failed to fetch KYC customer info', {
        originalError: error,
      });
    }
  }

  async putCustomer(
    toml: StellarToml,
    jwtToken: string,
    data: KycCustomerData
  ): Promise<{ id: string }> {
    const kycServer = toml.KYC_SERVER;
    if (!kycServer) {
      throw new KycError(
        'KYC_SUBMIT_FAILED',
        'Anchor does not support SEP-12 (KYC_SERVER missing)'
      );
    }

    const formData: Record<string, string | Blob | undefined> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        formData[key] = typeof value === 'number' ? String(value) : value;
      }
    }

    try {
      const result = await this.http.putMultipart<{ id: string }>(
        `${kycServer}/customer`,
        formData,
        { jwtToken }
      );

      if (data.account) {
        this.cache.delete(`kyc:${kycServer}:${data.account}`);
      }

      return result;
    } catch (error) {
      throw new KycError('KYC_SUBMIT_FAILED', 'Failed to submit KYC customer data', {
        originalError: error,
      });
    }
  }

  isKycApproved(info: KycCustomerInfo): boolean {
    return info.status === 'ACCEPTED';
  }

  getMissingFields(info: KycCustomerInfo): string[] {
    if (!info.fields) return [];
    return Object.entries(info.fields)
      .filter(([, field]) => !field.optional)
      .map(([key]) => key);
  }

  async ensureKycComplete(
    toml: StellarToml,
    jwtToken: string,
    customerData: KycCustomerData
  ): Promise<KycStatus> {
    const info = await this.getCustomer(toml, jwtToken, {
      account: customerData.account as string | undefined,
    });

    if (this.isKycApproved(info)) return 'ACCEPTED';

    if (info.status === 'REJECTED') {
      throw new KycError('KYC_REJECTED', 'KYC has been rejected by the anchor');
    }

    const missing = this.getMissingFields(info);
    if (missing.length > 0) {
      const provided = missing.filter(
        (field) => field in customerData && customerData[field] !== undefined
      );
      if (provided.length < missing.length) {
        throw new KycError(
          'KYC_MISSING_FIELDS',
          `KYC requires additional fields: ${missing
            .filter((f) => !provided.includes(f))
            .join(', ')}`,
          { missingFields: missing }
        );
      }
      await this.putCustomer(toml, jwtToken, customerData);
    }

    const updatedInfo = await this.getCustomer(toml, jwtToken, {
      account: customerData.account as string | undefined,
    });

    return updatedInfo.status ?? 'PENDING';
  }

  invalidateCache(kycServer: string, accountOrId: string): void {
    this.cache.delete(`kyc:${kycServer}:${accountOrId}`);
  }

  clearCache(): void {
    this.cache.clear();
  }
}