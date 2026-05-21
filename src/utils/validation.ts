/**
 * AnchorFlow SDK – Validação com Zod
 * Valida em runtime as respostas dos anchors.
 */

import { z } from 'zod';
import { AnchorFlowError } from '../errors';

// ─── Helper ───────────────────────────────────────────────────────────────

export function validate<T>(
  schema: z.ZodType<T>,
  data: unknown,
  context: string
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new AnchorFlowError(
      'ANCHOR_NOT_SUPPORTED',
      `Anchor response inválida em [${context}]:\n${issues}`
    );
  }
  return result.data;
}

// ─── Schemas compartilhados ───────────────────────────────────────────────

const FeeDetailsSchema = z.array(
  z.object({
    name: z.string(),
    amount: z.string(),
    description: z.string().optional(),
  })
).optional();

const FeeSchema = z.object({
  total: z.string(),
  asset: z.string(),
  details: FeeDetailsSchema,
});

// ─── SEP-1 ────────────────────────────────────────────────────────────────

export const StellarTomlSchema = z.object({
  ACCOUNTS: z.array(z.string()).optional(),
  VERSION: z.string().optional(),
  NETWORK_PASSPHRASE: z.string().optional(),
  FEDERATION_SERVER: z.string().url().optional(),
  AUTH_SERVER: z.string().url().optional(),
  TRANSFER_SERVER: z.string().url().optional(),
  TRANSFER_SERVER_SEP0024: z.string().url().optional(),
  KYC_SERVER: z.string().url().optional(),
  WEB_AUTH_ENDPOINT: z.string().url().optional(),
  DIRECT_PAYMENT_SERVER: z.string().url().optional(),
  QUOTE_SERVER: z.string().url().optional(),
  SIGNING_KEY: z.string().optional(),
  CURRENCIES: z.array(
    z.object({
      code: z.string(),
      issuer: z.string().optional(),
      status: z.string().optional(),
      is_anchor_coin: z.boolean().optional(),
      display_decimals: z.number().optional(),
      name: z.string().optional(),
      desc: z.string().optional(),
      anchor_asset_type: z.enum([
        'fiat','crypto','stock','bond','commodity','realestate','other'
      ]).optional(),
      anchor_asset: z.string().optional(),
    })
  ).optional(),
}).passthrough();

// ─── SEP-10 ───────────────────────────────────────────────────────────────

export const Sep10ChallengeSchema = z.object({
  transaction: z.string().min(1, 'transaction XDR is required'),
  network_passphrase: z.string().min(1, 'network_passphrase is required'),
});

export const Sep10TokenSchema = z.object({
  token: z.string().min(1, 'JWT token is required'),
});

// ─── SEP-12 ───────────────────────────────────────────────────────────────

const KycFieldSchema = z.object({
  type: z.enum(['string', 'binary', 'number', 'date']),
  description: z.string().optional(),
  choices: z.array(z.string()).optional(),
  optional: z.boolean().optional(),
});

export const KycCustomerInfoSchema = z.object({
  id: z.string().optional(),
  status: z.enum([
    'NEEDS_INFO','PENDING','ACCEPTED','PROCESSING','REJECTED','EXPIRED'
  ]).optional(),
  fields: z.record(KycFieldSchema).optional(),
  provided_fields: z.record(
    KycFieldSchema.extend({
      status: z.string().optional(),
      error: z.string().optional(),
    })
  ).optional(),
  message: z.string().optional(),
});

export const KycPutResponseSchema = z.object({
  id: z.string().min(1),
});

// ─── SEP-6 ────────────────────────────────────────────────────────────────

export const Sep6DepositResponseSchema = z.object({
  how: z.string().min(1, '"how" field is required in deposit response'),
  id: z.string().optional(),
  instructions: z.record(
    z.object({ value: z.string(), description: z.string() })
  ).optional(),
  eta: z.number().optional(),
  min_amount: z.number().optional(),
  max_amount: z.number().optional(),
  fee_fixed: z.number().optional(),
  fee_percent: z.number().optional(),
  extra_info: z.object({ message: z.string().optional() }).optional(),
});

export const Sep6WithdrawResponseSchema = z.object({
  account_id: z.string().min(1, '"account_id" field is required in withdraw response'),
  id: z.string().optional(),
  memo: z.string().optional(),
  memo_type: z.string().optional(),
  eta: z.number().optional(),
  fee_fixed: z.number().optional(),
  fee_percent: z.number().optional(),
});

// ─── SEP-24 ───────────────────────────────────────────────────────────────

export const Sep24InteractiveResponseSchema = z.object({
  type: z.literal('interactive_customer_info_needed'),
  url: z.string().url('"url" must be a valid URL in SEP-24 response'),
  id: z.string().min(1, '"id" is required in SEP-24 response'),
});

// ─── SEP-31 ───────────────────────────────────────────────────────────────

export const Sep31SendResponseSchema = z.object({
  id: z.string().min(1, '"id" is required in SEP-31 response'),
  stellar_account_id: z.string().min(1, '"stellar_account_id" is required'),
  stellar_memo_type: z.string().min(1, '"stellar_memo_type" is required'),
  stellar_memo: z.string().min(1, '"stellar_memo" is required'),
});

// ─── SEP-38 ───────────────────────────────────────────────────────────────

export const Sep38PriceResponseSchema = z.object({
  total_price: z.string(),
  price: z.string(),
  sell_amount: z.string(),
  buy_amount: z.string(),
  fee: FeeSchema,
});

export const Sep38PricesResponseSchema = z.object({
  buy_assets: z.array(z.object({
    asset: z.string(),
    price: z.string(),
    decimals: z.number(),
  })),
});

export const Sep38QuoteSchema = z.object({
  id: z.string().min(1, '"id" is required in quote response'),
  expires_at: z.string().min(1, '"expires_at" is required'),
  total_price: z.string(),
  price: z.string(),
  sell_asset: z.string(),
  buy_asset: z.string(),
  sell_amount: z.string(),
  buy_amount: z.string(),
  fee: FeeSchema,
});

// ─── Transaction ──────────────────────────────────────────────────────────

export const AnchorTransactionSchema = z.object({
  id: z.string().min(1, '"id" is required in transaction'),
  kind: z.enum([
    'deposit','withdrawal','deposit-exchange','withdrawal-exchange','send'
  ]),
  status: z.enum([
    'incomplete','pending_user_transfer_start','pending_user_transfer_complete',
    'pending_external','pending_anchor','pending_stellar','pending_trust',
    'pending_user','completed','refunded','expired','error',
    'no_market','too_small','too_large',
  ]),
  status_eta: z.number().optional(),
  more_info_url: z.string().optional(),
  amount_in: z.string().optional(),
  amount_in_asset: z.string().optional(),
  amount_out: z.string().optional(),
  amount_out_asset: z.string().optional(),
  amount_fee: z.string().optional(),
  amount_fee_asset: z.string().optional(),
  started_at: z.string(),
  completed_at: z.string().optional(),
  updated_at: z.string().optional(),
  stellar_transaction_id: z.string().optional(),
  external_transaction_id: z.string().optional(),
  message: z.string().optional(),
  to: z.string().optional(),
  from: z.string().optional(),
  deposit_memo: z.string().optional(),
  deposit_memo_type: z.string().optional(),
  claimable_balance_id: z.string().optional(),
  required_info_message: z.string().optional(),
  required_info_updates: z.record(z.object({
    description: z.string(),
    choices: z.array(z.string()).optional(),
  })).optional(),
}).passthrough();

export const TransactionWrapperSchema = z.object({
  transaction: AnchorTransactionSchema,
});

export const TransactionsWrapperSchema = z.object({
  transactions: z.array(AnchorTransactionSchema),
});

// ─── Namespace de todos os schemas ────────────────────────────────────────

export const Schemas = {
  StellarToml: StellarTomlSchema,
  Sep10Challenge: Sep10ChallengeSchema,
  Sep10Token: Sep10TokenSchema,
  KycCustomerInfo: KycCustomerInfoSchema,
  KycPutResponse: KycPutResponseSchema,
  Sep6DepositResponse: Sep6DepositResponseSchema,
  Sep6WithdrawResponse: Sep6WithdrawResponseSchema,
  Sep24InteractiveResponse: Sep24InteractiveResponseSchema,
  Sep31SendResponse: Sep31SendResponseSchema,
  Sep38PriceResponse: Sep38PriceResponseSchema,
  Sep38PricesResponse: Sep38PricesResponseSchema,
  Sep38Quote: Sep38QuoteSchema,
  AnchorTransaction: AnchorTransactionSchema,
  TransactionWrapper: TransactionWrapperSchema,
  TransactionsWrapper: TransactionsWrapperSchema,
} as const;