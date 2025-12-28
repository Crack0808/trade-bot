# Design Document: TradingView Integration

## Overview

集成TradingView Charting Library到DEX交易界面，提供专业级的图表分析功能。系统将实现TradingView UDF (Universal Data Feed) 规范，连接真实的DEX价格数据源，并通过WebSocket提供实时价格更新。

核心设计原则：
- **专业体验**：提供与主流交易平台相当的图表功能
- **数据准确性**：使用真实DEX价格，多源验证确保准确性
- **实时性**：亚秒级价格更新，支持高频交易需求
- **性能优化**：异步加载，智能缓存，资源管理
- **移动友好**：响应式设计，触控优化

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Frontend (React)                                │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    TradingView Chart Container                        │   │
│  │                                                                      │   │
│  │  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐  │   │
│  │  │ Chart Widget    │    │ Symbol Resolver │    │ Theme Manager   │  │   │
│  │  │                 │    │                 │    │                 │  │   │
│  │  │ • TradingView   │    │ • Token Lookup  │    │ • Dark Theme    │  │   │
│  │  │ • Indicators    │    │ • Pair Format   │    │ • Color Scheme  │  │   │
│  │  │ • Drawing Tools │    │ • Cache Layer   │    │ • UI Config     │  │   │
│  │  └─────────────────┘    └─────────────────┘    └─────────────────┘  │   │
│  │                                │                                     │   │
│  │                                ▼                                     │   │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │   │
│  │  │                    Datafeed API Client                          │ │   │
│  │  │                                                                 │ │   │
│  │  │ • UDF Implementation  • WebSocket Client  • Error Handling     │ │   │
│  │  └─────────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Backend Services                                │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                         TradingView API                               │   │
│  │                                                                      │   │
│  │  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐  │   │
│  │  │ UDF Endpoints   │    │ Symbol Search   │    │ Historical Data │  │   │
│  │  │                 │    │                 │    │                 │  │   │
│  │  │ • /config       │    │ • Token Lists   │    │ • OHLCV Bars    │  │   │
│  │  │ • /symbols      │    │ • Fuzzy Search  │    │ • Time Ranges   │  │   │
│  │  │ • /history      │    │ • Metadata      │    │ • Pagination    │  │   │
│  │  └─────────────────┘    └─────────────────┘    └─────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                      │                                       │
│                                      ▼                                       │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                      Price Oracle Service                             │   │
│  │                                                                      │   │
│  │  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐  │   │
│  │  │ DEX Aggregator  │    │ Price Validator │    │ Cache Manager   │  │   │
│  │  │                 │    │                 │    │                 │  │   │
│  │  │ • Uniswap V2/V3 │    │ • Multi-source  │    │ • Redis Cache   │  │   │
│  │  │ • SushiSwap     │    │ • Anomaly Det.  │    │ • TTL Strategy  │  │   │
│  │  │ • PancakeSwap   │    │ • Confidence    │    │ • Invalidation  │  │   │
│  │  └─────────────────┘    └─────────────────┘    └─────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                      │                                       │
│                                      ▼                                       │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    Real-time Data Service                             │   │
│  │                                                                      │   │
│  │  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐  │   │
│  │  │ WebSocket Hub   │    │ Subscription    │    │ Rate Limiter    │  │   │
│  │  │                 │    │ Manager         │    │                 │  │   │
│  │  │ • Client Mgmt   │    │ • Active Pairs  │    │ • Throttling    │  │   │
│  │  │ • Broadcasting  │    │ • Auto Cleanup  │    │ • Backpressure  │  │   │
│  │  │ • Reconnection  │    │ • Memory Mgmt   │    │ • Priority      │  │   │
│  │  └─────────────────┘    └─────────────────┘    └─────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           External Data Sources                              │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐       │
│  │ DEX Protocols    │    │ Token Lists      │    │ Price Oracles    │       │
│  │ • Uniswap        │    │ • Uniswap List   │    │ • Chainlink      │       │
│  │ • SushiSwap      │    │ • CoinGecko      │    │ • Band Protocol  │       │
│  │ • PancakeSwap    │    │ • 1inch List     │    │ • Pyth Network   │       │
│  └──────────────────┘    └──────────────────┘    └──────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. TradingView Chart Container

React组件，管理TradingView图表实例的生命周期。

```typescript
interface ITradingViewChart {
  // 初始化图表
  initialize(container: HTMLElement, config: ChartConfig): Promise<void>;
  
  // 切换交易对
  setSymbol(symbol: string): Promise<void>;
  
  // 切换时间周期
  setTimeframe(timeframe: Timeframe): void;
  
  // 应用主题
  applyTheme(theme: ChartTheme): void;
  
  // 清理资源
  destroy(): void;
}

interface ChartConfig {
  symbol: string;
  timeframe: Timeframe;
  theme: 'dark' | 'light';
  features: ChartFeatures;
  datafeed: IDatafeed;
}

interface ChartFeatures {
  indicators: boolean;
  drawingTools: boolean;
  orderBook: boolean;
  tradeHistory: boolean;
  alerts: boolean;
  publishing: boolean;
}

interface ChartTheme {
  backgroundColor: string;
  gridColor: string;
  textColor: string;
  candleUpColor: string;
  candleDownColor: string;
  volumeUpColor: string;
  volumeDownColor: string;
}
```

### 2. UDF Datafeed Implementation

实现TradingView Universal Data Feed规范的数据接口。

```typescript
interface IDatafeed {
  // 配置信息
  onReady(callback: (config: DatafeedConfiguration) => void): void;
  
  // 符号搜索
  searchSymbols(
    userInput: string,
    exchange: string,
    symbolType: string,
    onResult: (symbols: SearchSymbol[]) => void
  ): void;
  
  // 符号解析
  resolveSymbol(
    symbolName: string,
    onResolve: (symbolInfo: SymbolInfo) => void,
    onError: (reason: string) => void
  ): void;
  
  // 历史数据
  getBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    periodParams: PeriodParams,
    onResult: (bars: Bar[], meta: HistoryMetadata) => void,
    onError: (reason: string) => void
  ): void;
  
  // 实时订阅
  subscribeBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    onTick: (bar: Bar) => void,
    listenerGuid: string,
    onResetCacheNeededCallback: () => void
  ): void;
  
  // 取消订阅
  unsubscribeBars(listenerGuid: string): void;
}

interface DatafeedConfiguration {
  supported_resolutions: string[];
  supports_marks: boolean;
  supports_timescale_marks: boolean;
  supports_time: boolean;
  exchanges: Exchange[];
}

interface SymbolInfo {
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

interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PeriodParams {
  from: number;
  to: number;
  countBack: number;
  firstDataRequest: boolean;
}
```

### 3. Price Oracle Service

聚合多个DEX的价格数据，提供准确的市场价格。

```typescript
interface IPriceOracle {
  // 获取当前价格
  getCurrentPrice(tokenIn: Address, tokenOut: Address, chainId: number): Promise<PriceQuote>;
  
  // 获取历史K线
  getHistoricalBars(params: HistoricalParams): Promise<OHLCV[]>;
  
  // 订阅价格更新
  subscribePrice(pair: TradingPair, callback: PriceUpdateCallback): Subscription;
  
  // 验证价格准确性
  validatePrice(price: PriceQuote): Promise<ValidationResult>;
}

interface PriceQuote {
  price: bigint;
  decimals: number;
  timestamp: number;
  sources: PriceSource[];
  confidence: number; // 0-1, 置信度
}

interface PriceSource {
  name: string; // 'uniswap-v3', 'sushiswap', etc.
  price: bigint;
  liquidity: bigint;
  weight: number;
}

interface HistoricalParams {
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  timeframe: Timeframe;
  from: number;
  to: number;
  limit?: number;
}

interface ValidationResult {
  isValid: boolean;
  confidence: number;
  anomalies: string[];
  alternativePrice?: bigint;
}
```

### 4. Real-time Data Service

WebSocket服务，提供实时价格推送。

```typescript
interface IRealTimeService {
  // 建立连接
  connect(): Promise<void>;
  
  // 订阅交易对
  subscribe(symbol: string, callback: TickCallback): string;
  
  // 取消订阅
  unsubscribe(subscriptionId: string): void;
  
  // 断开连接
  disconnect(): void;
  
  // 连接状态
  getConnectionStatus(): ConnectionStatus;
}

interface TickData {
  symbol: string;
  price: number;
  volume: number;
  timestamp: number;
  change24h: number;
  high24h: number;
  low24h: number;
}

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface SubscriptionManager {
  activeSubscriptions: Map<string, SubscriptionInfo>;
  addSubscription(symbol: string, callback: TickCallback): string;
  removeSubscription(id: string): void;
  cleanup(): void;
}
```

### 5. Symbol Resolver

代币符号解析和管理服务。

```typescript
interface ISymbolResolver {
  // 解析代币信息
  resolveToken(address: Address, chainId: number): Promise<TokenInfo>;
  
  // 搜索代币
  searchTokens(query: string, chainId: number): Promise<TokenInfo[]>;
  
  // 格式化交易对
  formatTradingPair(tokenIn: TokenInfo, tokenOut: TokenInfo): string;
  
  // 缓存管理
  invalidateCache(address: Address, chainId: number): void;
}

interface TokenInfo {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
  tags?: string[];
  verified: boolean;
}

interface TokenList {
  name: string;
  version: Version;
  tokens: TokenInfo[];
  keywords: string[];
  logoURI: string;
  timestamp: string;
}
```

## Data Models

### Database Schema Extensions

```sql
-- 代币信息表
CREATE TABLE tokens (
  address VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  symbol VARCHAR(20) NOT NULL,
  name VARCHAR(100) NOT NULL,
  decimals INT NOT NULL,
  logo_uri TEXT,
  verified BOOLEAN DEFAULT false,
  tags TEXT[],
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (address, chain_id)
);

-- 价格数据表 (TimescaleDB)
CREATE TABLE price_ticks (
  token_in VARCHAR(42) NOT NULL,
  token_out VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  timestamp TIMESTAMP NOT NULL,
  price NUMERIC(78, 18) NOT NULL,
  volume_24h NUMERIC(78, 18),
  source VARCHAR(50) NOT NULL,
  confidence NUMERIC(3, 2),
  PRIMARY KEY (token_in, token_out, chain_id, timestamp, source)
);

-- 创建时间序列超表
SELECT create_hypertable('price_ticks', 'timestamp');

-- OHLCV聚合表
CREATE TABLE ohlcv_bars (
  token_in VARCHAR(42) NOT NULL,
  token_out VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  timeframe VARCHAR(5) NOT NULL,
  timestamp TIMESTAMP NOT NULL,
  open NUMERIC(78, 18) NOT NULL,
  high NUMERIC(78, 18) NOT NULL,
  low NUMERIC(78, 18) NOT NULL,
  close NUMERIC(78, 18) NOT NULL,
  volume NUMERIC(78, 18) NOT NULL,
  trades_count INT DEFAULT 0,
  PRIMARY KEY (token_in, token_out, chain_id, timeframe, timestamp)
);

SELECT create_hypertable('ohlcv_bars', 'timestamp');

-- 价格源配置表
CREATE TABLE price_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) UNIQUE NOT NULL,
  type VARCHAR(20) NOT NULL, -- 'dex', 'oracle', 'aggregator'
  endpoint TEXT,
  weight NUMERIC(3, 2) DEFAULT 1.0,
  enabled BOOLEAN DEFAULT true,
  config JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- WebSocket订阅表
CREATE TABLE ws_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id VARCHAR(64) NOT NULL,
  symbol VARCHAR(50) NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  last_ping TIMESTAMP DEFAULT NOW()
);

-- 图表配置表
CREATE TABLE chart_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  symbol VARCHAR(50) NOT NULL,
  timeframe VARCHAR(5) NOT NULL,
  indicators JSONB,
  drawings JSONB,
  theme VARCHAR(20) DEFAULT 'dark',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, symbol)
);
```

### TradingView UDF Response Formats

```typescript
// /config 响应
interface UDFConfig {
  supported_resolutions: string[];
  supports_group_request: boolean;
  supports_marks: boolean;
  supports_search: boolean;
  supports_timescale_marks: boolean;
  exchanges: Array<{
    value: string;
    name: string;
    desc: string;
  }>;
  symbols_types: Array<{
    name: string;
    value: string;
  }>;
}

// /symbols 响应
interface UDFSymbolInfo {
  symbol: string;
  full_name: string;
  description: string;
  exchange: string;
  type: string;
  session: string;
  timezone: string;
  ticker: string;
  minmov: number;
  pricescale: number;
  has_intraday: boolean;
  supported_resolutions: string[];
  intraday_multipliers: string[];
  has_weekly_and_monthly: boolean;
  has_daily: boolean;
  data_status: string;
  volume_precision: number;
}

// /history 响应
interface UDFHistoryResponse {
  s: 'ok' | 'error' | 'no_data';
  t?: number[]; // timestamps
  o?: number[]; // open prices
  h?: number[]; // high prices
  l?: number[]; // low prices
  c?: number[]; // close prices
  v?: number[]; // volumes
  nextTime?: number;
  errmsg?: string;
}

// /search 响应
interface UDFSearchResult {
  symbol: string;
  full_name: string;
  description: string;
  exchange: string;
  ticker: string;
  type: string;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Timeframe Support Completeness

*For any* Chart_Container instance, all standard timeframes (1m, 5m, 15m, 1h, 4h, 1d, 1w) SHALL be available and functional.

**Validates: Requirements 1.2**

### Property 2: OHLCV Data Integrity

*For any* OHLCV data displayed in the chart, the following invariants SHALL hold:
- high >= max(open, close)
- low <= min(open, close)  
- high >= low
- volume >= 0

**Validates: Requirements 1.3**

### Property 3: Price Aggregation Optimality

*For any* set of price quotes from multiple DEX sources, the Price_Oracle SHALL return the price that provides the best rate for the user (highest for sells, lowest for buys).

**Validates: Requirements 2.2**

### Property 4: Real Price Data Authenticity

*For any* price data returned by Price_Oracle, it SHALL originate from legitimate on-chain sources or verified price oracles, never from mock or simulated data.

**Validates: Requirements 2.3**

### Property 5: Price Update Latency

*For any* active trading pair, price updates SHALL be delivered to the chart within sub-second latency (< 1000ms from source to display).

**Validates: Requirements 2.4**

### Property 6: Historical Data Completeness

*For any* requested historical timeframe and symbol, the Datafeed_API SHALL return properly structured OHLCV bars without gaps in the requested time range.

**Validates: Requirements 2.5**

### Property 7: Price Anomaly Detection

*For any* price update that deviates more than 50% from the previous price within a 1-minute window, the Price_Oracle SHALL flag it as an anomaly and validate against multiple sources.

**Validates: Requirements 2.6**

### Property 8: UDF Specification Compliance

*For any* TradingView UDF endpoint (/config, /symbols, /history, /search), the response format SHALL exactly match the TradingView UDF specification schema.

**Validates: Requirements 3.1**

### Property 9: Symbol Search Relevance

*For any* search query, the returned symbols SHALL be ranked by relevance (exact matches first, then partial matches, then fuzzy matches).

**Validates: Requirements 3.2**

### Property 10: Symbol Information Accuracy

*For any* resolved symbol, the returned SymbolInfo SHALL contain accurate metadata (decimals, name, type) that matches the on-chain token contract.

**Validates: Requirements 3.3**

### Property 11: Historical Data Serving

*For any* valid historical data request, the Datafeed_API SHALL return bars in chronological order with consistent timeframe intervals.

**Validates: Requirements 3.4**

### Property 12: WebSocket Subscription Management

*For any* WebSocket subscription, the Real_Time_Feed SHALL properly establish, maintain, and cleanup the subscription lifecycle.

**Validates: Requirements 3.5, 4.5, 4.6**

### Property 13: Symbol Resolution Consistency

*For any* token address, the Symbol_Resolver SHALL consistently resolve to the same symbol across multiple calls (unless metadata is updated).

**Validates: Requirements 3.6**

### Property 14: Error Response Validity

*For any* invalid symbol or timeframe request, the Datafeed_API SHALL return a properly formatted error response with descriptive error messages.

**Validates: Requirements 3.7**

### Property 15: Real-time Data Flow

*For any* subscribed trading pair, price ticks SHALL flow from Price_Oracle → Real_Time_Feed → TradingView chart without data loss.

**Validates: Requirements 4.2**

### Property 16: Connection Resilience

*For any* WebSocket connection failure, the Real_Time_Feed SHALL attempt reconnection with exponential backoff (1s, 2s, 4s, 8s, max 30s).

**Validates: Requirements 4.3, 8.3**

### Property 17: Update Rate Limiting

*For any* trading pair, price updates SHALL be throttled to maximum 1 update per second to prevent UI flooding.

**Validates: Requirements 4.4**

### Property 18: Token Metadata Persistence

*For any* token metadata stored by Symbol_Resolver, it SHALL be retrievable from cache or database across application restarts.

**Validates: Requirements 5.1**

### Property 19: On-chain Fallback Behavior

*For any* token not found in cache, the Symbol_Resolver SHALL attempt to fetch metadata from on-chain sources before failing.

**Validates: Requirements 5.2**

### Property 20: Trading Pair Format Consistency

*For any* two tokens, the Symbol_Resolver SHALL format the trading pair as "TOKEN1/TOKEN2" where TOKEN1 is the base token and TOKEN2 is the quote token.

**Validates: Requirements 5.4**

### Property 21: Unknown Token Graceful Handling

*For any* unresolvable token, the Symbol_Resolver SHALL display a shortened address (first 6 + last 4 characters) without throwing errors.

**Validates: Requirements 5.5**

### Property 22: Cache Efficiency

*For any* token metadata request, if the data exists in cache and is not expired, the Symbol_Resolver SHALL return cached data without making external API calls.

**Validates: Requirements 5.6**

### Property 23: Chart Responsive Dimensions

*For any* container size change, the Chart_Container SHALL adapt its dimensions to fit the new container size while maintaining aspect ratio and readability.

**Validates: Requirements 6.4, 9.1**

### Property 24: Asynchronous Loading

*For any* TradingView library loading, the Chart_Container SHALL load the library asynchronously without blocking the main UI thread.

**Validates: Requirements 7.1**

### Property 25: Historical Data Caching

*For any* historical data request, if the same data was requested within the cache TTL period, the Datafeed_API SHALL return cached data instead of fetching new data.

**Validates: Requirements 7.2**

### Property 26: Large Request Pagination

*For any* historical data request exceeding 1000 bars, the Datafeed_API SHALL implement pagination to handle the request in smaller chunks.

**Validates: Requirements 7.3**

### Property 27: Resource Cleanup

*For any* Chart_Container component unmount, all associated resources (WebSocket connections, event listeners, timers) SHALL be properly cleaned up.

**Validates: Requirements 7.5**

### Property 28: Popular Pair Preloading

*For any* trading pair in the top 50 by volume, the System SHALL preload recent chart data to enable faster initial chart rendering.

**Validates: Requirements 7.6**

### Property 29: Fallback Error Handling

*For any* critical component failure (TradingView library, price data), the System SHALL display appropriate fallback UI without crashing the entire interface.

**Validates: Requirements 8.1, 8.2**

### Property 30: Error Logging Without UI Impact

*For any* chart-related error, the System SHALL log the error for debugging purposes without affecting the user interface functionality.

**Validates: Requirements 8.5**

### Property 31: Cross-Screen Functionality

*For any* screen size (mobile, tablet, desktop), the Chart_Container SHALL maintain core chart functionality including price display, timeframe switching, and basic interactions.

**Validates: Requirements 9.4**

### Property 32: Orientation Change Handling

*For any* device orientation change, the Chart_Container SHALL gracefully adjust its layout and maintain chart state without data loss.

**Validates: Requirements 9.5**

### Property 33: Multi-source Price Validation

*For any* price quote, the Price_Oracle SHALL validate it against at least 2 independent sources before considering it reliable.

**Validates: Requirements 10.1**

### Property 34: Price Error Detection

*For any* price that deviates more than 50% from the median of multiple sources, the Price_Oracle SHALL detect and filter it as an obvious error.

**Validates: Requirements 10.2**

### Property 35: Price Source Attribution

*For any* displayed price, the System SHALL provide attribution showing which DEX or oracle provided the price data.

**Validates: Requirements 10.3**

### Property 36: Stale Data Detection

*For any* price data older than 5 minutes, the System SHALL alert users that the data may be stale and attempt to refresh it.

**Validates: Requirements 10.6**

## Error Handling

| Error | Condition | Response |
|-------|-----------|----------|
| `TradingViewLoadFailed` | TradingView library fails to load | Display fallback chart or error message |
| `PriceDataUnavailable` | No price data for requested symbol | Show loading state, then error with retry option |
| `WebSocketConnectionFailed` | Real-time connection drops | Attempt reconnection with exponential backoff |
| `SymbolResolutionFailed` | Cannot resolve token symbol | Display shortened address as fallback |
| `InvalidTimeframe` | Unsupported timeframe requested | Return error response with supported timeframes |
| `HistoricalDataGap` | Missing historical data | Attempt backfill, show partial data with warning |
| `PriceAnomalyDetected` | Suspicious price movement | Flag for validation, show confidence indicator |
| `RateLimitExceeded` | Too many API requests | Implement backoff, show rate limit warning |
| `TokenNotFound` | Token address not in any list | Fetch from on-chain, show unverified warning |
| `CacheCorruption` | Cached data is invalid | Clear cache, refetch from source |

## Testing Strategy

### Unit Tests

Unit tests verify specific examples and edge cases:

- TradingView widget initialization and configuration
- UDF endpoint response format validation
- Price aggregation algorithm correctness
- Symbol resolution for known tokens
- WebSocket connection establishment
- Error handling for various failure scenarios

### Property-Based Tests

Property-based tests verify universal properties across many generated inputs using `fast-check`:

- **Minimum 100 iterations per property test**
- Each test references its design document property
- Tag format: **Feature: tradingview-integration, Property {number}: {property_text}**

Key property tests to implement:
1. OHLCV data integrity across random price sequences
2. Price aggregation optimality for various DEX quote combinations
3. UDF specification compliance for generated symbol data
4. Symbol resolution consistency for random token addresses
5. WebSocket subscription lifecycle management
6. Chart responsive behavior across different container sizes
7. Price anomaly detection for generated price sequences
8. Cache efficiency for repeated data requests

### Integration Tests

- End-to-end TradingView chart rendering with real data
- WebSocket real-time data flow from backend to chart
- Price Oracle integration with multiple DEX protocols
- Symbol Resolver integration with token lists
- Error recovery scenarios (network failures, invalid data)

### Performance Tests

- Chart loading time with large historical datasets
- Real-time update latency measurements
- Memory usage during extended chart sessions
- WebSocket connection stability under load

### Test Configuration

```typescript
// vitest.config.ts for TradingView integration
export default {
  test: {
    globals: true,
    environment: 'jsdom', // For DOM-based chart testing
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['**/node_modules/**', '**/tradingview/**'],
    },
  },
};

// Property test example
import fc from 'fast-check';

describe('TradingView Integration Property Tests', () => {
  it('Property 2: OHLCV Data Integrity', () => {
    fc.assert(
      fc.property(
        fc.record({
          open: fc.float({ min: 0.01, max: 100000 }),
          close: fc.float({ min: 0.01, max: 100000 }),
          high: fc.float({ min: 0.01, max: 100000 }),
          low: fc.float({ min: 0.01, max: 100000 }),
          volume: fc.float({ min: 0 }),
        }),
        (rawOHLCV) => {
          // Feature: tradingview-integration, Property 2: OHLCV Data Integrity
          const normalized = normalizeOHLCV(rawOHLCV);
          
          expect(normalized.high).toBeGreaterThanOrEqual(Math.max(normalized.open, normalized.close));
          expect(normalized.low).toBeLessThanOrEqual(Math.min(normalized.open, normalized.close));
          expect(normalized.high).toBeGreaterThanOrEqual(normalized.low);
          expect(normalized.volume).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 20: Trading Pair Format Consistency', () => {
    fc.assert(
      fc.property(
        fc.record({
          token1: fc.record({
            symbol: fc.string({ minLength: 1, maxLength: 10 }),
            address: fc.hexaString({ minLength: 40, maxLength: 40 }),
          }),
          token2: fc.record({
            symbol: fc.string({ minLength: 1, maxLength: 10 }),
            address: fc.hexaString({ minLength: 40, maxLength: 40 }),
          }),
        }),
        ({ token1, token2 }) => {
          // Feature: tradingview-integration, Property 20: Trading Pair Format Consistency
          const pair = formatTradingPair(token1, token2);
          
          expect(pair).toMatch(/^[A-Z0-9]+\/[A-Z0-9]+$/);
          expect(pair).toBe(`${token1.symbol}/${token2.symbol}`);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

<function_calls>
<invoke name="prework">
<parameter name="featureName">tradingview-integration