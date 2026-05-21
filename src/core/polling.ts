import { PollingError } from '../errors';
import type {
  AnchorTransaction,
  TransactionStatus,
  PollingOptions,
  PollingResult,
  StellarToml,
} from '../types';

const TERMINAL_STATUSES: TransactionStatus[] = [
  'completed',
  'error',
  'refunded',
  'expired',
  'no_market',
  'too_small',
  'too_large',
];

const ERROR_STATUSES: TransactionStatus[] = [
  'error',
  'no_market',
  'too_small',
  'too_large',
];

export type TransactionFetcher = (
  toml: StellarToml,
  transactionId: string,
  jwtToken?: string
) => Promise<AnchorTransaction>;

export class PollingEngine {
  private readonly defaultInterval: number;
  private readonly defaultMaxAttempts: number;

  constructor(defaultInterval: number = 5_000, defaultMaxAttempts: number = 120) {
    this.defaultInterval = defaultInterval;
    this.defaultMaxAttempts = defaultMaxAttempts;
  }

  async poll(
    toml: StellarToml,
    transactionId: string,
    fetcher: TransactionFetcher,
    jwtToken?: string,
    options: PollingOptions = {}
  ): Promise<PollingResult> {
    const interval = options.interval ?? this.defaultInterval;
    const maxAttempts = options.maxAttempts ?? this.defaultMaxAttempts;

    let lastStatus: TransactionStatus | undefined;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const transaction = await fetcher(toml, transactionId, jwtToken);

        if (transaction.status !== lastStatus) {
          lastStatus = transaction.status;
          options.onStatusChange?.(transaction);
        }

        if (TERMINAL_STATUSES.includes(transaction.status)) {
          if (transaction.status === 'refunded') {
            return { status: 'refunded', transaction };
          }
          if (ERROR_STATUSES.includes(transaction.status)) {
            return {
              status: 'error',
              transaction,
              message: transaction.message ?? `Transaction ended with status: ${transaction.status}`,
            };
          }
          return { status: 'completed', transaction };
        }
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        options.onError?.(err);

        if (attempt === maxAttempts - 1) {
          throw new PollingError(
            'POLLING_TRANSACTION_ERROR',
            `Polling failed after ${attempt + 1} attempts: ${err.message}`,
            { transactionId, attempts: attempt + 1, originalError: error }
          );
        }
      }

      if (attempt < maxAttempts - 1) {
        await this.sleep(interval);
      }
    }

    throw new PollingError(
      'POLLING_TIMEOUT',
      `Polling timed out after ${maxAttempts} attempts for transaction ${transactionId}`,
      { transactionId, attempts: maxAttempts }
    );
  }

  static isTerminal(status: TransactionStatus): boolean {
    return TERMINAL_STATUSES.includes(status);
  }

  static isError(status: TransactionStatus): boolean {
    return ERROR_STATUSES.includes(status);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}