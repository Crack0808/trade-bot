/**
 * TradingView Chart Library Type Definitions
 * 
 * 为TradingView图表库提供TypeScript类型支持
 */

// 基础类型定义
export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';

export interface OHLCV {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// TradingView Chart 配置
export interface ChartConfig {
  symbol: string;
  timeframe: Timeframe;
  theme: 'dark' | 'light';
  features: ChartFeatures;
  datafeed?: IDatafeed;
}

export interface ChartFeatures {
  indicators: boolean;
  drawingTools: boolean;
  orderBook: boolean;
  tradeHistory: boolean;
  alerts: boolean;
  publishing: boolean;
}

export interface ChartTheme {
  backgroundColor: string;
  gridColor: string;
  textColor: string;
  candleUpColor: string;
  candleDownColor: string;
  volumeUpColor: string;
  volumeDownColor: string;
}

// TradingView Chart 接口
export interface ITradingViewChart {
  initialize(container: HTMLElement, config: ChartConfig): Promise<void>;
  setSymbol(symbol: string): Promise<void>;
  setTimeframe(timeframe: Timeframe): void;
  applyTheme(theme: ChartTheme): void;
  destroy(): void;
}

// UDF (Universal Data Feed) 接口
export interface IDatafeed {
  onReady(callback: (config: DatafeedConfiguration) => void): void;
  
  searchSymbols(
    userInput: string,
    exchange: string,
    symbolType: string,
    onResult: (symbols: SearchSymbol[]) => void
  ): void;
  
  resolveSymbol(
    symbolName: string,
    onResolve: (symbolInfo: SymbolInfo) => void,
    onError: (reason: string) => void
  ): void;
  
  getBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    periodParams: PeriodParams,
    onResult: (bars: Bar[], meta: HistoryMetadata) => void,
    onError: (reason: string) => void
  ): void;
  
  subscribeBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    onTick: (bar: Bar) => void,
    listenerGuid: string,
    onResetCacheNeededCallback: () => void
  ): void;
  
  unsubscribeBars(listenerGuid: string): void;
}

export interface DatafeedConfiguration {
  supported_resolutions: string[];
  supports_marks: boolean;
  supports_timescale_marks: boolean;
  supports_time: boolean;
  exchanges: Exchange[];
}

export interface Exchange {
  value: string;
  name: string;
  desc: string;
}

export interface SearchSymbol {
  symbol: string;
  full_name: string;
  description: string;
  exchange: string;
  ticker: string;
  type: string;
}

export interface SymbolInfo {
  name: string;
  full_name: string;
  description: string;
  type: 'crypto';
  session: '24x7';
  timezone: 'Etc/UTC';
  ticker: string;
  exchange: string;
  minmov: number;
  pricescale: number;
  has_intraday: boolean;
  has_weekly_and_monthly: boolean;
  supported_resolutions: string[];
  volume_precision: number;
  data_status: 'streaming' | 'endofday' | 'pulsed' | 'delayed_streaming';
}

export interface PeriodParams {
  from: number;
  to: number;
  countBack: number;
  firstDataRequest: boolean;
}

export interface HistoryMetadata {
  noData?: boolean;
  nextTime?: number;
}

// 价格数据相关类型
export interface PriceQuote {
  price: bigint;
  decimals: number;
  timestamp: number;
  sources: PriceSource[];
  confidence: number; // 0-1, 置信度
}

export interface PriceSource {
  name: string; // 'uniswap-v3', 'sushiswap', etc.
  price: bigint;
  liquidity: bigint;
  weight: number;
}

export interface ValidationResult {
  isValid: boolean;
  confidence: number;
  anomalies: string[];
  alternativePrice?: bigint;
}

// 实时数据相关类型
export interface TickData {
  symbol: string;
  price: number;
  volume: number;
  timestamp: number;
  change24h: number;
  high24h: number;
  low24h: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface SubscriptionInfo {
  symbol: string;
  callback: TickCallback;
  subscriptionId: string;
  createdAt: number;
}

export type TickCallback = (tick: TickData) => void;
export type PriceUpdateCallback = (quote: PriceQuote) => void;
export type Unsubscribe = () => void;

// 代币相关类型
export interface TokenInfo {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
  tags?: string[];
  verified: boolean;
}

export interface TradingPair {
  tokenIn: TokenInfo;
  tokenOut: TokenInfo;
  chainId: number;
}

export interface TokenList {
  name: string;
  version: {
    major: number;
    minor: number;
    patch: number;
  };
  tokens: TokenInfo[];
  keywords: string[];
  logoURI: string;
  timestamp: string;
}

// Symbol Resolver 接口
export interface ISymbolResolver {
  // 解析代币信息
  resolveToken(address: string, chainId: number): Promise<TokenInfo>;
  
  // 搜索代币
  searchTokens(query: string, chainId: number): Promise<TokenInfo[]>;
  
  // 格式化交易对
  formatTradingPair(tokenIn: TokenInfo, tokenOut: TokenInfo): string;
  
  // 解析交易对字符串
  parseTradingPair(pairString: string): { base: string; quote: string } | null;
  
  // 缓存管理
  invalidateCache(address: string, chainId: number): void;
  
  // 加载代币列表
  loadTokenList(url: string): Promise<TokenList>;
  
  // 获取热门代币
  getPopularTokens(chainId: number, limit?: number): Promise<TokenInfo[]>;
  
  // 生成缩短符号 (Requirements 5.5)
  generateShortSymbol(address: string): string;
  
  // 生成缩短名称 (Requirements 5.5)
  generateShortName(address: string): string;
  
  // 验证代币地址
  validateTokenAddress(address: string): boolean;
  
  // 缓存统计和管理 (Requirements 5.6)
  getCacheStats(): any;
  getCacheSize(): any;
  cleanupCache(): void;
  clearCache(): void;
  warmupCache(chainId: number): Promise<void>;
}

// 历史数据参数
export interface HistoricalParams {
  tokenIn: string;
  tokenOut: string;
  chainId: number;
  timeframe: Timeframe;
  from: number;
  to: number;
  limit?: number;
}

// 错误类型
export class TradingViewError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message);
    this.name = 'TradingViewError';
  }
}

export class DatafeedError extends TradingViewError {
  constructor(message: string, details?: any) {
    super(message, 'DATAFEED_ERROR', details);
    this.name = 'DatafeedError';
  }
}

export class PriceOracleError extends TradingViewError {
  constructor(message: string, details?: any) {
    super(message, 'PRICE_ORACLE_ERROR', details);
    this.name = 'PriceOracleError';
  }
}