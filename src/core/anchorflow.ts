/**
 * AnchorFlow SDK – Main Client
 * Fachada principal que compõe todos os módulos SEP.
 */

import { HttpClient } from '../utils/http';
import { Sep1Client } from '../sep/sep1';
import { Sep10Client } from '../sep/sep10';
import { Sep12Client } from '../sep/sep12';
import { Sep6Client } from '../sep/sep6';
import { Sep24Client } from '../sep/sep24';
import { Sep31Client } from '../sep/sep31';
import { Sep38Client } from '../sep/sep38';
import { PollingEngine } from './polling';
import { ProtocolRouter } from './router';
import { AnchorFlowError, isAnchorFlowError } from '../errors';
import { AnchorFlowEventEmitter } from './events';
import type { AnchorFlowEvent, AnchorFlowListener } from './events';

import type {
  AnchorFlowConfig,
  AnchorInfo,
  Sep10AuthResult,
  Sep10Options,
  KycCustomerInfo,
  KycCustomerData,
  DepositRequest,
  WithdrawRequest,
  DepositResponse,
  WithdrawResponse,
  Sep24DepositRequest,
  Sep24WithdrawRequest,
  Sep24InteractiveResponse,
  Sep31SendRequest,
  Sep31SendResponse,
  AnchorTransaction,
  PollingOptions,
  PollingResult,
  Sep6Info,
  Sep38Info,
  Sep38PriceRequest,
  Sep38PriceResponse,
  Sep38PricesRequest,
  Sep38PricesResponse,
  Sep38QuoteRequest,
  Sep38Quote,
} from '../types';

export class AnchorFlow {
  private readonly http: HttpClient;
  private readonly sep1: Sep1Client;
  private readonly sep10: Sep10Client;
  private readonly sep12: Sep12Client;
  private readonly sep6: Sep6Client;
  private readonly sep24: Sep24Client;
  private readonly sep31: Sep31Client;
  private readonly sep38: Sep38Client;
  private readonly polling: PollingEngine;
  private readonly router: ProtocolRouter;
  private readonly emitter: AnchorFlowEventEmitter;
  private readonly config: Required<AnchorFlowConfig>;

  constructor(config: AnchorFlowConfig) {
    this.validateConfig(config);

    this.config = {
      network: config.network,
      jwtToken: config.jwtToken ?? '',
      horizonUrl: config.horizonUrl ?? this.defaultHorizonUrl(config.network),
      tomlCacheTtl: config.tomlCacheTtl ?? 300_000,
      sessionCacheTtl: config.sessionCacheTtl ?? 3_600_000,
      pollingInterval: config.pollingInterval ?? 5_000,
      maxPollingAttempts: config.maxPollingAttempts ?? 120,
    };

    this.http = new HttpClient();
    this.sep1 = new Sep1Client(this.http, this.config.tomlCacheTtl);
    this.sep10 = new Sep10Client(this.http, this.config.sessionCacheTtl);
    this.sep12 = new Sep12Client(this.http, this.config.sessionCacheTtl);
    this.sep6 = new Sep6Client(this.http);
    this.sep24 = new Sep24Client(this.http);
    this.sep31 = new Sep31Client(this.http);
    this.sep38 = new Sep38Client(this.http);
    this.polling = new PollingEngine(this.config.pollingInterval, this.config.maxPollingAttempts);
    this.router = new ProtocolRouter();
    this.emitter = new AnchorFlowEventEmitter();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Observabilidade — Eventos
  // ══════════════════════════════════════════════════════════════════════════

  on<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): () => void {
    return this.emitter.on(event, listener);
  }

  once<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): () => void {
    return this.emitter.once(event, listener);
  }

  off<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): void {
    this.emitter.off(event, listener);
  }

  removeAllListeners(event?: AnchorFlowEvent): void {
    this.emitter.removeAllListeners(event);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-1: Discovery
  // ══════════════════════════════════════════════════════════════════════════

  async getAnchorInfo(anchorDomain: string): Promise<AnchorInfo> {
    this.emitter.emit('discovery:start', { domain: anchorDomain });
    try {
      const info = await this.sep1.getAnchorInfo(anchorDomain);
      this.emitter.emit('discovery:success', {
        domain: anchorDomain,
        capabilities: info.capabilities,
      });
      return info;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.emitter.emit('discovery:error', { domain: anchorDomain, error: err });
      if (isAnchorFlowError(error)) {
        this.emitter.emit('error', {
          code: error.code,
          message: error.message,
          domain: anchorDomain,
          error: err,
        });
      }
      throw error;
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-10: Autenticação
  // ══════════════════════════════════════════════════════════════════════════

  async authenticate(anchorDomain: string, options: Sep10Options): Promise<Sep10AuthResult> {
    this.emitter.emit('auth:start', { domain: anchorDomain, account: options.account });
    try {
      const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
      this.emitter.emit('auth:challenge', { domain: anchorDomain, account: options.account });
      const auth = await this.sep10.authenticate(toml, options);
      this.emitter.emit('auth:success', {
        domain: anchorDomain,
        account: options.account,
        expiresAt: auth.expiresAt,
      });
      return auth;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.emitter.emit('auth:error', {
        domain: anchorDomain,
        account: options.account,
        error: err,
      });
      if (isAnchorFlowError(error)) {
        this.emitter.emit('error', {
          code: error.code,
          message: error.message,
          domain: anchorDomain,
          error: err,
        });
      }
      throw error;
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-12: KYC
  // ══════════════════════════════════════════════════════════════════════════

  async getKycStatus(
    anchorDomain: string,
    jwtToken: string,
    params?: { id?: string; account?: string; memo?: string }
  ): Promise<KycCustomerInfo> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep12.getCustomer(toml, jwtToken, params);
  }

  async submitKyc(
    anchorDomain: string,
    jwtToken: string,
    data: KycCustomerData
  ): Promise<{ id: string }> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep12.putCustomer(toml, jwtToken, data);
  }

  async ensureKycComplete(
    anchorDomain: string,
    jwtToken: string,
    customerData: KycCustomerData
  ): Promise<string> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep12.ensureKycComplete(toml, jwtToken, customerData);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-6: Programmatic Deposit & Withdrawal
  // ══════════════════════════════════════════════════════════════════════════

  async getSep6Info(anchorDomain: string, jwtToken?: string): Promise<Sep6Info> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep6.getInfo(toml, jwtToken);
  }

  async depositSep6(
    anchorDomain: string,
    request: DepositRequest,
    jwtToken?: string
  ): Promise<DepositResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep6.deposit(toml, request, jwtToken);
  }

  async withdrawSep6(
    anchorDomain: string,
    request: WithdrawRequest,
    jwtToken?: string
  ): Promise<WithdrawResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep6.withdraw(toml, request, jwtToken);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-24: Interactive Deposit & Withdrawal
  // ══════════════════════════════════════════════════════════════════════════

  async depositSep24(
    anchorDomain: string,
    request: Sep24DepositRequest,
    jwtToken: string
  ): Promise<Sep24InteractiveResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep24.deposit(toml, request, jwtToken);
  }

  async withdrawSep24(
    anchorDomain: string,
    request: Sep24WithdrawRequest,
    jwtToken: string
  ): Promise<Sep24InteractiveResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep24.withdraw(toml, request, jwtToken);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-38: Quote / Exchange
  // ══════════════════════════════════════════════════════════════════════════

  async getQuoteInfo(anchorDomain: string, jwtToken?: string): Promise<Sep38Info> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep38.getInfo(toml, jwtToken);
  }

  async getIndicativePrices(
    anchorDomain: string,
    request: Sep38PricesRequest,
    jwtToken?: string
  ): Promise<Sep38PricesResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep38.getPrices(toml, request, jwtToken);
  }

  async getIndicativePrice(
    anchorDomain: string,
    request: Sep38PriceRequest,
    jwtToken?: string
  ): Promise<Sep38PriceResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep38.getPrice(toml, request, jwtToken);
  }

  async requestFirmQuote(
    anchorDomain: string,
    request: Sep38QuoteRequest,
    jwtToken: string
  ): Promise<Sep38Quote> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep38.requestQuote(toml, request, jwtToken);
  }

  async getFirmQuote(
    anchorDomain: string,
    quoteId: string,
    jwtToken: string
  ): Promise<Sep38Quote> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep38.getQuote(toml, quoteId, jwtToken);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SEP-31: Cross-Border Payments
  // ══════════════════════════════════════════════════════════════════════════

  async sendCrossBorder(
    anchorDomain: string,
    request: Sep31SendRequest,
    jwtToken: string
  ): Promise<Sep31SendResponse> {
    const { toml } = await this.sep1.getAnchorInfo(anchorDomain);
    return this.sep31.send(toml, request, jwtToken);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Smart Routing
  // ══════════════════════════════════════════════════════════════════════════

  async smartDeposit(
    anchorDomain: string,
    request: DepositRequest & Sep24DepositRequest,
    jwtToken?: string
  ): Promise<DepositResponse | Sep24InteractiveResponse> {
    const { toml, capabilities } = await this.sep1.getAnchorInfo(anchorDomain);
    const decision = this.router.route(capabilities, 'deposit');

    this.emitter.emit('router:decision', {
      domain: anchorDomain,
      operation: 'deposit',
      protocol: decision.protocol,
      reason: decision.reason,
    });

    if (decision.protocol === 'SEP-24') {
      if (!jwtToken) {
        throw new AnchorFlowError(
          'AUTH_TOKEN_EXPIRED',
          'SEP-24 requires authentication. Provide a jwtToken.'
        );
      }
      return this.sep24.deposit(toml, request, jwtToken);
    }
    return this.sep6.deposit(toml, request, jwtToken);
  }

  async smartWithdraw(
    anchorDomain: string,
    request: WithdrawRequest & Sep24WithdrawRequest,
    jwtToken?: string
  ): Promise<WithdrawResponse | Sep24InteractiveResponse> {
    const { toml, capabilities } = await this.sep1.getAnchorInfo(anchorDomain);
    const decision = this.router.route(capabilities, 'withdraw');

    this.emitter.emit('router:decision', {
      domain: anchorDomain,
      operation: 'withdraw',
      protocol: decision.protocol,
      reason: decision.reason,
    });

    if (decision.protocol === 'SEP-24') {
      if (!jwtToken) {
        throw new AnchorFlowError(
          'AUTH_TOKEN_EXPIRED',
          'SEP-24 requires authentication. Provide a jwtToken.'
        );
      }
      return this.sep24.withdraw(toml, request, jwtToken);
    }
    return this.sep6.withdraw(toml, request, jwtToken);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Transaction Monitoring
  // ══════════════════════════════════════════════════════════════════════════

  async getTransaction(
    anchorDomain: string,
    transactionId: string,
    jwtToken?: string
  ): Promise<AnchorTransaction> {
    const { toml, capabilities } = await this.sep1.getAnchorInfo(anchorDomain);
    if (capabilities.sep24) {
      return this.sep24.getTransaction(toml, transactionId, jwtToken ?? '');
    }
    if (capabilities.sep6) {
      return this.sep6.getTransaction(toml, transactionId, jwtToken);
    }
    if (capabilities.sep31) {
      return this.sep31.getTransaction(toml, transactionId, jwtToken ?? '');
    }
    throw new AnchorFlowError(
      'TRANSACTION_FETCH_FAILED',
      'Anchor has no supported transaction protocol'
    );
  }

  async pollTransaction(
    anchorDomain: string,
    transactionId: string,
    jwtToken?: string,
    options?: PollingOptions
  ): Promise<PollingResult> {
    const { toml, capabilities } = await this.sep1.getAnchorInfo(anchorDomain);

    this.emitter.emit('poll:start', { domain: anchorDomain, transactionId });

    const fetcher = capabilities.sep24
      ? (t: typeof toml, id: string, jwt?: string) =>
          this.sep24.getTransaction(t, id, jwt ?? '')
      : capabilities.sep31
        ? (t: typeof toml, id: string, jwt?: string) =>
            this.sep31.getTransaction(t, id, jwt ?? '')
        : (t: typeof toml, id: string, jwt?: string) =>
            this.sep6.getTransaction(t, id, jwt);

    const result = await this.polling.poll(toml, transactionId, fetcher, jwtToken, {
      ...options,
      onStatusChange: (tx) => {
        this.emitter.emit('poll:status_change', {
          domain: anchorDomain,
          transactionId,
          status: tx.status,
          transaction: tx,
        });
        options?.onStatusChange?.(tx);
      },
      onError: (err) => {
        this.emitter.emit('poll:error', {
          domain: anchorDomain,
          transactionId,
          error: err,
          attempt: 0,
        });
        options?.onError?.(err);
      },
    });

    if (result.status === 'completed') {
      this.emitter.emit('poll:completed', {
        domain: anchorDomain,
        transactionId,
        transaction: result.transaction,
      });
    } else if (result.status === 'timeout') {
      this.emitter.emit('poll:timeout', {
        domain: anchorDomain,
        transactionId,
        attempts: this.config.maxPollingAttempts,
      });
    }

    return result;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Cache
  // ══════════════════════════════════════════════════════════════════════════

  clearAllCaches(): void {
    this.sep1.clearCache();
    this.sep10.clearAllSessions();
    this.sep12.clearCache();
  }

  invalidateAnchorCache(anchorDomain: string): void {
    this.sep1.invalidateCache(anchorDomain);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Helpers privados
  // ══════════════════════════════════════════════════════════════════════════

  private defaultHorizonUrl(network: 'mainnet' | 'testnet'): string {
    return network === 'mainnet'
      ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org';
  }

  private validateConfig(config: AnchorFlowConfig): void {
    if (!config.network) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'AnchorFlow config requires a "network" field'
      );
    }
    if (config.network !== 'mainnet' && config.network !== 'testnet') {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        `Invalid network "${config.network}". Must be "mainnet" or "testnet".`
      );
    }
    if (config.pollingInterval !== undefined && config.pollingInterval < 1_000) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'pollingInterval must be at least 1000ms'
      );
    }
  }
}