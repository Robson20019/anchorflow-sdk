/**
 * AnchorFlow SDK – HTTP Client
 * Axios-based HTTP client with auth injection and error normalization
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import { NetworkError } from '../errors';

export interface HttpClientOptions {
  baseURL?: string;
  timeout?: number;
  jwtToken?: string;
}

export interface RequestOptions extends AxiosRequestConfig {
  jwtToken?: string;
}

export class HttpClient {
  private readonly client: AxiosInstance;

  constructor(options: HttpClientOptions = {}) {
    this.client = axios.create({
      timeout: options.timeout ?? 30_000,
      baseURL: options.baseURL,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AnchorFlow-SDK/0.1.0',
      },
    });
  }

  async get<T>(url: string, options: RequestOptions = {}): Promise<T> {
    try {
      const { jwtToken, ...config } = options;
      const response = await this.client.get<T>(url, {
        ...config,
        headers: {
          ...config.headers,
          ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}),
        },
      });
      return response.data;
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  async post<T>(url: string, data?: unknown, options: RequestOptions = {}): Promise<T> {
    try {
      const { jwtToken, ...config } = options;
      const response = await this.client.post<T>(url, data, {
        ...config,
        headers: {
          ...config.headers,
          ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}),
        },
      });
      return response.data;
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  async postForm<T>(
    url: string,
    data: Record<string, string | undefined>,
    options: RequestOptions = {}
  ): Promise<T> {
    const { jwtToken, ...config } = options;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) params.append(key, value);
    }
    try {
      const response = await this.client.post<T>(url, params, {
        ...config,
        headers: {
          ...config.headers,
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}),
        },
      });
      return response.data;
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  async putMultipart<T>(
    url: string,
    data: Record<string, string | Blob | undefined>,
    options: RequestOptions = {}
  ): Promise<T> {
    const { jwtToken, ...config } = options;
    const form = new FormData();
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) form.append(key, value as string);
    }
    try {
      const response = await this.client.put<T>(url, form, {
        ...config,
        headers: {
          ...config.headers,
          'Content-Type': 'multipart/form-data',
          ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}),
        },
      });
      return response.data;
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  private normalizeError(error: unknown): NetworkError {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<{ error?: string; message?: string }>;
      const status = axiosError.response?.status;
      const apiMessage =
        axiosError.response?.data?.error ??
        axiosError.response?.data?.message ??
        axiosError.message;
      return new NetworkError(apiMessage, {
        httpStatus: status,
        originalError: error,
      });
    }
    if (error instanceof Error) {
      return new NetworkError(error.message, { originalError: error });
    }
    return new NetworkError('An unknown network error occurred', { originalError: error });
  }
}

export const defaultHttpClient = new HttpClient();