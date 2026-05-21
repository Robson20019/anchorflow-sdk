/**
 * AnchorFlow SDK – Protocol Router
 * Automatically selects the best SEP protocol for each operation
 */

import { AnchorFlowError } from '../errors';
import type { AnchorCapabilities, SepProtocol } from '../types';

export type OperationType = 'deposit' | 'withdraw' | 'crossBorderSend';

export interface RoutingDecision {
  protocol: SepProtocol;
  reason: string;
}

export class ProtocolRouter {
  /**
   * Determina o melhor protocolo para uma operação.
   * SEP-24 é preferido sobre SEP-6 quando ambos estão disponíveis.
   * SEP-31 é usado para pagamentos cross-border.
   */
  route(capabilities: AnchorCapabilities, operation: OperationType): RoutingDecision {
    if (operation === 'crossBorderSend') {
      if (!capabilities.sep31) {
        throw new AnchorFlowError(
          'PROTOCOL_NOT_SUPPORTED',
          'Anchor does not support SEP-31 (cross-border payments)'
        );
      }
      return {
        protocol: 'SEP-31',
        reason: 'Cross-border payment requires SEP-31',
      };
    }

    if (operation === 'deposit' || operation === 'withdraw') {
      if (capabilities.sep24) {
        return {
          protocol: 'SEP-24',
          reason: 'SEP-24 preferred over SEP-6 (interactive flow available)',
        };
      }
      if (capabilities.sep6) {
        return {
          protocol: 'SEP-6',
          reason: 'SEP-6 used (anchor does not support SEP-24)',
        };
      }
      throw new AnchorFlowError(
        'PROTOCOL_NOT_SUPPORTED',
        'Anchor does not support SEP-6 or SEP-24 for deposit/withdrawal'
      );
    }

    throw new AnchorFlowError(
      'PROTOCOL_NOT_SUPPORTED',
      `Unknown operation type: ${operation}`
    );
  }

  /**
   * Verifica se o anchor requer autenticação SEP-10
   * para um determinado protocolo.
   */
  requiresAuth(capabilities: AnchorCapabilities, protocol: SepProtocol): boolean {
    if (protocol === 'SEP-24' || protocol === 'SEP-31') return true;
    return capabilities.sep10;
  }

  /**
   * Verifica se o anchor requer KYC (SEP-12).
   */
  requiresKyc(capabilities: AnchorCapabilities): boolean {
    return capabilities.sep12;
  }
}