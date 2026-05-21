/**
 * AnchorFlow SDK
 * TypeScript SDK for Stellar anchor integration
 * SEP-1, SEP-6, SEP-10, SEP-12, SEP-24, SEP-31, SEP-38
 */

// ─── Cliente principal ────────────────────────────────────────────────────
export { AnchorFlow } from './core/anchorflow';

// ─── Módulos SEP (uso avançado direto) ───────────────────────────────────
export { Sep1Client } from './sep/sep1';
export { Sep10Client } from './sep/sep10';
export { Sep12Client } from './sep/sep12';
export { Sep6Client } from './sep/sep6';
export { Sep24Client } from './sep/sep24';
export { Sep31Client } from './sep/sep31';
export { Sep38Client } from './sep/sep38';

// ─── Utilitários core ─────────────────────────────────────────────────────
export { PollingEngine } from './core/polling';
export { ProtocolRouter } from './core/router';
export { AnchorFlowEventEmitter } from './core/events';
export { HttpClient } from './utils/http';
export { Cache } from './utils/cache';
export { validate, Schemas } from './utils/validation';

// ─── Tipos de eventos ─────────────────────────────────────────────────────
export type {
  AnchorFlowEvent,
  AnchorFlowEventMap,
  AnchorFlowEventPayload,
  AnchorFlowListener,
} from './core/events';

// ─── Classes de erro ──────────────────────────────────────────────────────
export {
  AnchorFlowError,
  TomlError,
  AuthError,
  KycError,
  TransactionError,
  PollingError,
  NetworkError,
  isAnchorFlowError,
} from './errors';

export type { AnchorFlowErrorCode } from './errors';

// ─── Tipos ────────────────────────────────────────────────────────────────
export type {
  // Config
  AnchorFlowConfig,
  StellarNetwork,

  // SEP-1
  StellarToml,
  TomlCurrency,
  AnchorInfo,
  AnchorCapabilities,

  // SEP-10
  Sep10AuthResult,
  Sep10ChallengeResponse,
  Sep10Options,

  // SEP-12
  KycStatus,
  KycField,
  KycCustomerInfo,
  KycCustomerData,

  // SEP-6
  DepositRequest,
  WithdrawRequest,
  DepositResponse,
  WithdrawResponse,
  Sep6Info,
  Sep6AssetInfo,

  // SEP-24
  Sep24DepositRequest,
  Sep24WithdrawRequest,
  Sep24InteractiveResponse,

  // SEP-31
  Sep31SendRequest,
  Sep31SendResponse,

  // SEP-38
  Sep38Asset,
  Sep38DeliveryMethod,
  Sep38Info,
  Sep38Context,
  Sep38PriceRequest,
  Sep38PriceResponse,
  Sep38PricesRequest,
  Sep38PricesResponse,
  Sep38QuoteRequest,
  Sep38Quote,

  // Transaction
  AnchorTransaction,
  TransactionStatus,

  // Polling
  PollingOptions,
  PollingResult,

  // Router
  SepProtocol,
} from './types';