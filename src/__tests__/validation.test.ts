import { validate, Schemas } from '../utils/validation';
import { AnchorFlowError } from '../errors';

describe('Validação Zod — validate()', () => {

  it('retorna dados quando válidos', () => {
    const result = validate(Schemas.Sep10Token, { token: 'abc.def.ghi' }, 'test');
    expect(result.token).toBe('abc.def.ghi');
  });

  it('lança AnchorFlowError quando inválido', () => {
    expect(() => validate(Schemas.Sep10Token, { token: '' }, 'test')).toThrow(AnchorFlowError);
  });

  it('mensagem de erro inclui o contexto e o campo inválido', () => {
    try {
      validate(Schemas.Sep10Token, { token: '' }, 'SEP-10 GET /auth');
    } catch (e) {
      expect(e instanceof AnchorFlowError).toBe(true);
      expect((e as AnchorFlowError).message).toContain('SEP-10 GET /auth');
    }
  });

  describe('Schemas.Sep10Challenge', () => {
    it('aceita challenge válido', () => {
      const result = validate(Schemas.Sep10Challenge, {
        transaction: 'AAAA...xdr',
        network_passphrase: 'Test SDF Network ; September 2015',
      }, 'test');
      expect(result.transaction).toBeDefined();
    });

    it('rejeita transaction vazia', () => {
      expect(() =>
        validate(Schemas.Sep10Challenge, { transaction: '', network_passphrase: 'Test' }, 'test')
      ).toThrow(AnchorFlowError);
    });

    it('rejeita quando network_passphrase está ausente', () => {
      expect(() =>
        validate(Schemas.Sep10Challenge, { transaction: 'AAAA' }, 'test')
      ).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.KycCustomerInfo', () => {
    it('aceita status NEEDS_INFO com fields', () => {
      const result = validate(Schemas.KycCustomerInfo, {
        status: 'NEEDS_INFO',
        fields: { first_name: { type: 'string', description: 'First name' } },
      }, 'test');
      expect(result.status).toBe('NEEDS_INFO');
    });

    it('aceita status ACCEPTED sem fields', () => {
      const result = validate(Schemas.KycCustomerInfo, { id: 'cust-001', status: 'ACCEPTED' }, 'test');
      expect(result.id).toBe('cust-001');
    });

    it('rejeita status inválido', () => {
      expect(() =>
        validate(Schemas.KycCustomerInfo, { status: 'UNKNOWN_STATUS' }, 'test')
      ).toThrow(AnchorFlowError);
    });

    it('aceita objeto vazio', () => {
      expect(() => validate(Schemas.KycCustomerInfo, {}, 'test')).not.toThrow();
    });
  });

  describe('Schemas.Sep6DepositResponse', () => {
    it('aceita resposta de depósito válida', () => {
      const result = validate(Schemas.Sep6DepositResponse, {
        how: 'Send to bank account 1234',
        id: 'tx-001',
        eta: 600,
      }, 'test');
      expect(result.how).toBe('Send to bank account 1234');
    });

    it('rejeita quando "how" está ausente', () => {
      expect(() => validate(Schemas.Sep6DepositResponse, { id: 'tx-001' }, 'test')).toThrow(AnchorFlowError);
    });

    it('rejeita quando "how" está vazio', () => {
      expect(() => validate(Schemas.Sep6DepositResponse, { how: '' }, 'test')).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.Sep6WithdrawResponse', () => {
    it('aceita resposta de saque válida', () => {
      const result = validate(Schemas.Sep6WithdrawResponse, {
        account_id: 'GCSGSR6...',
        id: 'tx-002',
        memo: '12345',
      }, 'test');
      expect(result.account_id).toBe('GCSGSR6...');
    });

    it('rejeita quando "account_id" está ausente', () => {
      expect(() =>
        validate(Schemas.Sep6WithdrawResponse, { id: 'tx-002' }, 'test')
      ).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.Sep24InteractiveResponse', () => {
    it('aceita resposta interativa válida', () => {
      const result = validate(Schemas.Sep24InteractiveResponse, {
        type: 'interactive_customer_info_needed',
        url: 'https://anchor-ui.stellar.org?tx=abc',
        id: 'tx-sep24-001',
      }, 'test');
      expect(result.type).toBe('interactive_customer_info_needed');
    });

    it('rejeita type incorreto', () => {
      expect(() =>
        validate(Schemas.Sep24InteractiveResponse, {
          type: 'error',
          url: 'https://anchor.org',
          id: 'tx-001',
        }, 'test')
      ).toThrow(AnchorFlowError);
    });

    it('rejeita URL inválida', () => {
      expect(() =>
        validate(Schemas.Sep24InteractiveResponse, {
          type: 'interactive_customer_info_needed',
          url: 'not-a-url',
          id: 'tx-001',
        }, 'test')
      ).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.Sep31SendResponse', () => {
    it('aceita resposta de envio válida', () => {
      const result = validate(Schemas.Sep31SendResponse, {
        id: 'tx-sep31-001',
        stellar_account_id: 'GCSGSR6...',
        stellar_memo_type: 'hash',
        stellar_memo: 'abc123',
      }, 'test');
      expect(result.stellar_memo).toBe('abc123');
    });

    it('rejeita quando stellar_account_id está ausente', () => {
      expect(() =>
        validate(Schemas.Sep31SendResponse, {
          id: 'tx-001',
          stellar_memo_type: 'hash',
          stellar_memo: 'abc',
        }, 'test')
      ).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.Sep38Quote', () => {
    it('aceita quote válido', () => {
      const result = validate(Schemas.Sep38Quote, {
        id: 'quote-001',
        expires_at: '2026-12-31T23:59:59Z',
        total_price: '5.50',
        price: '5.42',
        sell_asset: 'stellar:USDC:GBBD47...',
        buy_asset: 'iso4217:BRL',
        sell_amount: '100',
        buy_amount: '542',
        fee: { total: '8', asset: 'iso4217:BRL' },
      }, 'test');
      expect(result.id).toBe('quote-001');
    });

    it('rejeita quote sem id', () => {
      expect(() =>
        validate(Schemas.Sep38Quote, {
          expires_at: '2026-12-31T23:59:59Z',
          total_price: '5.50',
          price: '5.42',
          sell_asset: 'stellar:USDC:GBBD47...',
          buy_asset: 'iso4217:BRL',
          sell_amount: '100',
          buy_amount: '542',
          fee: { total: '8', asset: 'iso4217:BRL' },
        }, 'test')
      ).toThrow(AnchorFlowError);
    });
  });

  describe('Schemas.AnchorTransaction', () => {
    it('aceita transação completa', () => {
      const result = validate(Schemas.AnchorTransaction, {
        id: 'tx-001',
        kind: 'deposit',
        status: 'completed',
        started_at: '2026-01-01T00:00:00Z',
        amount_in: '100',
        amount_out: '99',
      }, 'test');
      expect(result.status).toBe('completed');
    });

    it('rejeita status desconhecido', () => {
      expect(() =>
        validate(Schemas.AnchorTransaction, {
          id: 'tx-001',
          kind: 'deposit',
          status: 'flying',
          started_at: '2026-01-01T00:00:00Z',
        }, 'test')
      ).toThrow(AnchorFlowError);
    });

    it('rejeita kind inválido', () => {
      expect(() =>
        validate(Schemas.AnchorTransaction, {
          id: 'tx-001',
          kind: 'borrow',
          status: 'completed',
          started_at: '2026-01-01T00:00:00Z',
        }, 'test')
      ).toThrow(AnchorFlowError);
    });

    it('aceita campos extras (passthrough)', () => {
      expect(() =>
        validate(Schemas.AnchorTransaction, {
          id: 'tx-001',
          kind: 'deposit',
          status: 'pending_anchor',
          started_at: '2026-01-01T00:00:00Z',
          custom_field_from_anchor: 'value',
        }, 'test')
      ).not.toThrow();
    });
  });
});