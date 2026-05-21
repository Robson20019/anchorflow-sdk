import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { AnchorFlow } from '../core/anchorflow';
import { AnchorFlowError, isAnchorFlowError } from '../errors';

const ANCHOR_DOMAIN = 'testanchor.stellar.org';
const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';

const MOCK_JWT =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ sub: MOCK_ACCOUNT, exp: 4102444800 })).toString('base64') +
  '.signature';

const MOCK_TOML = `
WEB_AUTH_ENDPOINT="https://testanchor.stellar.org/auth"
TRANSFER_SERVER="https://testanchor.stellar.org/sep6"
TRANSFER_SERVER_SEP0024="https://testanchor.stellar.org/sep24"
KYC_SERVER="https://testanchor.stellar.org/kyc"
DIRECT_PAYMENT_SERVER="https://testanchor.stellar.org/sep31"
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
`;

const MOCK_TOML_SEP6_ONLY = `
TRANSFER_SERVER="https://testanchor.stellar.org/sep6"
WEB_AUTH_ENDPOINT="https://testanchor.stellar.org/auth"
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
`;

const MOCK_CHALLENGE = {
  transaction: 'AAAAAQAAA...xdr...',
  network_passphrase: 'Test SDF Network ; September 2015',
};

const MOCK_INTERACTIVE = {
  type: 'interactive_customer_info_needed',
  url: 'https://anchor-ui.stellar.org?tx=abc&token=xyz',
  id: 'tx-001',
};

const MOCK_DEPOSIT_SEP6 = {
  how: 'Send to account 123456',
  id: 'tx-sep6-001',
};

const MOCK_TX = {
  transaction: {
    id: 'tx-001',
    kind: 'deposit' as const,
    status: 'completed' as const,
    started_at: '2026-01-01T00:00:00Z',
    amount_in: '100',
    amount_out: '99',
  },
};

describe('AnchorFlow: Main Client Facade', () => {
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

  it('throws on invalid network config', () => {
    expect(() => new AnchorFlow({ network: 'invalid' as 'mainnet' })).toThrow(AnchorFlowError);
  });

  it('throws on missing network config', () => {
    expect(() => new AnchorFlow({} as { network: 'mainnet' })).toThrow(AnchorFlowError);
  });

  it('throws when pollingInterval is below 1000ms', () => {
    expect(
      () => new AnchorFlow({ network: 'testnet', pollingInterval: 500 })
    ).toThrow(AnchorFlowError);
  });

  it('initializes with mainnet config', () => {
    expect(() => new AnchorFlow({ network: 'mainnet' })).not.toThrow();
  });

  it('returns anchor info with capabilities', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    const info = await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    expect(info.domain).toBe(ANCHOR_DOMAIN);
    expect(info.capabilities.sep24).toBe(true);
    expect(info.capabilities.preferredDepositProtocol).toBe('SEP-24');
  });

  it('authenticates and returns JWT', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mock.onPost('https://testanchor.stellar.org/auth').reply(200, { token: MOCK_JWT });

    const auth = await sdk.authenticate(ANCHOR_DOMAIN, {
      account: MOCK_ACCOUNT,
      signTransaction: jest.fn().mockResolvedValue('SIGNED_XDR'),
    });

    expect(auth.token).toBe(MOCK_JWT);
    expect(auth.account).toBe(MOCK_ACCOUNT);
  });

  it('routes smartDeposit to SEP-24 when available', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/deposit/interactive')
      .reply(200, MOCK_INTERACTIVE);

    const result = await sdk.smartDeposit(
      ANCHOR_DOMAIN,
      { assetCode: 'USDC', account: MOCK_ACCOUNT },
      MOCK_JWT
    );

    expect('url' in result).toBe(true);
    if ('url' in result) {
      expect(result.url).toContain('anchor-ui.stellar.org');
    }
  });

  it('routes smartDeposit to SEP-6 when SEP-24 is not available', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML_SEP6_ONLY);
    mock.onGet('https://testanchor.stellar.org/sep6/deposit').reply(200, MOCK_DEPOSIT_SEP6);

    const result = await sdk.smartDeposit(
      ANCHOR_DOMAIN,
      { assetCode: 'USDC', account: MOCK_ACCOUNT },
      MOCK_JWT
    );

    expect('how' in result).toBe(true);
  });

  it('throws when SEP-24 required but no JWT provided', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    await expect(
      sdk.smartDeposit(ANCHOR_DOMAIN, { assetCode: 'USDC', account: MOCK_ACCOUNT })
    ).rejects.toMatchObject({ code: 'AUTH_TOKEN_EXPIRED' });
  });

  it('fetches transaction via SEP-24 when available', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    mock.onGet('https://testanchor.stellar.org/sep24/transaction').reply(200, MOCK_TX);

    const tx = await sdk.getTransaction(ANCHOR_DOMAIN, 'tx-001', MOCK_JWT);
    expect(tx.id).toBe('tx-001');
    expect(tx.status).toBe('completed');
  });

  it('fetches transaction via SEP-6 when SEP-24 not available', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML_SEP6_ONLY);
    mock.onGet('https://testanchor.stellar.org/sep6/transaction').reply(200, MOCK_TX);

    const tx = await sdk.getTransaction(ANCHOR_DOMAIN, 'tx-001', MOCK_JWT);
    expect(tx.id).toBe('tx-001');
  });

  it('invalidateAnchorCache forces re-fetch of toml', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).reply(200, MOCK_TOML);
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    sdk.invalidateAnchorCache(ANCHOR_DOMAIN);
    await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    expect(mock.history['get']?.length).toBe(2);
  });

  it('isAnchorFlowError identifies SDK errors correctly', async () => {
    mock.onGet(`https://${ANCHOR_DOMAIN}/.well-known/stellar.toml`).networkError();
    try {
      await sdk.getAnchorInfo(ANCHOR_DOMAIN);
    } catch (err) {
      expect(isAnchorFlowError(err)).toBe(true);
    }
  });
});