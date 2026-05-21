import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep6Client } from '../sep/sep6';
import { HttpClient } from '../utils/http';
import { TransactionError } from '../errors';
import type { StellarToml } from '../types';

const MOCK_TOML: StellarToml = {
  TRANSFER_SERVER: 'https://testanchor.stellar.org/sep6',
};

const MOCK_JWT = 'mock.jwt.token';
const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';

const MOCK_DEPOSIT_RESPONSE = {
  how: 'Deposit to account: 1234567890',
  id: 'tx-dep-001',
  eta: 600,
  min_amount: 1,
  max_amount: 10000,
  fee_fixed: 0,
  fee_percent: 0,
};

const MOCK_WITHDRAW_RESPONSE = {
  account_id: 'GCSGSR6KQQ4WMESTKFLOFXTKBN3RDAAKXLK7ATJPVCGQVGXJLCPWAFV',
  id: 'tx-wit-001',
  memo: '12345',
  memo_type: 'id',
  eta: 600,
};

const MOCK_TRANSACTION = {
  transaction: {
    id: 'tx-dep-001',
    kind: 'deposit' as const,
    status: 'completed' as const,
    started_at: '2026-01-01T00:00:00Z',
    completed_at: '2026-01-01T00:10:00Z',
    amount_in: '100',
    amount_out: '99.5',
    amount_fee: '0.5',
  },
};

describe('SEP-6: Programmatic Deposit & Withdrawal', () => {
  let mock: MockAdapter;
  let client: Sep6Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep6Client(new HttpClient());
  });

  afterEach(() => mock.restore());

  it('fetches SEP-6 info successfully', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/info').reply(200, {
      deposit: { USDC: { enabled: true, min_amount: 1, max_amount: 10000 } },
      withdraw: { USDC: { enabled: true } },
    });
    const info = await client.getInfo(MOCK_TOML, MOCK_JWT);
    expect(info.deposit?.['USDC']?.enabled).toBe(true);
  });

  it('throws TransactionError when TRANSFER_SERVER is missing', async () => {
    await expect(client.getInfo({}, MOCK_JWT)).rejects.toMatchObject({
      code: 'DEPOSIT_FAILED',
    });
  });

  it('initiates a deposit and returns instructions', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/deposit').reply(200, MOCK_DEPOSIT_RESPONSE);
    const result = await client.deposit(MOCK_TOML, { assetCode: 'USDC', account: MOCK_ACCOUNT }, MOCK_JWT);
    expect(result.how).toBe('Deposit to account: 1234567890');
    expect(result.id).toBe('tx-dep-001');
  });

  it('sends correct query params on deposit', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/deposit').reply(200, MOCK_DEPOSIT_RESPONSE);
    await client.deposit(
      MOCK_TOML,
      { assetCode: 'USDC', account: MOCK_ACCOUNT, amount: '100', memoType: 'id', memo: '999' },
      MOCK_JWT
    );
    const req = mock.history['get']?.[0];
    expect(req?.params?.asset_code).toBe('USDC');
    expect(req?.params?.amount).toBe('100');
    expect(req?.params?.memo).toBe('999');
  });

  it('throws TransactionError on deposit failure', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/deposit').reply(403, { error: 'KYC required' });
    await expect(
      client.deposit(MOCK_TOML, { assetCode: 'USDC', account: MOCK_ACCOUNT }, MOCK_JWT)
    ).rejects.toThrow(TransactionError);
  });

  it('initiates a withdrawal and returns instructions', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/withdraw').reply(200, MOCK_WITHDRAW_RESPONSE);
    const result = await client.withdraw(
      MOCK_TOML,
      { assetCode: 'USDC', type: 'bank_account', dest: '9876543210' },
      MOCK_JWT
    );
    expect(result.account_id).toBeDefined();
    expect(result.id).toBe('tx-wit-001');
  });

  it('throws TransactionError on withdrawal failure', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/withdraw').reply(400, { error: 'invalid type' });
    await expect(
      client.withdraw(MOCK_TOML, { assetCode: 'USDC', type: 'unknown' }, MOCK_JWT)
    ).rejects.toMatchObject({ code: 'WITHDRAW_FAILED' });
  });

  it('fetches a transaction by ID', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/transaction').reply(200, MOCK_TRANSACTION);
    const tx = await client.getTransaction(MOCK_TOML, 'tx-dep-001', MOCK_JWT);
    expect(tx.id).toBe('tx-dep-001');
    expect(tx.status).toBe('completed');
  });

  it('throws TransactionError when transaction not found', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/transaction').reply(404, { error: 'not found' });
    await expect(
      client.getTransaction(MOCK_TOML, 'nonexistent', MOCK_JWT)
    ).rejects.toMatchObject({ code: 'TRANSACTION_FETCH_FAILED' });
  });

  it('fetches transaction list', async () => {
    mock.onGet('https://testanchor.stellar.org/sep6/transactions').reply(200, {
      transactions: [MOCK_TRANSACTION.transaction],
    });
    const txs = await client.getTransactions(MOCK_TOML, { assetCode: 'USDC' }, MOCK_JWT);
    expect(Array.isArray(txs)).toBe(true);
    expect(txs.length).toBe(1);
    expect(txs[0]?.id).toBe('tx-dep-001');
  });
});