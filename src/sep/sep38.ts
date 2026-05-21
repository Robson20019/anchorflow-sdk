/**
 * AnchorFlow SDK – SEP-38: Anchor RFQ (Request for Quote)
 */

import { HttpClient } from '../utils/http';
import { AnchorFlowError } from '../errors';
import { validate, Schemas } from '../utils/validation';
import type {
  StellarToml,
  Sep38Info,
  Sep38PriceRequest,
  Sep38PriceResponse,
  Sep38PricesRequest,
  Sep38PricesResponse,
  Sep38QuoteRequest,
  Sep38Quote,
} from '../types';

export class Sep38Client {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  private getQuoteServer(toml: StellarToml): string {
    const server = (toml as Record<string, unknown>)['QUOTE_SERVER'] as string | undefined;
    if (!server) {
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        'Anchor does not support SEP-38 (QUOTE_SERVER missing from stellar.toml)'
      );
    }
    return server;
  }

  /** Busca os pares de ativos suportados pelo anchor */
  async getInfo(toml: StellarToml, jwtToken?: string): Promise<Sep38Info> {
    const server = this.getQuoteServer(toml);
    try {
      return await this.http.get<Sep38Info>(`${server}/info`, { jwtToken });
    } catch (error) {
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        'Failed to fetch SEP-38 info',
        { originalError: error }
      );
    }
  }

  /** Preços indicativos para todos os ativos de compra dado um ativo de venda */
  async getPrices(
    toml: StellarToml,
    request: Sep38PricesRequest,
    jwtToken?: string
  ): Promise<Sep38PricesResponse> {
    const server = this.getQuoteServer(toml);

    const params: Record<string, string> = {
      sell_asset: request.sellAsset,
      sell_amount: request.sellAmount,
    };
    if (request.countryCode) params['country_code'] = request.countryCode;
    if (request.context) params['context'] = request.context;

    try {
      return await this.http.get<Sep38PricesResponse>(`${server}/prices`, {
        params,
        jwtToken,
      });
    } catch (error) {
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        'Failed to fetch SEP-38 prices',
        { originalError: error }
      );
    }
  }

  /** Preço indicativo para um par específico de ativos */
  async getPrice(
    toml: StellarToml,
    request: Sep38PriceRequest,
    jwtToken?: string
  ): Promise<Sep38PriceResponse> {
    const server = this.getQuoteServer(toml);

    if (request.sellAmount && request.buyAmount) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'SEP-38 GET /price: provide either sellAmount or buyAmount, not both'
      );
    }
    if (!request.sellAmount && !request.buyAmount) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'SEP-38 GET /price: either sellAmount or buyAmount is required'
      );
    }

    const params: Record<string, string> = {
      sell_asset: request.sellAsset,
      buy_asset: request.buyAsset,
      context: request.context,
    };
    if (request.sellAmount) params['sell_amount'] = request.sellAmount;
    if (request.buyAmount) params['buy_amount'] = request.buyAmount;
    if (request.countryCode) params['country_code'] = request.countryCode;

    try {
      const raw = await this.http.get<unknown>(`${server}/price`, { params, jwtToken });
      return validate(Schemas.Sep38PriceResponse, raw, 'SEP-38 GET /price');
    } catch (error) {
      if (error instanceof AnchorFlowError) throw error;
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        'Failed to fetch SEP-38 price',
        { originalError: error }
      );
    }
  }

  /** Solicita uma cotação firme (vinculante) ao anchor */
  async requestQuote(
    toml: StellarToml,
    request: Sep38QuoteRequest,
    jwtToken: string
  ): Promise<Sep38Quote> {
    const server = this.getQuoteServer(toml);

    if (request.sellAmount && request.buyAmount) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'SEP-38 POST /quote: provide either sellAmount or buyAmount, not both'
      );
    }
    if (!request.sellAmount && !request.buyAmount) {
      throw new AnchorFlowError(
        'INVALID_CONFIG',
        'SEP-38 POST /quote: either sellAmount or buyAmount is required'
      );
    }

    const body: Record<string, string | undefined> = {
      sell_asset: request.sellAsset,
      buy_asset: request.buyAsset,
      context: request.context,
      sell_amount: request.sellAmount,
      buy_amount: request.buyAmount,
      expire_after: request.expireAfter,
      sell_delivery_method: request.sellDeliveryMethod,
      buy_delivery_method: request.buyDeliveryMethod,
      country_code: request.countryCode,
    };

    const cleanBody = Object.fromEntries(
      Object.entries(body).filter(([, v]) => v !== undefined)
    );

    try {
      const raw = await this.http.post<unknown>(`${server}/quote`, cleanBody, { jwtToken });
      return validate(Schemas.Sep38Quote, raw, 'SEP-38 POST /quote');
    } catch (error) {
      if (error instanceof AnchorFlowError) throw error;
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        'Failed to request SEP-38 firm quote',
        { originalError: error }
      );
    }
  }

  /** Recupera uma cotação firme existente pelo ID */
  async getQuote(
    toml: StellarToml,
    quoteId: string,
    jwtToken: string
  ): Promise<Sep38Quote> {
    const server = this.getQuoteServer(toml);
    try {
      return await this.http.get<Sep38Quote>(
        `${server}/quote/${quoteId}`,
        { jwtToken }
      );
    } catch (error) {
      throw new AnchorFlowError(
        'ANCHOR_NOT_SUPPORTED',
        `Failed to fetch SEP-38 quote ${quoteId}`,
        { originalError: error }
      );
    }
  }

  /** Verifica se uma cotação firme ainda é válida */
  isQuoteValid(quote: Sep38Quote): boolean {
    return new Date(quote.expires_at) > new Date(Date.now() + 10_000);
  }

  /** Formata um ativo Stellar: ('USDC', 'GBBD47...') → 'stellar:USDC:GBBD47...' */
  static formatStellarAsset(code: string, issuer: string): string {
    return `stellar:${code}:${issuer}`;
  }

  /** Formata um ativo fiat: ('BRL') → 'iso4217:BRL' */
  static formatFiatAsset(currencyCode: string): string {
    return `iso4217:${currencyCode.toUpperCase()}`;
  }
}