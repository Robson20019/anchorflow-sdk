import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { Sep38Client } from '../sep/sep38';
import { HttpClient } from '../utils/http';
import { AnchorFlowError } from '../errors';
import type { StellarToml, Sep38Quote } from '../types';

const MOCK_TOML = {
  QUOTE_SERVER: 'https://testanchor.stellar.org/sep38',
} as StellarToml;

const MOCK_JWT = 'mock.jwt.token';
const STELLAR_USDC = 'stellar:USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const FIAT_BRL = 'iso4217:BRL';

const MOCK_INFO = {
  assets: [
    {
      asset: STELLAR_USDC,
      country_codes: ['BRA', 'USA'],
      sell_delivery_methods: [{ name: 'PIX', description: 'Brazilian instant payment' }],
      buy_delivery_methods: [{ name: 'PIX', description: 'Brazilian instant payment' }],
    },
    { asset: FIAT_BRL, country_codes: ['BRA'] },
  ],
};

const MOCK_PRICES = {
  buy_assets: [{ asset: FIAT_BRL, price: '5.42', decimals: 2 }],
};

const MOCK_PRICE = {
  total_price: '5.50',
  price: '5.42',
  sell_amount: '100',
  buy_amount: '542',
  fee: { total: '8', asset: FIAT_BRL },
};

const MOCK_QUOTE: Sep38Quote = {
  id: 'quote-001',
  expires_at: new Date(Date.now() + 300_000).toISOString(),
  total_price: '5.50',
  price: '5.42',
  sell_asset: STELLAR_USDC,
  buy_asset: FIAT_BRL,
  sell_amount: '100',
  buy_amount: '542',
  fee: { total: '8', asset: FIAT_BRL },
};

const MOCK_EXPIRED_QUOTE: Sep38Quote = {
  ...MOCK_QUOTE,
  id: 'quote-expired',
  expires_at: new Date(Date.now() - 60_000).toISOString(),
};

describe('SEP-38: Anchor RFQ (Quote/Exchange)', () => {
  let mock: MockAdapter;
  let client: Sep38Client;

  beforeEach(() => {
    mock = new MockAdapter(axios);
    client = new Sep38Client(new HttpClient());
  });

  afterEach(() => mock.restore());

  it('fetches supported asset pairs from anchor', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/info').reply(200, MOCK_INFO);
    const info = await client.getInfo(MOCK_TOML);
    expect(info.assets.length).toBe(2);
    expect(info.assets[0]?.asset).toBe(STELLAR_USDC);
    expect(info.assets[0]?.sell_delivery_methods?.[0]?.name).toBe('PIX');
  });

  it('throws when QUOTE_SERVER is missing', async () => {
    await expect(client.getInfo({})).rejects.toMatchObject({
      code: 'ANCHOR_NOT_SUPPORTED',
    });
  });

  it('passes JWT when provided to getInfo', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/info').reply(200, MOCK_INFO);
    await client.getInfo(MOCK_TOML, MOCK_JWT);
    const req = mock.history['get']?.[0];
    expect(req?.headers?.['Authorization']).toBe(`Bearer ${MOCK_JWT}`);
  });

  it('fetches indicative prices for a sell asset', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/prices').reply(200, MOCK_PRICES);
    const result = await client.getPrices(MOCK_TOML, {
      sellAsset: STELLAR_USDC,
      sellAmount: '100',
      context: 'sep6',
    });
    expect(result.buy_assets.length).toBe(1);
    expect(result.buy_assets[0]?.price).toBe('5.42');
  });

  it('fetches indicative price for a specific asset pair', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/price').reply(200, MOCK_PRICE);
    const result = await client.getPrice(MOCK_TOML, {
      sellAsset: STELLAR_USDC,
      buyAsset: FIAT_BRL,
      sellAmount: '100',
      context: 'sep6',
    });
    expect(result.total_price).toBe('5.50');
    expect(result.price).toBe('5.42');
    expect(result.fee.total).toBe('8');
  });

  it('throws when both sellAmount and buyAmount are provided', async () => {
    await expect(
      client.getPrice(MOCK_TOML, {
        sellAsset: STELLAR_USDC,
        buyAsset: FIAT_BRL,
        sellAmount: '100',
        buyAmount: '542',
        context: 'sep6',
      })
    ).rejects.toMatchObject({ code: 'INVALID_CONFIG' });
  });

  it('throws when neither sellAmount nor buyAmount is provided', async () => {
    await expect(
      client.getPrice(MOCK_TOML, {
        sellAsset: STELLAR_USDC,
        buyAsset: FIAT_BRL,
        context: 'sep6',
      })
    ).rejects.toMatchObject({ code: 'INVALID_CONFIG' });
  });

  it('requests a firm quote and returns quote with ID', async () => {
    mock.onPost('https://testanchor.stellar.org/sep38/quote').reply(201, MOCK_QUOTE);
    const quote = await client.requestQuote(
      MOCK_TOML,
      { sellAsset: STELLAR_USDC, buyAsset: FIAT_BRL, sellAmount: '100', context: 'sep6' },
      MOCK_JWT
    );
    expect(quote.id).toBe('quote-001');
    expect(quote.sell_amount).toBe('100');
    expect(quote.buy_amount).toBe('542');
  });

  it('sends correct body on requestQuote', async () => {
    mock.onPost('https://testanchor.stellar.org/sep38/quote').reply(201, MOCK_QUOTE);
    await client.requestQuote(
      MOCK_TOML,
      {
        sellAsset: STELLAR_USDC,
        buyAsset: FIAT_BRL,
        sellAmount: '100',
        context: 'sep31',
        countryCode: 'BRA',
        sellDeliveryMethod: 'PIX',
      },
      MOCK_JWT
    );
    const req = mock.history['post']?.[0];
    const body = JSON.parse(req?.data as string) as Record<string, unknown>;
    expect(body['sell_asset']).toBe(STELLAR_USDC);
    expect(body['context']).toBe('sep31');
    expect(body['country_code']).toBe('BRA');
    expect(body['sell_delivery_method']).toBe('PIX');
  });

  it('throws when both amounts provided on requestQuote', async () => {
    await expect(
      client.requestQuote(
        MOCK_TOML,
        { sellAsset: STELLAR_USDC, buyAsset: FIAT_BRL, sellAmount: '100', buyAmount: '542', context: 'sep6' },
        MOCK_JWT
      )
    ).rejects.toMatchObject({ code: 'INVALID_CONFIG' });
  });

  it('throws on HTTP error during requestQuote', async () => {
    mock.onPost('https://testanchor.stellar.org/sep38/quote').reply(400, { error: 'amount too small' });
    await expect(
      client.requestQuote(
        MOCK_TOML,
        { sellAsset: STELLAR_USDC, buyAsset: FIAT_BRL, sellAmount: '0.001', context: 'sep6' },
        MOCK_JWT
      )
    ).rejects.toThrow(AnchorFlowError);
  });

  it('retrieves an existing quote by ID', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/quote/quote-001').reply(200, MOCK_QUOTE);
    const quote = await client.getQuote(MOCK_TOML, 'quote-001', MOCK_JWT);
    expect(quote.id).toBe('quote-001');
    expect(quote.price).toBe('5.42');
  });

  it('throws when quote not found', async () => {
    mock.onGet('https://testanchor.stellar.org/sep38/quote/nonexistent').reply(404, { error: 'not found' });
    await expect(
      client.getQuote(MOCK_TOML, 'nonexistent', MOCK_JWT)
    ).rejects.toThrow(AnchorFlowError);
  });

  it('returns true for a quote with future expiry', () => {
    expect(client.isQuoteValid(MOCK_QUOTE)).toBe(true);
  });

  it('returns false for an expired quote', () => {
    expect(client.isQuoteValid(MOCK_EXPIRED_QUOTE)).toBe(false);
  });

  it('formatStellarAsset builds correct identifier', () => {
    const asset = Sep38Client.formatStellarAsset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5');
    expect(asset).toBe('stellar:USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5');
  });

  it('formatFiatAsset builds correct identifier', () => {
    expect(Sep38Client.formatFiatAsset('BRL')).toBe('iso4217:BRL');
    expect(Sep38Client.formatFiatAsset('usd')).toBe('iso4217:USD');
  });
});