/**
 * AnchorFlow SDK – Observabilidade: Sistema de Eventos
 *
 * Uso:
 *   sdk.on('auth:success', ({ domain, account }) => console.log(...))
 *   sdk.on('poll:status_change', ({ status }) => updateUI(status))
 *   sdk.on('error', ({ code, message }) => Sentry.captureException(...))
 */

import type { AnchorTransaction, AnchorCapabilities, Sep38Quote } from '../types';
import type { AnchorFlowErrorCode } from '../errors';

// ─── Mapa de eventos ──────────────────────────────────────────────────────

export interface AnchorFlowEventMap {
  // SEP-1: Discovery
  'discovery:start':   { domain: string };
  'discovery:success': { domain: string; capabilities: AnchorCapabilities };
  'discovery:error':   { domain: string; error: Error };

  // SEP-10: Autenticação
  'auth:start':      { domain: string; account: string };
  'auth:challenge':  { domain: string; account: string };
  'auth:success':    { domain: string; account: string; expiresAt: Date };
  'auth:error':      { domain: string; account: string; error: Error };
  'auth:cache_hit':  { domain: string; account: string };

  // SEP-12: KYC
  'kyc:check':     { domain: string; account: string };
  'kyc:needs_info':{ domain: string; missingFields: string[] };
  'kyc:submit':    { domain: string; account: string };
  'kyc:accepted':  { domain: string; account: string };
  'kyc:rejected':  { domain: string; account: string; message?: string };
  'kyc:error':     { domain: string; error: Error };

  // SEP-6
  'sep6:deposit_start':    { domain: string; assetCode: string; account: string };
  'sep6:deposit_success':  { domain: string; transactionId: string };
  'sep6:deposit_error':    { domain: string; error: Error };
  'sep6:withdraw_start':   { domain: string; assetCode: string };
  'sep6:withdraw_success': { domain: string; transactionId: string };
  'sep6:withdraw_error':   { domain: string; error: Error };

  // SEP-24
  'sep24:deposit_start':   { domain: string; assetCode: string };
  'sep24:deposit_url':     { domain: string; transactionId: string; url: string };
  'sep24:deposit_error':   { domain: string; error: Error };
  'sep24:withdraw_start':  { domain: string; assetCode: string };
  'sep24:withdraw_url':    { domain: string; transactionId: string; url: string };
  'sep24:withdraw_error':  { domain: string; error: Error };

  // SEP-31
  'sep31:send_start':   { domain: string; amount: string; assetCode: string };
  'sep31:send_success': { domain: string; transactionId: string; stellarAccount: string };
  'sep31:send_error':   { domain: string; error: Error };

  // SEP-38: Quote
  'quote:price_check': { domain: string; sellAsset: string; buyAsset: string };
  'quote:requested':   { domain: string; quote: Sep38Quote };
  'quote:expired':     { domain: string; quoteId: string };
  'quote:error':       { domain: string; error: Error };

  // Polling
  'poll:start':         { domain: string; transactionId: string };
  'poll:status_change': { domain: string; transactionId: string; status: string; transaction: AnchorTransaction };
  'poll:completed':     { domain: string; transactionId: string; transaction: AnchorTransaction };
  'poll:error':         { domain: string; transactionId: string; error: Error; attempt: number };
  'poll:timeout':       { domain: string; transactionId: string; attempts: number };

  // Roteamento
  'router:decision': { domain: string; operation: string; protocol: string; reason: string };

  // Erro genérico
  'error': { code: AnchorFlowErrorCode; message: string; domain?: string; error: Error };
}

export type AnchorFlowEvent = keyof AnchorFlowEventMap;
export type AnchorFlowEventPayload<E extends AnchorFlowEvent> = AnchorFlowEventMap[E];
export type AnchorFlowListener<E extends AnchorFlowEvent> = (
  payload: AnchorFlowEventPayload<E>
) => void;

// ─── EventEmitter ─────────────────────────────────────────────────────────

export class AnchorFlowEventEmitter {
  private readonly listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  /** Subscreve a um evento. Retorna função de cancelamento. */
  on<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const set = this.listeners.get(event)!;
    set.add(listener as (...args: unknown[]) => void);
    return () => this.off(event, listener);
  }

  /** Subscreve a um evento, dispara apenas uma vez. */
  once<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): () => void {
    const wrapper: AnchorFlowListener<E> = (payload) => {
      listener(payload);
      this.off(event, wrapper);
    };
    return this.on(event, wrapper);
  }

  /** Cancela subscrição de um evento. */
  off<E extends AnchorFlowEvent>(event: E, listener: AnchorFlowListener<E>): void {
    this.listeners.get(event)?.delete(listener as (...args: unknown[]) => void);
  }

  /** Emite um evento para todos os subscribers. */
  emit<E extends AnchorFlowEvent>(event: E, payload: AnchorFlowEventPayload<E>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      try {
        listener(payload);
      } catch {
        // Nunca deixa um listener derrubar o SDK
      }
    }
  }

  /** Remove todos os listeners de um evento, ou de todos os eventos. */
  removeAllListeners(event?: AnchorFlowEvent): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /** Retorna o número de listeners de um evento. */
  listenerCount(event: AnchorFlowEvent): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  /** Retorna todos os eventos que têm pelo menos um listener. */
  eventNames(): AnchorFlowEvent[] {
    return Array.from(this.listeners.keys()).filter(
      (k) => (this.listeners.get(k)?.size ?? 0) > 0
    ) as AnchorFlowEvent[];
  }
}