import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { AnchorFlow } from '../core/anchorflow';
import { AnchorFlowEventEmitter } from '../core/events';

const ANCHOR_DOMAIN = 'testanchor.stellar.org';
const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';

const MOCK_JWT =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ sub: MOCK_ACCOUNT, exp: 4102444800 })).toString('base64') +
  '.signature';

const MOCK_TOML = `
WEB_AUTH_ENDPOINT="https://testanchor.stellar.org/auth"
TRANSFER_SERVER_SEP0024="https://testanchor.stellar.org/sep24"
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
`;

describe('AnchorFlowEventEmitter', () => {
  let emitter: AnchorFlowEventEmitter;

  beforeEach(() => { emitter = new AnchorFlowEventEmitter(); });

  it('emits and receives events', () => {
    const received: unknown[] = [];
    emitter.on('discovery:start', (p) => received.push(p));
    emitter.emit('discovery:start', { domain: 'anchor.org' });
    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({ domain: 'anchor.org' });
  });

  it('on() returns unsubscribe function', () => {
    const received: unknown[] = [];
    const unsub = emitter.on('discovery:start', (p) => received.push(p));
    emitter.emit('discovery:start', { domain: 'a' });
    unsub();
    emitter.emit('discovery:start', { domain: 'b' });
    expect(received).toHaveLength(1);
  });

  it('once() fires only one time', () => {
    const received: unknown[] = [];
    emitter.once('auth:start', (p) => received.push(p));
    emitter.emit('auth:start', { domain: 'a', account: 'G1' });
    emitter.emit('auth:start', { domain: 'b', account: 'G2' });
    expect(received).toHaveLength(1);
  });

  it('off() removes a specific listener', () => {
    const received: unknown[] = [];
    const listener = (p: unknown) => received.push(p);
    emitter.on('discovery:start', listener as never);
    emitter.off('discovery:start', listener as never);
    emitter.emit('discovery:start', { domain: 'x' });
    expect(received).toHaveLength(0);
  });

  it('supports multiple listeners for same event', () => {
    const a: unknown[] = [];
    const b: unknown[] = [];
    emitter.on('discovery:start', (p) => a.push(p));
    emitter.on('discovery:start', (p) => b.push(p));
    emitter.emit('discovery:start', { domain: 'x' });
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
  });

  it('removeAllListeners() for specific event', () => {
    const received: unknown[] = [];
    emitter.on('discovery:start', (p) => received.push(p));
    emitter.removeAllListeners('discovery:start');
    emitter.emit('discovery:start', { domain: 'x' });
    expect(received).toHaveLength(0);
  });

  it('removeAllListeners() clears all events', () => {
    const a: unknown[] = [];
    const b: unknown[] = [];
    emitter.on('discovery:start', (p) => a.push(p));
    emitter.on('auth:start', (p) => b.push(p));
    emitter.removeAllListeners();
    emitter.emit('discovery:start', { domain: 'x' });
    emitter.emit('auth:start', { domain: 'x', account: 'G' });
    expect(a).toHaveLength(0);
    expect(b).toHaveLength(0);
  });

  it('listenerCount() returns correct count', () => {
    expect(emitter.listenerCount('discovery:start')).toBe(0);
    emitter.on('discovery:start', () => {});
    emitter.on('discovery:start', () => {});
    expect(emitter.listenerCount('discovery:start')).toBe(2);
  });

  it('eventNames() returns active events', () => {
    emitter.on('discovery:start', () => {});
    emitter.on('auth:success', () => {});
    const names = emitter.eventNames();
    expect(names).toContain('discovery:start');
    expect(names).toContain('auth:success');
  });

  it('does not crash if a listener throws', () => {
    emitter.on('discovery:start', () => { throw new Error('listener crash'); });
    expect(() => emitter.emit('discovery:start', { domain: 'x' })).not.toThrow();
  });
});

describe('AnchorFlow: Event Integration', () => {
  let mock: MockAdapter;
  let sdk: AnchorFlow;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    sdk = new AnchorFlow({ network: 'testnet' });
  });

  afterEach(() => {
    mock.restore();
    sdk.clearAllCaches();
    sdk.removeAllListeners();
  });

  it('emits discovery:start and discovery:success on getAnchorInfo', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    const events: string[] = [];
    sdk.on('discovery:start', () => events.push('start'));
    sdk.on('discovery:success', () => events.push('success'));
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    expect(events).toEqual(['start', 'success']);
  });

  it('emits discovery:error on toml fetch failure', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).networkError();
    const errors: unknown[] = [];
    sdk.on('discovery:error', (p) => errors.push(p));
    await sdk.getAnchorInfo(ANCHOR_DOMAIN).catch(() => {});
    expect(errors.length).toBeGreaterThanOrEqual(1);
  });

  it('emits auth:start, auth:challenge, auth:success on authenticate', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, {
      transaction: 'AAAAAQAAA',
      network_passphrase: 'Test SDF Network ; September 2015',
    });
    mock.onPost('https://testanchor.stellar.org/auth').reply(200, { token: MOCK_JWT });

    const events: string[] = [];
    sdk.on('auth:start', () => events.push('start'));
    sdk.on('auth:challenge', () => events.push('challenge'));
    sdk.on('auth:success', () => events.push('success'));

    await sdk.authenticate(ANCHOR_DOMAIN, {
      account: MOCK_ACCOUNT,
      signTransaction: jest.fn().mockResolvedValue('SIGNED'),
    });

    expect(events).toEqual(['start', 'challenge', 'success']);
  });

  it('emits auth:error on sign failure', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, {
      transaction: 'AAAAAQAAA',
      network_passphrase: 'Test SDF Network ; September 2015',
    });
    const errors: unknown[] = [];
    sdk.on('auth:error', (p) => errors.push(p));
    await sdk.authenticate(ANCHOR_DOMAIN, {
      account: MOCK_ACCOUNT,
      signTransaction: jest.fn().mockRejectedValue(new Error('key locked')),
    }).catch(() => {});
    expect(errors).toHaveLength(1);
  });

  it('once() unsubscribes after first event', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    const received: unknown[] = [];
    sdk.once('discovery:start', (p) => received.push(p));
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    sdk.invalidateAnchorCache(ANCHOR_DOMAIN);
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    expect(received).toHaveLength(1);
  });

  it('on() returns working unsubscribe function', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    const received: unknown[] = [];
    const unsub = sdk.on('discovery:start', (p) => received.push(p));
    unsub();
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    expect(received).toHaveLength(0);
  });
});