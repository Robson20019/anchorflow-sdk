import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import type { Sep31SendRequest, Sep31SendResponse, AnchorTransaction, StellarToml } from '../types';

export interface Sep31Info {
  receive?: {
    [asset: string]: {
      enabled: boolean;
      min_amount?: number;
      max_amount?: number;
      sender_sep12_type?: string;
      receiver_sep12_type?: string;
      fields?: {
        transaction?: { [key: string]: { description: string; optional?: boolean } };
        sender?: { [key: string]: { description: string; optional?: boolean } };
        receiver?: { [key: string]: { description: string; optional?: boolean } };
      };
    };
  };
}

export class Sep31Client {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async getInfo(toml: StellarToml, jwtToken?: string): Promise<Sep31Info> {
    const server = toml.DIRECT_PAYMENT_SERVER;
    if (!server) {
      throw new TransactionError('SEP31_SEND_FAILED', 'Anchor does not support SEP-31');
    }
    try {
      return await this.http.get<Sep31Info>(`${server}/info`, { jwtToken });
    } catch (error) {
      throw new TransactionError('SEP31_SEND_FAILED', 'Failed to fetch SEP-31 info', { originalError: error });
    }
  }

  async send(toml: StellarToml, request: Sep31SendRequest, jwtToken: string): Promise<Sep31SendResponse> {
    const server = toml.DIRECT_PAYMENT_SERVER;
    if (!server) {
      throw new TransactionError('SEP31_SEND_FAILED', 'Anchor does not support SEP-31');
    }
    const body = {
      amount: request.amount,
      asset_code: request.assetCode,
      asset_issuer: request.assetIssuer,
      sender_id: request.senderId,
      receiver_id: request.receiverId,
      quote_id: request.quoteId,
      fields: request.fields,
      lang: request.lang,
    };
    try {
      return await this.http.post<Sep31SendResponse>(`${server}/transactions`, body, { jwtToken });
    } catch (error) {
      throw new TransactionError('SEP31_SEND_FAILED', 'SEP-31 send request failed', { originalError: error });
    }
  }

  async getTransaction(toml: StellarToml, transactionId: string, jwtToken: string): Promise<AnchorTransaction> {
    const server = toml.DIRECT_PAYMENT_SERVER;
    if (!server) {
      throw new TransactionError('TRANSACTION_FETCH_FAILED', 'Anchor does not support SEP-31');
    }
    try {
      const response = await this.http.get<{ transaction: AnchorTransaction }>(
        `${server}/transactions/${transactionId}`,
        { jwtToken }
      );
      return response.transaction;
    } catch (error) {
      throw new TransactionError('TRANSACTION_FETCH_FAILED', `Failed to fetch SEP-31 transaction ${transactionId}`, { transactionId, originalError: error });
    }
  }

  async patchTransaction(
    toml: StellarToml,
    transactionId: string,
    fields: {
      transaction?: { [key: string]: string };
      sender?: { [key: string]: string };
      receiver?: { [key: string]: string };
    },
    jwtToken: string
  ): Promise<void> {
    const server = toml.DIRECT_PAYMENT_SERVER;
    if (!server) {
      throw new TransactionError('TRANSACTION_FETCH_FAILED', 'Anchor does not support SEP-31');
    }
    try {
      await this.http.post(`${server}/transactions/${transactionId}`, { fields }, { jwtToken });
    } catch (error) {
      throw new TransactionError('TRANSACTION_FETCH_FAILED', `Failed to patch SEP-31 transaction ${transactionId}`, { transactionId, originalError: error });
    }
  }
}