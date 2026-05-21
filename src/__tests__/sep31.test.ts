import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep31Client } from '../sep/sep31';
import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import type { StellarToml } from '../types';

const MOCK_TOML: StellarToml = {
  DIRECT_PAYMENT_SERVER: 'https://testanchor.stellar.org/sep31',
};

const MOCK_JWT = 'mock.jwt.token';

const MOCK_SEND_RESPONSE = {
  id: 'tx-sep31-001',
  stellar_account_id: 'GCSGSR6KQQ4WMESTKFLOFXTKBN3RDAAKXLK7ATJPVCGQVGXJLCPWAFV',
  stellar_memo_type: 'hash',
  stellar_memo: 'abc123def456',
};

const MOCK_TRANSACTION = {
  transaction: {
    id: 'tx-sep31-001',
    kind: 'send' as const,
    status: 'pending_stellar' as const,
    started_at: '2026-01-01T00:00:00Z',
    amount_in: '500',
    amount_out: '498.5',
    amount_fee: '1.5',
  },
};

describe('SEP-31: Cross-Border Payments', () => {
  let mock: MockAdapter;
  let client: Sep31Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep31Client(new HttpClient());
  });

  afterEach(() => mock.restore());

  it('fetches SEP-31 info successfully', async () => {
    mock.onGet('https://testanchor.stellar.org/sep31/info').reply(200, {
      receive: { USDC: { enabled: true, min_amount: 10, max_amount: 10000 } },
    });
    const info = await client.getInfo(MOCK_TOML, MOCK_JWT);
    expect(info.receive?.['USDC']?.enabled).toBe(true);
  });

  it('throws TransactionError when DIRECT_PAYMENT_SERVER is missing', async () => {
    await expect(client.getInfo({}, MOCK_JWT)).rejects.toMatchObject({
      code: 'SEP31_SEND_FAILED',
    });
  });

  it('initiates a cross-border payment and returns Stellar payment info', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep31/transactions')
      .reply(200, MOCK_SEND_RESPONSE);
    const result = await client.send(
      MOCK_TOML,
      {
        amount: '500',
        assetCode: 'USDC',
        assetIssuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
        senderId: 'sender-kyc-001',
        receiverId: 'receiver-kyc-001',
      },
      MOCK_JWT
    );
    expect(result.id).toBe('tx-sep31-001');
    expect(result.stellar_account_id).toBeDefined();
    expect(result.stellar_memo).toBe('abc123def456');
  });

  it('sends correct body on payment request', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep31/transactions')
      .reply(200, MOCK_SEND_RESPONSE);
    await client.send(
      MOCK_TOML,
      {
        amount: '500',
        assetCode: 'USDC',
        assetIssuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
        senderId: 'sender-001',
        receiverId: 'receiver-001',
      },
      MOCK_JWT
    );
    const req = mock.history['post']?.[0];
    const body = JSON.parse(req?.data as string) as Record<string, unknown>;
    expect(body['amount']).toBe('500');
    expect(body['asset_code']).toBe('USDC');
    expect(body['sender_id']).toBe('sender-001');
    expect(body['receiver_id']).toBe('receiver-001');
  });

  it('sends Authorization header with JWT', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep31/transactions')
      .reply(200, MOCK_SEND_RESPONSE);
    await client.send(
      MOCK_TOML,
      {
        amount: '100',
        assetCode: 'USDC',
        assetIssuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
        senderId: 'sender-001',
        receiverId: 'receiver-001',
      },
      MOCK_JWT
    );
    const req = mock.history['post']?.[0];
    expect(req?.headers?.['Authorization']).toBe(`Bearer ${MOCK_JWT}`);
  });

  it('throws TransactionError on HTTP error', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep31/transactions')
      .reply(400, { error: 'sender KYC not complete' });
    await expect(
      client.send(
        MOCK_TOML,
        {
          amount: '100',
          assetCode: 'USDC',
          assetIssuer: 'GBBD47...',
          senderId: 's1',
          receiverId: 'r1',
        },
        MOCK_JWT
      )
    ).rejects.toThrow(TransactionError);
  });

  it('fetches a SEP-31 transaction by ID', async () => {
    mock
      .onGet('https://testanchor.stellar.org/sep31/transactions/tx-sep31-001')
      .reply(200, MOCK_TRANSACTION);
    const tx = await client.getTransaction(MOCK_TOML, 'tx-sep31-001', MOCK_JWT);
    expect(tx.id).toBe('tx-sep31-001');
    expect(tx.status).toBe('pending_stellar');
  });

  it('throws TransactionError when transaction not found', async () => {
    mock
      .onGet('https://testanchor.stellar.org/sep31/transactions/nonexistent')
      .reply(404, { error: 'not found' });
    await expect(
      client.getTransaction(MOCK_TOML, 'nonexistent', MOCK_JWT)
    ).rejects.toMatchObject({ code: 'TRANSACTION_FETCH_FAILED' });
  });

  it('patches a transaction with additional fields', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep31/transactions/tx-sep31-001')
      .reply(200);
    await expect(
      client.patchTransaction(
        MOCK_TOML,
        'tx-sep31-001',
        { transaction: { routing_number: '021000021' } },
        MOCK_JWT
      )
    ).resolves.not.toThrow();
  });
});