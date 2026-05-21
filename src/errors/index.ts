/**
 * AnchorFlow SDK – Error Classes
 */

export type AnchorFlowErrorCode =
  | 'TOML_FETCH_FAILED'
  | 'TOML_PARSE_FAILED'
  | 'TOML_MISSING_FIELD'
  | 'AUTH_CHALLENGE_FAILED'
  | 'AUTH_SIGN_FAILED'
  | 'AUTH_SUBMIT_FAILED'
  | 'AUTH_TOKEN_EXPIRED'
  | 'KYC_FETCH_FAILED'
  | 'KYC_SUBMIT_FAILED'
  | 'KYC_REJECTED'
  | 'KYC_MISSING_FIELDS'
  | 'DEPOSIT_FAILED'
  | 'WITHDRAW_FAILED'
  | 'SEP24_INIT_FAILED'
  | 'SEP31_SEND_FAILED'
  | 'TRANSACTION_NOT_FOUND'
  | 'TRANSACTION_FETCH_FAILED'
  | 'POLLING_TIMEOUT'
  | 'POLLING_TRANSACTION_ERROR'
  | 'NETWORK_ERROR'
  | 'INVALID_CONFIG'
  | 'ANCHOR_NOT_SUPPORTED'
  | 'PROTOCOL_NOT_SUPPORTED'
  | 'UNKNOWN_ERROR';

export class AnchorFlowError extends Error {
  public readonly code: AnchorFlowErrorCode;
  public readonly anchorDomain?: string;
  public readonly httpStatus?: number;
  public readonly originalError?: unknown;

  constructor(
    code: AnchorFlowErrorCode,
    message: string,
    options?: {
      anchorDomain?: string;
      httpStatus?: number;
      originalError?: unknown;
    }
  ) {
    super(message);
    this.name = 'AnchorFlowError';
    this.code = code;
    this.anchorDomain = options?.anchorDomain;
    this.httpStatus = options?.httpStatus;
    this.originalError = options?.originalError;
  }
}

export class TomlError extends AnchorFlowError {
  constructor(
    code: 'TOML_FETCH_FAILED' | 'TOML_PARSE_FAILED' | 'TOML_MISSING_FIELD',
    message: string,
    options?: { anchorDomain?: string; originalError?: unknown }
  ) {
    super(code, message, options);
    this.name = 'TomlError';
  }
}

export class AuthError extends AnchorFlowError {
  constructor(
    code: 'AUTH_CHALLENGE_FAILED' | 'AUTH_SIGN_FAILED' | 'AUTH_SUBMIT_FAILED' | 'AUTH_TOKEN_EXPIRED',
    message: string,
    options?: { anchorDomain?: string; httpStatus?: number; originalError?: unknown }
  ) {
    super(code, message, options);
    this.name = 'AuthError';
  }
}

export class KycError extends AnchorFlowError {
  public readonly missingFields?: string[];

  constructor(
    code: 'KYC_FETCH_FAILED' | 'KYC_SUBMIT_FAILED' | 'KYC_REJECTED' | 'KYC_MISSING_FIELDS',
    message: string,
    options?: {
      anchorDomain?: string;
      httpStatus?: number;
      originalError?: unknown;
      missingFields?: string[];
    }
  ) {
    super(code, message, options);
    this.name = 'KycError';
    this.missingFields = options?.missingFields;
  }
}

export class TransactionError extends AnchorFlowError {
  public readonly transactionId?: string;

  constructor(
    code: 'DEPOSIT_FAILED' | 'WITHDRAW_FAILED' | 'SEP24_INIT_FAILED' | 'SEP31_SEND_FAILED' | 'TRANSACTION_NOT_FOUND' | 'TRANSACTION_FETCH_FAILED',
    message: string,
    options?: {
      anchorDomain?: string;
      httpStatus?: number;
      originalError?: unknown;
      transactionId?: string;
    }
  ) {
    super(code, message, options);
    this.name = 'TransactionError';
    this.transactionId = options?.transactionId;
  }
}

export class PollingError extends AnchorFlowError {
  public readonly transactionId: string;
  public readonly attempts: number;

  constructor(
    code: 'POLLING_TIMEOUT' | 'POLLING_TRANSACTION_ERROR',
    message: string,
    options: {
      transactionId: string;
      attempts: number;
      anchorDomain?: string;
      originalError?: unknown;
    }
  ) {
    super(code, message, options);
    this.name = 'PollingError';
    this.transactionId = options.transactionId;
    this.attempts = options.attempts;
  }
}

export class NetworkError extends AnchorFlowError {
  constructor(
    message: string,
    options?: { anchorDomain?: string; httpStatus?: number; originalError?: unknown }
  ) {
    super('NETWORK_ERROR', message, options);
    this.name = 'NetworkError';
  }
}

export function isAnchorFlowError(error: unknown): error is AnchorFlowError {
  return error instanceof AnchorFlowError;
}