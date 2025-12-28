/**
 * Market Data Types for DEX Quant Trading Bot
 */

export type Address = `0x${string}`;

export interface TradingPair {
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
}

export interface PriceData {
  price: bigint;
  decimals: number;
  timestamp: number;
  source: 'dex' | 'oracle';
}

export interface OHLCV {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface KlineParams {
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  timeframe: '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
  limit: number;
  startTime?: number;
  endTime?: number;
}

export interface LiquidityDepth {
  pair: TradingPair;
  bids: Array<{ price: number; amount: number }>;
  asks: Array<{ price: number; amount: number }>;
  timestamp: number;
}

export interface PriceCallback {
  (price: PriceData): void;
}

export type Unsubscribe = () => void;

export interface TokenInfo {
  address: Address;
  symbol: string;
  decimals: number;
  chainId: number;
}

export interface DEXPool {
  address: Address;
  token0: Address;
  token1: Address;
  reserve0: bigint;
  reserve1: bigint;
  fee: number; // basis points
}
