/**
 * AnchorFlow SDK – SEP-24: Interactive Deposit & Withdrawal
 */

import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import { validate, Schemas } from '../utils/validation';
import type {
  Sep24DepositRequest,
  Sep24WithdrawRequest,
  Sep24InteractiveResponse,
  AnchorTransaction,
  StellarToml,
} from '../types';

export class Sep24Client {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async deposit(
    toml: StellarToml,
    request: Sep24DepositRequest,
    jwtToken: string
  ): Promise<Sep24InteractiveResponse> {
    const transferServer = toml.TRANSFER_SERVER_SEP0024;
    if (!transferServer) {
      throw new TransactionError('SEP24_INIT_FAILED', 'Anchor does not support SEP-24');
    }

    const formData = this.buildFormData({
      asset_code: request.assetCode,
      asset_issuer: request.assetIssuer,
      account: request.account,
      lang: request.lang,
      amount: request.amount,
      claimable_balance_supported: request.claimableBalanceSupported?.toString(),
      customer_id: request.customerId,
      quote_id: request.quoteId,
    });

    try {
      const raw = await this.http.postForm<unknown>(
        `${transferServer}/transactions/deposit/interactive`,
        formData,
        { jwtToken }
      );
      return validate(
        Schemas.Sep24InteractiveResponse,
        raw,
        'SEP-24 POST /transactions/deposit/interactive'
      );
    } catch (error) {
      if (error instanceof TransactionError) throw error;
      throw new TransactionError('SEP24_INIT_FAILED', 'SEP-24 deposit initialization failed', {
        originalError: error,
      });
    }
  }

  async withdraw(
    toml: StellarToml,
    request: Sep24WithdrawRequest,
    jwtToken: string
  ): Promise<Sep24InteractiveResponse> {
    const transferServer = toml.TRANSFER_SERVER_SEP0024;
    if (!transferServer) {
      throw new TransactionError('SEP24_INIT_FAILED', 'Anchor does not support SEP-24');
    }

    const formData = this.buildFormData({
      asset_code: request.assetCode,
      asset_issuer: request.assetIssuer,
      account: request.account,
      lang: request.lang,
      amount: request.amount,
      customer_id: request.customerId,
      quote_id: request.quoteId,
    });

    try {
      const raw = await this.http.postForm<unknown>(
        `${transferServer}/transactions/withdraw/interactive`,
        formData,
        { jwtToken }
      );
      return validate(
        Schemas.Sep24InteractiveResponse,
        raw,
        'SEP-24 POST /transactions/withdraw/interactive'
      );
    } catch (error) {
      if (error instanceof TransactionError) throw error;
      throw new TransactionError('SEP24_INIT_FAILED', 'SEP-24 withdrawal initialization failed', {
        originalError: error,
      });
    }
  }

  async getTransaction(
    toml: StellarToml,
    transactionId: string,
    jwtToken: string
  ): Promise<AnchorTransaction> {
    const transferServer = toml.TRANSFER_SERVER_SEP0024;
    if (!transferServer) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        'Anchor does not support SEP-24'
      );
    }
    try {
      const response = await this.http.get<{ transaction: AnchorTransaction }>(
        `${transferServer}/transaction`,
        { params: { id: transactionId }, jwtToken }
      );
      return response.transaction;
    } catch (error) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        `Failed to fetch SEP-24 transaction ${transactionId}`,
        { transactionId, originalError: error }
      );
    }
  }

  async getTransactions(
    toml: StellarToml,
    params: {
      assetCode: string;
      noOlderThan?: string;
      limit?: number;
      kind?: 'deposit' | 'withdrawal';
      pagingId?: string;
      lang?: string;
    },
    jwtToken: string
  ): Promise<AnchorTransaction[]> {
    const transferServer = toml.TRANSFER_SERVER_SEP0024;
    if (!transferServer) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        'Anchor does not support SEP-24'
      );
    }
    try {
      const response = await this.http.get<{ transactions: AnchorTransaction[] }>(
        `${transferServer}/transactions`,
        {
          params: {
            asset_code: params.assetCode,
            no_older_than: params.noOlderThan,
            limit: params.limit?.toString(),
            kind: params.kind,
            paging_id: params.pagingId,
            lang: params.lang,
          },
          jwtToken,
        }
      );
      return response.transactions;
    } catch (error) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        'Failed to fetch SEP-24 transactions',
        { originalError: error }
      );
    }
  }

  private buildFormData(
    raw: Record<string, string | undefined>
  ): Record<string, string | undefined> {
    const params: Record<string, string | undefined> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value !== undefined) params[key] = value;
    }
    return params;
  }
}