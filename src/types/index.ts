/**
 * AnchorFlow SDK – Core Types
 * Stellar SEP protocol types: SEP-1, SEP-6, SEP-10, SEP-12, SEP-24, SEP-31, SEP-38
 */

// ─── SDK Config ────────────────────────────────────────────────────────────

export interface AnchorFlowConfig {
  network: StellarNetwork;
  jwtToken?: string;
  horizonUrl?: string;
  tomlCacheTtl?: number;
  sessionCacheTtl?: number;
  pollingInterval?: number;
  maxPollingAttempts?: number;
}

export type StellarNetwork = 'mainnet' | 'testnet';

// ─── SEP-1: stellar.toml ───────────────────────────────────────────────────

export interface StellarToml {
  ACCOUNTS?: string[];
  VERSION?: string;
  NETWORK_PASSPHRASE?: string;
  FEDERATION_SERVER?: string;
  AUTH_SERVER?: string;
  TRANSFER_SERVER?: string;
  TRANSFER_SERVER_SEP0024?: string;
  KYC_SERVER?: string;
  WEB_AUTH_ENDPOINT?: string;
  DIRECT_PAYMENT_SERVER?: string;
  QUOTE_SERVER?: string;
  SIGNING_KEY?: string;
  CURRENCIES?: TomlCurrency[];
  DOCUMENTATION?: Record<string, string>;
}

export interface TomlCurrency {
  code: string;
  issuer?: string;
  status?: string;
  is_anchor_coin?: boolean;
  display_decimals?: number;
  name?: string;
  desc?: string;
  image?: string;
  anchor_asset_type?: 'fiat' | 'crypto' | 'stock' | 'bond' | 'commodity' | 'realestate' | 'other';
  anchor_asset?: string;
  redemption_instructions?: string;
}

// ─── SEP-10: Web Authentication ────────────────────────────────────────────

export interface Sep10AuthResult {
  token: string;
  expiresAt: Date;
  account: string;
  anchorDomain: string;
}

export interface Sep10ChallengeResponse {
  transaction: string;
  network_passphrase: string;
}

export interface Sep10Options {
  account: string;
  memo?: string;
  signTransaction: (xdr: string, networkPassphrase: string) => Promise<string>;
}

// ─── SEP-12: KYC ──────────────────────────────────────────────────────────

export type KycStatus = 'NEEDS_INFO' | 'PENDING' | 'ACCEPTED' | 'PROCESSING' | 'REJECTED' | 'EXPIRED';

export interface KycField {
  type: 'string' | 'binary' | 'number' | 'date';
  description?: string;
  choices?: string[];
  optional?: boolean;
}

export interface KycCustomerInfo {
  id?: string;
  status?: KycStatus;
  fields?: Record<string, KycField>;
  provided_fields?: Record<string, KycField & { status?: string; error?: string }>;
  message?: string;
}

export interface KycCustomerData {
  account?: string;
  memo?: string;
  memo_type?: 'id' | 'hash' | 'text';
  [key: string]: string | number | Blob | undefined;
}

// ─── SEP-6: Programmatic Deposit & Withdrawal ─────────────────────────────

export type TransactionStatus =
  | 'incomplete'
  | 'pending_user_transfer_start'
  | 'pending_user_transfer_complete'
  | 'pending_external'
  | 'pending_anchor'
  | 'pending_stellar'
  | 'pending_trust'
  | 'pending_user'
  | 'completed'
  | 'refunded'
  | 'expired'
  | 'error'
  | 'no_market'
  | 'too_small'
  | 'too_large';

export interface DepositRequest {
  assetCode: string;
  assetIssuer?: string;
  account: string;
  memo?: string;
  memoType?: 'id' | 'hash' | 'text';
  amount?: string;
  emailAddress?: string;
  type?: string;
  walletName?: string;
  walletUrl?: string;
  lang?: string;
  claimableBalanceSupported?: boolean;
  customerId?: string;
  locationId?: string;
  quoteId?: string;
  [key: string]: string | boolean | undefined;
}

export interface WithdrawRequest {
  assetCode: string;
  assetIssuer?: string;
  type: string;
  dest?: string;
  destExtra?: string;
  account?: string;
  memo?: string;
  memoType?: 'id' | 'hash' | 'text';
  amount?: string;
  emailAddress?: string;
  walletName?: string;
  walletUrl?: string;
  lang?: string;
  customerId?: string;
  locationId?: string;
  quoteId?: string;
  [key: string]: string | undefined;
}

export interface DepositResponse {
  how: string;
  id: string;
  instructions?: Record<string, { value: string; description: string }>;
  eta?: number;
  minAmount?: number;
  maxAmount?: number;
  feeFixed?: number;
  feePercent?: number;
  extraInfo?: { message?: string };
}

export interface WithdrawResponse {
  account_id: string;
  id: string;
  memo?: string;
  memo_type?: string;
  eta?: number;
  minAmount?: number;
  maxAmount?: number;
  feeFixed?: number;
  feePercent?: number;
  extraInfo?: { message?: string };
}

// ─── SEP-24: Interactive Flow ──────────────────────────────────────────────

export interface Sep24DepositRequest {
  assetCode: string;
  assetIssuer?: string;
  account?: string;
  lang?: string;
  amount?: string;
  claimableBalanceSupported?: boolean;
  customerId?: string;
  quoteId?: string;
  [key: string]: string | boolean | undefined;
}

export interface Sep24WithdrawRequest {
  assetCode: string;
  assetIssuer?: string;
  account?: string;
  lang?: string;
  amount?: string;
  customerId?: string;
  quoteId?: string;
  [key: string]: string | undefined;
}

export interface Sep24InteractiveResponse {
  type: 'interactive_customer_info_needed';
  url: string;
  id: string;
}

// ─── SEP-31: Cross-Border Payments ────────────────────────────────────────

export interface Sep31SendRequest {
  amount: string;
  assetCode: string;
  assetIssuer: string;
  senderId: string;
  receiverId: string;
  quoteId?: string;
  fields?: {
    transaction?: Record<string, string>;
    sender?: Record<string, string>;
    receiver?: Record<string, string>;
  };
  lang?: string;
}

export interface Sep31SendResponse {
  id: string;
  stellar_account_id: string;
  stellar_memo_type: string;
  stellar_memo: string;
}

// ─── SEP-38: Quote / Exchange ─────────────────────────────────────────────

export interface Sep38Asset {
  asset: string;
  country_codes?: string[];
  sell_delivery_methods?: Sep38DeliveryMethod[];
  buy_delivery_methods?: Sep38DeliveryMethod[];
}

export interface Sep38DeliveryMethod {
  name: string;
  description: string;
}

export interface Sep38Info {
  assets: Sep38Asset[];
}

export type Sep38Context = 'sep6' | 'sep31';

export interface Sep38PriceRequest {
  sellAsset: string;
  buyAsset: string;
  sellAmount?: string;
  buyAmount?: string;
  countryCode?: string;
  context: Sep38Context;
}

export interface Sep38PriceResponse {
  total_price: string;
  price: string;
  sell_amount: string;
  buy_amount: string;
  fee: {
    total: string;
    asset: string;
    details?: Array<{ name: string; amount: string; description?: string }>;
  };
}

export interface Sep38PricesRequest {
  sellAsset: string;
  sellAmount: string;
  countryCode?: string;
  context?: Sep38Context;
}

export interface Sep38PricesResponse {
  buy_assets: Array<{
    asset: string;
    price: string;
    decimals: number;
  }>;
}

export interface Sep38QuoteRequest {
  sellAsset: string;
  buyAsset: string;
  context: Sep38Context;
  sellAmount?: string;
  buyAmount?: string;
  expireAfter?: string;
  sellDeliveryMethod?: string;
  buyDeliveryMethod?: string;
  countryCode?: string;
}

export interface Sep38Quote {
  id: string;
  expires_at: string;
  total_price: string;
  price: string;
  sell_asset: string;
  buy_asset: string;
  sell_amount: string;
  buy_amount: string;
  fee: {
    total: string;
    asset: string;
    details?: Array<{ name: string; amount: string; description?: string }>;
  };
}

// ─── Transaction ──────────────────────────────────────────────────────────

export interface AnchorTransaction {
  id: string;
  kind: 'deposit' | 'withdrawal' | 'deposit-exchange' | 'withdrawal-exchange' | 'send';
  status: TransactionStatus;
  status_eta?: number;
  more_info_url?: string;
  amount_in?: string;
  amount_in_asset?: string;
  amount_out?: string;
  amount_out_asset?: string;
  amount_fee?: string;
  amount_fee_asset?: string;
  fee_details?: { total: string; asset: string; details?: Array<{ name: string; amount: string }> };
  started_at: string;
  completed_at?: string;
  updated_at?: string;
  stellar_transaction_id?: string;
  external_transaction_id?: string;
  message?: string;
  to?: string;
  from?: string;
  deposit_memo?: string;
  deposit_memo_type?: string;
  claimable_balance_id?: string;
  required_info_message?: string;
  required_info_updates?: Record<string, { description: string; choices?: string[] }>;
}

// ─── Polling ──────────────────────────────────────────────────────────────

export interface PollingOptions {
  interval?: number;
  maxAttempts?: number;
  onStatusChange?: (transaction: AnchorTransaction) => void;
  onError?: (error: Error) => void;
}

export type PollingResult =
  | { status: 'completed'; transaction: AnchorTransaction }
  | { status: 'error'; transaction: AnchorTransaction; message: string }
  | { status: 'timeout'; transaction: AnchorTransaction }
  | { status: 'refunded'; transaction: AnchorTransaction };

// ─── Protocol Router ──────────────────────────────────────────────────────

export type SepProtocol = 'SEP-6' | 'SEP-24' | 'SEP-31';

export interface AnchorCapabilities {
  sep6: boolean;
  sep10: boolean;
  sep12: boolean;
  sep24: boolean;
  sep31: boolean;
  sep38: boolean;
  preferredDepositProtocol: 'SEP-6' | 'SEP-24';
}

// ─── Anchor Info ──────────────────────────────────────────────────────────

export interface AnchorInfo {
  domain: string;
  toml: StellarToml;
  capabilities: AnchorCapabilities;
}

export interface Sep6Info {
  deposit?: Record<string, Sep6AssetInfo>;
  withdraw?: Record<string, Sep6AssetInfo>;
  fee?: { enabled: boolean; description?: string };
  transaction?: { enabled: boolean; description?: string };
  transactions?: { enabled: boolean; description?: string };
}

export interface Sep6AssetInfo {
  enabled: boolean;
  min_amount?: number;
  max_amount?: number;
  fee_fixed?: number;
  fee_percent?: number;
  fee_minimum?: number;
  fields?: Record<string, { description: string; choices?: string[]; optional?: boolean }>;
}