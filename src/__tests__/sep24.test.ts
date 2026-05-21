import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep24Client } from '../sep/sep24';
import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import type { StellarToml } from '../types';

const MOCK_TOML: StellarToml = {
  TRANSFER_SERVER_SEP0024: 'https://testanchor.stellar.org/sep24',
};

const MOCK_JWT = 'mock.jwt.token';
const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';

const MOCK_INTERACTIVE_RESPONSE = {
  type: 'interactive_customer_info_needed',
  url: 'https://anchor-ref-ui-testanchor.stellar.org?transaction_id=abc123&token=xyz',
  id: 'tx-sep24-001',
};

const MOCK_TRANSACTION = {
  transaction: {
    id: 'tx-sep24-001',
    kind: 'deposit' as const,
    status: 'completed' as const,
    started_at: '2026-01-01T00:00:00Z',
    amount_in: '50',
    amount_out: '49.5',
    amount_fee: '0.5',
  },
};

describe('SEP-24: Interactive Deposit & Withdrawal', () => {
  let mock: MockAdapter;
  let client: Sep24Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep24Client(new HttpClient());
  });

  afterEach(() => mock.restore());

  it('initiates interactive deposit and returns URL', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/deposit/interactive')
      .reply(200, MOCK_INTERACTIVE_RESPONSE);
    const result = await client.deposit(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT);
    expect(result.type).toBe('interactive_customer_info_needed');
    expect(result.url).toContain('https://anchor-ref-ui-testanchor.stellar.org');
    expect(result.id).toBe('tx-sep24-001');
  });

  it('sends Authorization header with JWT', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/deposit/interactive')
      .reply(200, MOCK_INTERACTIVE_RESPONSE);
    await client.deposit(MOCK_TOML, { assetCode: 'USDC', account: MOCK_ACCOUNT }, MOCK_JWT);
    const req = mock.history['post']?.[0];
    expect(req?.headers?.['Authorization']).toBe(`Bearer ${MOCK_JWT}`);
  });

  it('throws TransactionError when TRANSFER_SERVER_SEP0024 is missing', async () => {
    await expect(
      client.deposit({}, { assetCode: 'USDC' }, MOCK_JWT)
    ).rejects.toMatchObject({ code: 'SEP24_INIT_FAILED' });
  });

  it('throws TransactionError on unexpected response type', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/deposit/interactive')
      .reply(200, { type: 'error', error: 'KYC not complete' });
    await expect(
      client.deposit(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT)
    ).rejects.toMatchObject({ code: 'SEP24_INIT_FAILED' });
  });

  it('throws TransactionError on HTTP error', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/deposit/interactive')
      .reply(403, { error: 'unauthorized' });
    await expect(
      client.deposit(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT)
    ).rejects.toThrow(TransactionError);
  });

  it('initiates interactive withdrawal and returns URL', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/withdraw/interactive')
      .reply(200, MOCK_INTERACTIVE_RESPONSE);
    const result = await client.withdraw(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT);
    expect(result.type).toBe('interactive_customer_info_needed');
    expect(result.id).toBe('tx-sep24-001');
  });

  it('throws TransactionError on withdrawal HTTP error', async () => {
    mock
      .onPost('https://testanchor.stellar.org/sep24/transactions/withdraw/interactive')
      .reply(401, { error: 'token expired' });
    await expect(
      client.withdraw(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT)
    ).rejects.toMatchObject({ code: 'SEP24_INIT_FAILED' });
  });

  it('fetches a SEP-24 transaction by ID', async () => {
    mock
      .onGet('https://testanchor.stellar.org/sep24/transaction')
      .reply(200, MOCK_TRANSACTION);
    const tx = await client.getTransaction(MOCK_TOML, 'tx-sep24-001', MOCK_JWT);
    expect(tx.id).toBe('tx-sep24-001');
    expect(tx.status).toBe('completed');
  });

  it('sends correct transaction ID param', async () => {
    mock.onGet('https://testanchor.stellar.org/sep24/transaction').reply(200, MOCK_TRANSACTION);
    await client.getTransaction(MOCK_TOML, 'tx-sep24-001', MOCK_JWT);
    const req = mock.history['get']?.[0];
    expect(req?.params?.id).toBe('tx-sep24-001');
  });

  it('throws TransactionError when transaction not found', async () => {
    mock
      .onGet('https://testanchor.stellar.org/sep24/transaction')
      .reply(404, { error: 'not found' });
    await expect(
      client.getTransaction(MOCK_TOML, 'nonexistent', MOCK_JWT)
    ).rejects.toMatchObject({ code: 'TRANSACTION_FETCH_FAILED' });
  });

  it('fetches SEP-24 transaction list', async () => {
    mock
      .onGet('https://testanchor.stellar.org/sep24/transactions')
      .reply(200, { transactions: [MOCK_TRANSACTION.transaction] });
    const txs = await client.getTransactions(
      MOCK_TOML,
      { assetCode: 'USDC', kind: 'deposit', limit: 10 },
      MOCK_JWT
    );
    expect(txs.length).toBe(1);
    expect(txs[0]?.kind).toBe('deposit');
  });
});