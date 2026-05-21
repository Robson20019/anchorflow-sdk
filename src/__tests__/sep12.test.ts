import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep12Client } from '../sep/sep12';
import { HttpClient } from '../utils/http';
import { KycError } from '../errors';
import type { StellarToml, KycCustomerInfo } from '../types';

const MOCK_TOML: StellarToml = {
  KYC_SERVER: 'https://testanchor.stellar.org/kyc',
};

const MOCK_JWT = 'mock.jwt.token';
const MOCK_ACCOUNT = 'GALFWMPBKRATZOOQV5SYJEASCQJIJAE3IXNMCZL7G57SLX72YNKPRG6H';

const MOCK_NEEDS_INFO: KycCustomerInfo = {
  status: 'NEEDS_INFO',
  fields: {
    first_name: { type: 'string', description: 'First name' },
    last_name: { type: 'string', description: 'Last name' },
    email_address: { type: 'string', description: 'Email address' },
    photo_id_front: { type: 'binary', description: 'ID front', optional: true },
  },
};

const MOCK_ACCEPTED: KycCustomerInfo = {
  id: 'customer-001',
  status: 'ACCEPTED',
};

const MOCK_REJECTED: KycCustomerInfo = {
  id: 'customer-002',
  status: 'REJECTED',
  message: 'Document not accepted',
};

describe('SEP-12: KYC', () => {
  let mock: MockAdapter;
  let client: Sep12Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep12Client(new HttpClient(), 100);
  });

  afterEach(() => {
    mock.restore();
    client.clearCache();
  });

  it('fetches customer info successfully', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(200, MOCK_NEEDS_INFO);
    const info = await client.getCustomer(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT });
    expect(info.status).toBe('NEEDS_INFO');
    expect(info.fields?.['first_name']).toBeDefined();
  });

  it('caches customer info', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(200, MOCK_NEEDS_INFO);
    await client.getCustomer(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT });
    await client.getCustomer(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT });
    expect(mock.history['get']?.length).toBe(1);
  });

  it('throws KycError when KYC_SERVER is missing', async () => {
    await expect(client.getCustomer({}, MOCK_JWT)).rejects.toMatchObject({
      code: 'KYC_FETCH_FAILED',
    });
  });

  it('throws KycError on HTTP error', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(500);
    await expect(client.getCustomer(MOCK_TOML, MOCK_JWT)).rejects.toThrow(KycError);
  });

  it('submits customer data and returns ID', async () => {
    mock.onPut('https://testanchor.stellar.org/kyc/customer').reply(202, { id: 'customer-001' });
    const result = await client.putCustomer(MOCK_TOML, MOCK_JWT, {
      account: MOCK_ACCOUNT,
      first_name: 'Robson',
      last_name: 'Maia',
      email_address: 'robson@test.com',
    });
    expect(result.id).toBe('customer-001');
  });

  it('throws KycError on submit failure', async () => {
    mock.onPut('https://testanchor.stellar.org/kyc/customer').reply(400, { error: 'invalid data' });
    await expect(
      client.putCustomer(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT })
    ).rejects.toMatchObject({ code: 'KYC_SUBMIT_FAILED' });
  });

  it('returns true when status is ACCEPTED', () => {
    expect(client.isKycApproved(MOCK_ACCEPTED)).toBe(true);
  });

  it('returns false when status is NEEDS_INFO', () => {
    expect(client.isKycApproved(MOCK_NEEDS_INFO)).toBe(false);
  });

  it('returns non-optional missing fields', () => {
    const missing = client.getMissingFields(MOCK_NEEDS_INFO);
    expect(missing).toContain('first_name');
    expect(missing).toContain('last_name');
    expect(missing).toContain('email_address');
    expect(missing).not.toContain('photo_id_front');
  });

  it('returns ACCEPTED immediately if already approved', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(200, MOCK_ACCEPTED);
    const status = await client.ensureKycComplete(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT });
    expect(status).toBe('ACCEPTED');
  });

  it('throws KycError when status is REJECTED', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(200, MOCK_REJECTED);
    await expect(
      client.ensureKycComplete(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT })
    ).rejects.toMatchObject({ code: 'KYC_REJECTED' });
  });

  it('throws KycError when required fields are missing from customerData', async () => {
    mock.onGet('https://testanchor.stellar.org/kyc/customer').reply(200, MOCK_NEEDS_INFO);
    await expect(
      client.ensureKycComplete(MOCK_TOML, MOCK_JWT, { account: MOCK_ACCOUNT })
    ).rejects.toMatchObject({ code: 'KYC_MISSING_FIELDS' });
  });

  it('submits data and returns updated status when fields are provided', async () => {
    mock
      .onGet('https://testanchor.stellar.org/kyc/customer')
      .replyOnce(200, MOCK_NEEDS_INFO)
      .onPut('https://testanchor.stellar.org/kyc/customer')
      .reply(202, { id: 'customer-001' })
      .onGet('https://testanchor.stellar.org/kyc/customer')
      .reply(200, MOCK_ACCEPTED);

    const status = await client.ensureKycComplete(MOCK_TOML, MOCK_JWT, {
      account: MOCK_ACCOUNT,
      first_name: 'Robson',
      last_name: 'Maia',
      email_address: 'robson@test.com',
    });

    expect(status).toBe('ACCEPTED');
  });
});