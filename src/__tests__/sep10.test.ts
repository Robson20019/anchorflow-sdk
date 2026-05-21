import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep10Client } from '../sep/sep10';
import { HttpClient } from '../utils/http';
import { AuthError } from '../errors';
import type { StellarToml, Sep10AuthResult } from '../types';

const MOCK_JWT =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ sub: 'GABC', exp: 4102444800 })).toString('base64') +
  '.signature';

const MOCK_TOML: StellarToml = {
  WEB_AUTH_ENDPOINT: 'https://testanchor.stellar.org/auth',
  NETWORK_PASSPHRASE: 'Test SDF Network ; September 2015',
};

const MOCK_CHALLENGE = {
  transaction: 'AAAAAQAAA...base64xdr...',
  network_passphrase: 'Test SDF Network ; September 2015',
};

const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';
const mockSign = jest.fn().mockResolvedValue('SIGNED_XDR_BASE64');

describe('SEP-10: Web Authentication', () => {
  let mock: MockAdapter;
  let client: Sep10Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep10Client(new HttpClient(), 100);
    mockSign.mockClear();
  });

  afterEach(() => {
    mock.restore();
    client.clearAllSessions();
  });

  it('performs full challenge-response and returns JWT', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mock.onPost('https://testanchor.stellar.org/auth').reply(200, { token: MOCK_JWT });

    const result = await client.authenticate(MOCK_TOML, {
      account: MOCK_ACCOUNT,
      signTransaction: mockSign,
    });

    expect(result.token).toBe(MOCK_JWT);
    expect(result.account).toBe(MOCK_ACCOUNT);
    expect(result.anchorDomain).toBe('testanchor.stellar.org');
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(mockSign).toHaveBeenCalledWith(
      MOCK_CHALLENGE.transaction,
      MOCK_CHALLENGE.network_passphrase
    );
  });

  it('caches JWT and does not re-authenticate', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mock.onPost('https://testanchor.stellar.org/auth').reply(200, { token: MOCK_JWT });

    await client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign });
    await client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign });

    expect(mockSign).toHaveBeenCalledTimes(1);
  });

  it('throws AuthError when anchor has no WEB_AUTH_ENDPOINT', async () => {
    await expect(
      client.authenticate({}, { account: MOCK_ACCOUNT, signTransaction: mockSign })
    ).rejects.toMatchObject({ code: 'AUTH_CHALLENGE_FAILED' });
  });

  it('throws AuthError when challenge fetch fails', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').networkError();
    await expect(
      client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign })
    ).rejects.toThrow(AuthError);
  });

  it('throws AuthError when signing fails', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mockSign.mockRejectedValueOnce(new Error('Keypair locked'));
    await expect(
      client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign })
    ).rejects.toMatchObject({ code: 'AUTH_SIGN_FAILED' });
  });

  it('throws AuthError when token submission fails', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mock.onPost('https://testanchor.stellar.org/auth').reply(401, { error: 'invalid signature' });
    await expect(
      client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign })
    ).rejects.toMatchObject({ code: 'AUTH_SUBMIT_FAILED' });
  });

  it('returns true for a token with future expiry', () => {
    const auth: Sep10AuthResult = {
      token: MOCK_JWT,
      expiresAt: new Date(Date.now() + 3_600_000),
      account: MOCK_ACCOUNT,
      anchorDomain: 'testanchor.stellar.org',
    };
    expect(client.isTokenValid(auth)).toBe(true);
  });

  it('returns false for an expired token', () => {
    const auth: Sep10AuthResult = {
      token: MOCK_JWT,
      expiresAt: new Date(Date.now() - 1000),
      account: MOCK_ACCOUNT,
      anchorDomain: 'testanchor.stellar.org',
    };
    expect(client.isTokenValid(auth)).toBe(false);
  });

  it('forces re-authentication after session invalidation', async () => {
    mock.onGet('https://testanchor.stellar.org/auth').reply(200, MOCK_CHALLENGE);
    mock.onPost('https://testanchor.stellar.org/auth').reply(200, { token: MOCK_JWT });

    await client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign });
    client.invalidateSession('https://testanchor.stellar.org/auth', MOCK_ACCOUNT);
    await client.authenticate(MOCK_TOML, { account: MOCK_ACCOUNT, signTransaction: mockSign });

    expect(mockSign).toHaveBeenCalledTimes(2);
  });
});