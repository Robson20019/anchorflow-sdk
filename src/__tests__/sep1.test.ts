import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep1Client } from '../sep/sep1';
import { HttpClient } from '../utils/http';
import { TomlError } from '../errors';

const MOCK_TOML = `
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
WEB_AUTH_ENDPOINT="https://testanchor.stellar.org/auth"
TRANSFER_SERVER="https://testanchor.stellar.org/sep6"
TRANSFER_SERVER_SEP0024="https://testanchor.stellar.org/sep24"
KYC_SERVER="https://testanchor.stellar.org/kyc"
DIRECT_PAYMENT_SERVER="https://testanchor.stellar.org/sep31"
QUOTE_SERVER="https://testanchor.stellar.org/sep38"

[[CURRENCIES]]
code="USDC"
issuer="GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
status="live"

[[CURRENCIES]]
code="SRT"
issuer="GCDNJUBQSX7AJWLJACMJ7I4BC3Z47BQUTMHEICZLE6MU4KQBRYG5JY6B"
status="live"
`;

describe('SEP-1: stellar.toml Discovery', () => {
  let mock: MockAdapter;
  let client: Sep1Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep1Client(new HttpClient(), 100);
  });

  afterEach(() => {
    mock.restore();
    client.clearCache();
  });

  it('fetches and parses stellar.toml successfully', async () => {
    mock.onGet('https://testanchor.stellar.org/.well-known/stellar.toml').reply(200, MOCK_TOML);
    const toml = await client.fetchToml('testanchor.stellar.org');
    expect(toml.WEB_AUTH_ENDPOINT).toBe('https://testanchor.stellar.org/auth');
    expect(toml.TRANSFER_SERVER).toBe('https://testanchor.stellar.org/sep6');
    expect(toml.TRANSFER_SERVER_SEP0024).toBe('https://testanchor.stellar.org/sep24');
    expect(toml.KYC_SERVER).toBe('https://testanchor.stellar.org/kyc');
    expect(toml.DIRECT_PAYMENT_SERVER).toBe('https://testanchor.stellar.org/sep31');
  });

  it('caches toml and does not make a second HTTP request', async () => {
    mock.onGet('https://testanchor.stellar.org/.well-known/stellar.toml').reply(200, MOCK_TOML);
    await client.fetchToml('testanchor.stellar.org');
    await client.fetchToml('testanchor.stellar.org');
    expect(mock.history['get']?.length).toBe(1);
  });

  it('throws TomlError when anchor is unreachable', async () => {
    mock.onGet('https://broken.anchor.org/.well-known/stellar.toml').networkError();
    await expect(client.fetchToml('broken.anchor.org')).rejects.toThrow(TomlError);
    await expect(client.fetchToml('broken.anchor.org')).rejects.toMatchObject({
      code: 'TOML_FETCH_FAILED',
    });
  });

  it('throws TomlError with correct code on 404', async () => {
    mock.onGet('https://noanchor.org/.well-known/stellar.toml').reply(404);
    await expect(client.fetchToml('noanchor.org')).rejects.toMatchObject({
      code: 'TOML_FETCH_FAILED',
    });
  });

  it('invalidates cache correctly', async () => {
    mock.onGet('https://testanchor.stellar.org/.well-known/stellar.toml').reply(200, MOCK_TOML);
    await client.fetchToml('testanchor.stellar.org');
    client.invalidateCache('testanchor.stellar.org');
    await client.fetchToml('testanchor.stellar.org');
    expect(mock.history['get']?.length).toBe(2);
  });

  it('detects full capabilities when all endpoints are present', async () => {
    mock.onGet('https://testanchor.stellar.org/.well-known/stellar.toml').reply(200, MOCK_TOML);
    const toml = await client.fetchToml('testanchor.stellar.org');
    const caps = client.detectCapabilities(toml);
    expect(caps.sep6).toBe(true);
    expect(caps.sep10).toBe(true);
    expect(caps.sep12).toBe(true);
    expect(caps.sep24).toBe(true);
    expect(caps.sep31).toBe(true);
    expect(caps.sep38).toBe(true);
    expect(caps.preferredDepositProtocol).toBe('SEP-24');
  });

  it('detects SEP-6 as preferred when SEP-24 is absent', () => {
    const caps = client.detectCapabilities({
      TRANSFER_SERVER: 'https://anchor.org/sep6',
      WEB_AUTH_ENDPOINT: 'https://anchor.org/auth',
    });
    expect(caps.sep6).toBe(true);
    expect(caps.sep24).toBe(false);
    expect(caps.preferredDepositProtocol).toBe('SEP-6');
  });

  it('returns all false capabilities for empty toml', () => {
    const caps = client.detectCapabilities({});
    expect(caps.sep6).toBe(false);
    expect(caps.sep10).toBe(false);
    expect(caps.sep24).toBe(false);
    expect(caps.sep38).toBe(false);
  });

  it('throws TomlError when required field is missing', () => {
    expect(() =>
      client.requireTomlField({}, 'WEB_AUTH_ENDPOINT', 'anchor.org')
    ).toThrow(TomlError);
  });

  it('returns full AnchorInfo object', async () => {
    mock.onGet('https://testanchor.stellar.org/.well-known/stellar.toml').reply(200, MOCK_TOML);
    const info = await client.getAnchorInfo('testanchor.stellar.org');
    expect(info.domain).toBe('testanchor.stellar.org');
    expect(info.capabilities.sep24).toBe(true);
  });
});