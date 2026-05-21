import { Cache } from '../utils/cache';
import { ProtocolRouter } from '../core/router';
import { PollingEngine } from '../core/polling';
import { AnchorFlowError, TomlError, AuthError, KycError, isAnchorFlowError } from '../errors';
import type { AnchorCapabilities, AnchorTransaction } from '../types';

describe('Cache', () => {
  let cache: Cache<string>;

  beforeEach(() => { cache = new Cache<string>(1_000); });

  it('stores and retrieves a value', () => {
    cache.set('key1', 'value1');
    expect(cache.get('key1')).toBe('value1');
  });

  it('returns null for missing keys', () => {
    expect(cache.get('nonexistent')).toBeNull();
  });

  it('expires entries after TTL', async () => {
    cache.set('expiring', 'data', 100);
    await new Promise((r) => setTimeout(r, 150));
    expect(cache.get('expiring')).toBeNull();
  });

  it('does not expire entries before TTL', async () => {
    cache.set('fresh', 'data', 500);
    await new Promise((r) => setTimeout(r, 50));
    expect(cache.get('fresh')).toBe('data');
  });

  it('deletes entries', () => {
    cache.set('toDelete', 'value');
    cache.delete('toDelete');
    expect(cache.get('toDelete')).toBeNull();
  });

  it('clears all entries', () => {
    cache.set('a', '1');
    cache.set('b', '2');
    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('reports correct size', () => {
    expect(cache.size).toBe(0);
    cache.set('x', 'v');
    expect(cache.size).toBe(1);
  });

  it('purges expired entries', async () => {
    cache.set('old', 'data', 50);
    cache.set('new', 'data', 60_000);
    await new Promise((r) => setTimeout(r, 100));
    cache.purgeExpired();
    expect(cache.size).toBe(1);
    expect(cache.get('new')).toBe('data');
  });
});

describe('ProtocolRouter', () => {
  const router = new ProtocolRouter();

  const capsFull: AnchorCapabilities = {
    sep6: true, sep10: true, sep12: true, sep24: true, sep31: true, sep38: true,
    preferredDepositProtocol: 'SEP-24',
  };

  const capsSep6Only: AnchorCapabilities = {
    sep6: true, sep10: true, sep12: false, sep24: false, sep31: false, sep38: false,
    preferredDepositProtocol: 'SEP-6',
  };

  const capsNone: AnchorCapabilities = {
    sep6: false, sep10: false, sep12: false, sep24: false, sep31: false, sep38: false,
    preferredDepositProtocol: 'SEP-6',
  };

  it('routes deposit to SEP-24 when available', () => {
    expect(router.route(capsFull, 'deposit').protocol).toBe('SEP-24');
  });

  it('routes deposit to SEP-6 when SEP-24 is not available', () => {
    expect(router.route(capsSep6Only, 'deposit').protocol).toBe('SEP-6');
  });

  it('routes crossBorderSend to SEP-31', () => {
    expect(router.route(capsFull, 'crossBorderSend').protocol).toBe('SEP-31');
  });

  it('throws when no deposit protocol is available', () => {
    expect(() => router.route(capsNone, 'deposit')).toThrow(AnchorFlowError);
  });

  it('throws when SEP-31 is not supported for cross-border', () => {
    expect(() => router.route(capsSep6Only, 'crossBorderSend')).toThrow(AnchorFlowError);
  });

  it('reports auth requirement correctly', () => {
    expect(router.requiresAuth(capsFull, 'SEP-24')).toBe(true);
    expect(router.requiresAuth(capsFull, 'SEP-31')).toBe(true);
    expect(router.requiresAuth(capsSep6Only, 'SEP-6')).toBe(true);
    expect(router.requiresAuth({ ...capsNone, sep6: true }, 'SEP-6')).toBe(false);
  });
});

describe('PollingEngine', () => {
  const mockToml = {};

  const makeTx = (status: AnchorTransaction['status']): AnchorTransaction => ({
    id: 'tx-123',
    kind: 'deposit',
    status,
    started_at: new Date().toISOString(),
    message: status === 'error' ? 'Something went wrong' : undefined,
  });

  it('resolves when transaction completes', async () => {
    const engine = new PollingEngine(10, 10);
    let calls = 0;
    const fetcher = async () => {
      calls++;
      return calls < 3 ? makeTx('pending_anchor') : makeTx('completed');
    };
    const result = await engine.poll(mockToml, 'tx-123', fetcher);
    expect(result.status).toBe('completed');
    expect(calls).toBe(3);
  });

  it('returns error result when transaction errors', async () => {
    const engine = new PollingEngine(10, 10);
    const result = await engine.poll(mockToml, 'tx-123', async () => makeTx('error'));
    expect(result.status).toBe('error');
  });

  it('returns refunded result when transaction is refunded', async () => {
    const engine = new PollingEngine(10, 10);
    const result = await engine.poll(mockToml, 'tx-123', async () => makeTx('refunded'));
    expect(result.status).toBe('refunded');
  });

  it('throws PollingError on timeout', async () => {
    const engine = new PollingEngine(10, 3);
    await expect(
      engine.poll(mockToml, 'tx-123', async () => makeTx('pending_anchor'))
    ).rejects.toThrow('timed out');
  });

  it('calls onStatusChange when status changes', async () => {
    const engine = new PollingEngine(10, 10);
    let calls = 0;
    const statusChanges: string[] = [];
    const fetcher = async () => {
      calls++;
      if (calls === 1) return makeTx('pending_anchor');
      if (calls === 2) return makeTx('pending_stellar');
      return makeTx('completed');
    };
    await engine.poll(mockToml, 'tx-123', fetcher, undefined, {
      onStatusChange: (tx) => statusChanges.push(tx.status),
    });
    expect(statusChanges).toEqual(['pending_anchor', 'pending_stellar', 'completed']);
  });

  it('correctly identifies terminal statuses', () => {
    expect(PollingEngine.isTerminal('completed')).toBe(true);
    expect(PollingEngine.isTerminal('error')).toBe(true);
    expect(PollingEngine.isTerminal('pending_anchor')).toBe(false);
  });
});

describe('Error Classes', () => {
  it('AnchorFlowError has correct properties', () => {
    const err = new AnchorFlowError('NETWORK_ERROR', 'Test error', {
      anchorDomain: 'example.com',
      httpStatus: 500,
    });
    expect(err.code).toBe('NETWORK_ERROR');
    expect(err.message).toBe('Test error');
    expect(err.anchorDomain).toBe('example.com');
    expect(err.httpStatus).toBe(500);
    expect(err.name).toBe('AnchorFlowError');
  });

  it('TomlError is an AnchorFlowError', () => {
    const err = new TomlError('TOML_FETCH_FAILED', 'toml error');
    expect(err).toBeInstanceOf(AnchorFlowError);
    expect(err.name).toBe('TomlError');
  });

  it('AuthError is an AnchorFlowError', () => {
    const err = new AuthError('AUTH_CHALLENGE_FAILED', 'auth error');
    expect(err).toBeInstanceOf(AnchorFlowError);
    expect(err.name).toBe('AuthError');
  });

  it('KycError carries missingFields', () => {
    const err = new KycError('KYC_MISSING_FIELDS', 'kyc error', {
      missingFields: ['first_name', 'last_name'],
    });
    expect(err.missingFields).toEqual(['first_name', 'last_name']);
  });

  it('isAnchorFlowError type guard works', () => {
    expect(isAnchorFlowError(new AnchorFlowError('UNKNOWN_ERROR', 'test'))).toBe(true);
    expect(isAnchorFlowError(new Error('plain'))).toBe(false);
    expect(isAnchorFlowError(null)).toBe(false);
  });
});