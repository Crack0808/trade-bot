/**
 * GeckoTerminal API Types
 * 
 * Type definitions for GeckoTerminal API responses
 * Used for fetching real historical OHLCV data
 */

// ============================================
// Network and Timeframe Mappings
// ============================================

/**
 * Chain ID to GeckoTerminal network name mapping
 */
export const CHAIN_ID_TO_GECKO_NETWORK: Record<number, string> = {
  1: 'eth',
  56: 'bsc',
  137: 'polygon_pos',
  42161: 'arbitrum',
  8453: 'base',
  10: 'optimism',
  43114: 'avax',
  250: 'ftm',
  25: 'cronos',
  100: 'gnosis',
  324: 'zksync',
  59144: 'linea',
  534352: 'scroll',
  81457: 'blast',
  5000: 'mantle',
};

/**
 * Timeframe to GeckoTerminal aggregate parameter mapping
 * Note: GeckoTerminal only supports: day, hour, minute, second
 * For unsupported timeframes, we fall back to the closest supported one
 */
export const TIMEFRAME_TO_GECKO_AGGREGATE: Record<string, string> = {
  '1m': 'minute',
  '5m': 'minute',   // GeckoTerminal doesn't support 5m, use minute
  '15m': 'minute',  // GeckoTerminal doesn't support 15m, use minute
  '1h': 'hour',
  '4h': 'hour',     // GeckoTerminal doesn't support 4h, use hour
  '1d': 'day',
};

/**
 * Supported GeckoTerminal networks
 */
export type GeckoNetwork = 
  | 'eth' 
  | 'bsc' 
  | 'polygon_pos' 
  | 'arbitrum' 
  | 'base' 
  | 'optimism'
  | 'avax'
  | 'ftm'
  | 'cronos'
  | 'gnosis'
  | 'zksync'
  | 'linea'
  | 'scroll'
  | 'blast'
  | 'mantle';

/**
 * Supported GeckoTerminal timeframes
 * Note: GeckoTerminal only supports these 4 timeframes
 */
export type GeckoTimeframe = 'minute' | 'hour' | 'day' | 'second';

// ============================================
// Pool Types
// ============================================

/**
 * Pool information from GeckoTerminal
 */
export interface GeckoPoolInfo {
  address: string;
  name: string;
  network: string;
  dex: string;
  baseToken: {
    address: string;
    symbol: string;
    name: string;
  };
  quoteToken: {
    address: string;
    symbol: string;
    name: string;
  };
  priceUsd: number;
  reserveUsd: number;
  volume24h: number;
  priceChange24h: number;
}

/**
 * Pool search result from GeckoTerminal API
 */
export interface GeckoPoolSearchResult {
  id: string;
  type: 'pool';
  attributes: {
    address: string;
    name: string;
    pool_created_at: string;
    reserve_in_usd: string;
    base_token_price_usd: string;
    quote_token_price_usd: string;
    base_token_price_native_currency: string;
    quote_token_price_native_currency: string;
    base_token_price_quote_token: string;
    quote_token_price_base_token: string;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    price_change_percentage: {
      h1?: string;
      h24?: string;
      h6?: string;
      m5?: string;
    };
    transactions: {
      h1?: { buys: number; sells: number };
      h24?: { buys: number; sells: number };
    };
    volume_usd: {
      h1?: string;
      h24?: string;
      h6?: string;
      m5?: string;
    };
  };
  relationships?: {
    base_token?: { data: { id: string; type: string } };
    quote_token?: { data: { id: string; type: string } };
    dex?: { data: { id: string; type: string } };
  };
}

// ============================================
// OHLCV Types
// ============================================

/**
 * Single OHLCV candle from GeckoTerminal
 * Format: [timestamp, open, high, low, close, volume]
 */
export type GeckoOHLCVCandle = [number, string, string, string, string, string];

/**
 * OHLCV response from GeckoTerminal API
 */
export interface GeckoOHLCVResponse {
  data: {
    id: string;
    type: 'ohlcv_list';
    attributes: {
      ohlcv_list: GeckoOHLCVCandle[];
    };
  };
  meta?: {
    base?: {
      address: string;
      name: string;
      symbol: string;
      coingecko_coin_id: string | null;
    };
    quote?: {
      address: string;
      name: string;
      symbol: string;
      coingecko_coin_id: string | null;
    };
  };
}

/**
 * Normalized OHLCV data point
 */
export interface NormalizedOHLCV {
  timestamp: number;  // Unix timestamp in seconds
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

// ============================================
// API Response Types
// ============================================

/**
 * Pool search API response
 */
export interface GeckoPoolSearchResponse {
  data: GeckoPoolSearchResult[];
  included?: Array<{
    id: string;
    type: 'token' | 'dex' | 'network';
    attributes: Record<string, any>;
  }>;
}

/**
 * Token info from GeckoTerminal
 */
export interface GeckoTokenInfo {
  id: string;
  type: 'token';
  attributes: {
    address: string;
    name: string;
    symbol: string;
    decimals: number;
    coingecko_coin_id: string | null;
    price_usd: string;
    fdv_usd: string | null;
    total_reserve_in_usd: string;
    volume_usd: {
      h24: string;
    };
    market_cap_usd: string | null;
  };
}

// ============================================
// Service Types
// ============================================

/**
 * GeckoTerminal provider configuration
 */
export interface GeckoTerminalConfig {
  baseUrl: string;
  rateLimitPerMinute: number;
  timeout: number;
  cachePoolsTTL: number;  // Pool cache TTL in ms
  cacheOHLCVTTL: Record<string, number>;  // OHLCV cache TTL by timeframe
}

/**
 * Default configuration
 */
export const DEFAULT_GECKO_CONFIG: GeckoTerminalConfig = {
  baseUrl: 'https://api.geckoterminal.com/api/v2',
  rateLimitPerMinute: 30,
  timeout: 10000,
  cachePoolsTTL: 5 * 60 * 1000,  // 5 minutes
  cacheOHLCVTTL: {
    '1m': 30 * 1000,        // 30 seconds
    '5m': 2 * 60 * 1000,    // 2 minutes
    '15m': 5 * 60 * 1000,   // 5 minutes
    '1h': 15 * 60 * 1000,   // 15 minutes
    '4h': 30 * 60 * 1000,   // 30 minutes
    '1d': 2 * 60 * 60 * 1000, // 2 hours
  },
};

/**
 * Result from getOHLCV with metadata
 */
export interface OHLCVResult {
  klines: NormalizedOHLCV[];
  source: 'geckoterminal' | 'mock';
  poolAddress?: string;
  poolName?: string;
  network?: string;
  isRealData: boolean;
  lastUpdated: number;
}

/**
 * Error types for GeckoTerminal operations
 */
export enum GeckoErrorCode {
  NETWORK_NOT_SUPPORTED = 'NETWORK_NOT_SUPPORTED',
  POOL_NOT_FOUND = 'POOL_NOT_FOUND',
  RATE_LIMITED = 'RATE_LIMITED',
  API_ERROR = 'API_ERROR',
  TIMEOUT = 'TIMEOUT',
  INVALID_RESPONSE = 'INVALID_RESPONSE',
}

export class GeckoTerminalError extends Error {
  constructor(
    message: string,
    public code: GeckoErrorCode,
    public details?: any
  ) {
    super(message);
    this.name = 'GeckoTerminalError';
  }
}
