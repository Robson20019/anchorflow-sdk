/**
 * AnchorFlow SDK – SEP-6: Programmatic Deposit & Withdrawal
 */

import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import type {
  DepositRequest,
  WithdrawRequest,
  DepositResponse,
  WithdrawResponse,
  AnchorTransaction,
  Sep6Info,
  StellarToml,
} from '../types';

export class Sep6Client {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async getInfo(toml: StellarToml, jwtToken?: string): Promise<Sep6Info> {
    const transferServer = toml.TRANSFER_SERVER;
    if (!transferServer) {
      throw new TransactionError(
        'DEPOSIT_FAILED',
        'Anchor does not support SEP-6 (TRANSFER_SERVER missing)'
      );
    }
    try {
      return await this.http.get<Sep6Info>(`${transferServer}/info`, { jwtToken });
    } catch (error) {
      throw new TransactionError('DEPOSIT_FAILED', 'Failed to fetch SEP-6 info', {
        originalError: error,
      });
    }
  }

  async deposit(
    toml: StellarToml,
    request: DepositRequest,
    jwtToken?: string
  ): Promise<DepositResponse> {
    const transferServer = toml.TRANSFER_SERVER;
    if (!transferServer) {
      throw new TransactionError('DEPOSIT_FAILED', 'Anchor does not support SEP-6');
    }

    const params = this.buildParams({
      asset_code: request.assetCode,
      asset_issuer: request.assetIssuer,
      account: request.account,
      memo: request.memo,
      memo_type: request.memoType,
      amount: request.amount,
      email_address: request.emailAddress,
      type: request.type,
      wallet_name: request.walletName,
      wallet_url: request.walletUrl,
      lang: request.lang,
      claimable_balance_supported: request.claimableBalanceSupported?.toString(),
      customer_id: request.customerId,
      location_id: request.locationId,
      quote_id: request.quoteId,
    });

    try {
      return await this.http.get<DepositResponse>(`${transferServer}/deposit`, {
        params,
        jwtToken,
      });
    } catch (error) {
      throw new TransactionError('DEPOSIT_FAILED', 'SEP-6 deposit request failed', {
        originalError: error,
      });
    }
  }

  async withdraw(
    toml: StellarToml,
    request: WithdrawRequest,
    jwtToken?: string
  ): Promise<WithdrawResponse> {
    const transferServer = toml.TRANSFER_SERVER;
    if (!transferServer) {
      throw new TransactionError('WITHDRAW_FAILED', 'Anchor does not support SEP-6');
    }

    const params = this.buildParams({
      asset_code: request.assetCode,
      asset_issuer: request.assetIssuer,
      type: request.type,
      dest: request.dest,
      dest_extra: request.destExtra,
      account: request.account,
      memo: request.memo,
      memo_type: request.memoType,
      amount: request.amount,
      email_address: request.emailAddress,
      wallet_name: request.walletName,
      wallet_url: request.walletUrl,
      lang: request.lang,
      customer_id: request.customerId,
      location_id: request.locationId,
      quote_id: request.quoteId,
    });

    try {
      return await this.http.get<WithdrawResponse>(`${transferServer}/withdraw`, {
        params,
        jwtToken,
      });
    } catch (error) {
      throw new TransactionError('WITHDRAW_FAILED', 'SEP-6 withdrawal request failed', {
        originalError: error,
      });
    }
  }

  async getTransaction(
    toml: StellarToml,
    transactionId: string,
    jwtToken?: string
  ): Promise<AnchorTransaction> {
    const transferServer = toml.TRANSFER_SERVER;
    if (!transferServer) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        'Anchor does not support SEP-6'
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
        `Failed to fetch transaction ${transactionId}`,
        { transactionId, originalError: error }
      );
    }
  }

  async getTransactions(
    toml: StellarToml,
    params: {
      assetCode: string;
      account?: string;
      noOlderThan?: string;
      limit?: number;
      kind?: 'deposit' | 'withdrawal';
      pagingId?: string;
      lang?: string;
    },
    jwtToken?: string
  ): Promise<AnchorTransaction[]> {
    const transferServer = toml.TRANSFER_SERVER;
    if (!transferServer) {
      throw new TransactionError(
        'TRANSACTION_FETCH_FAILED',
        'Anchor does not support SEP-6'
      );
    }
    try {
      const response = await this.http.get<{ transactions: AnchorTransaction[] }>(
        `${transferServer}/transactions`,
        {
          params: {
            asset_code: params.assetCode,
            account: params.account,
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
        'Failed to fetch transactions',
        { originalError: error }
      );
    }
  }

  private buildParams(
    raw: Record<string, string | undefined>
  ): Record<string, string> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value !== undefined) params[key] = value;
    }
    return params;
  }
}