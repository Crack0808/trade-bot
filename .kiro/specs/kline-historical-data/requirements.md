# Requirements Document

## Introduction

当前K线图表显示的是模拟生成的数据，无法反映真实的历史价格走势（如pump/dump等真实市场行为）。本规格旨在集成真实的历史OHLCV数据源，使K线图表能够准确显示DEX代币的历史价格走势。

### 问题背景

1. **当前状态**: 后端使用DexScreener API获取当前价格和24小时变化，但DexScreener公开API不提供历史OHLCV数据
2. **用户反馈**: 用户对比发现，应用显示的K线与DEXScreener实际K线差异巨大（如应用显示平滑上涨，而真实数据显示pump/dump模式）
3. **根本原因**: `generateRealisticKlines()` 函数只能基于当前价格和24h变化生成模拟数据，无法获取真实历史价格

### 解决方案选项

| 方案 | 优点 | 缺点 | 复杂度 |
|------|------|------|--------|
| A. Birdeye API | 提供完整历史OHLCV，支持多链 | 需要API Key，可能有费用 | 中 |
| B. GeckoTerminal API | 免费，支持多链DEX | 速率限制，数据可能延迟 | 中 |
| C. DEXScreener嵌入 | 最准确，无需维护数据 | 失去自定义控制，UI一致性差 | 低 |
| D. 链上数据聚合 | 最准确，无第三方依赖 | 极高复杂度，需要索引器 | 高 |
| E. Defined.fi API | 专业级数据，多链支持 | 付费API | 中 |

## Glossary

- **OHLCV**: Open, High, Low, Close, Volume - K线数据的标准格式
- **Birdeye_API**: Birdeye提供的DEX数据API，支持Solana和EVM链
- **GeckoTerminal_API**: CoinGecko旗下的DEX数据API
- **Historical_Data_Provider**: 历史数据提供者接口，抽象不同数据源
- **Kline_Aggregator**: K线数据聚合器，负责获取和缓存历史数据
- **Data_Source_Fallback**: 数据源回退机制，当主数据源失败时切换备用源

## Requirements

### Requirement 1: 历史数据提供者接口

**User Story:** 作为开发者，我希望有一个统一的历史数据接口，以便可以灵活切换不同的数据源而不影响上层代码。

#### Acceptance Criteria

1. THE Historical_Data_Provider SHALL define a standard interface for fetching OHLCV data
2. THE Historical_Data_Provider SHALL support multiple timeframes: 1m, 5m, 15m, 1h, 4h, 1d
3. THE Historical_Data_Provider SHALL accept token address, chain ID, timeframe, and time range as parameters
4. THE Historical_Data_Provider SHALL return standardized OHLCV array with timestamp, open, high, low, close, volume
5. THE Historical_Data_Provider SHALL implement error handling with meaningful error codes
6. THE Historical_Data_Provider SHALL support pagination for large data requests (>1000 candles)

### Requirement 2: GeckoTerminal数据源集成

**User Story:** 作为用户，我希望看到真实的历史K线数据，以便能够准确分析代币的历史价格走势。

#### Acceptance Criteria

1. THE GeckoTerminal_Provider SHALL fetch real OHLCV data from GeckoTerminal API
2. THE GeckoTerminal_Provider SHALL support all EVM chains: Ethereum, BSC, Polygon, Arbitrum, Base, Optimism
3. THE GeckoTerminal_Provider SHALL handle API rate limits (30 requests/minute for free tier)
4. THE GeckoTerminal_Provider SHALL cache responses to minimize API calls
5. THE GeckoTerminal_Provider SHALL map chain IDs to GeckoTerminal network identifiers
6. THE GeckoTerminal_Provider SHALL handle pool address resolution (token address → pool address)
7. THE GeckoTerminal_Provider SHALL return empty array gracefully when no data available

### Requirement 3: 数据源回退机制

**User Story:** 作为用户，我希望即使主数据源不可用，也能看到K线数据，以便交易体验不会中断。

#### Acceptance Criteria

1. THE Data_Source_Fallback SHALL try primary data source first (GeckoTerminal)
2. WHEN primary source fails, THE Data_Source_Fallback SHALL try secondary source (DexScreener current price + mock)
3. THE Data_Source_Fallback SHALL log data source used for debugging
4. THE Data_Source_Fallback SHALL indicate to UI when using fallback data
5. THE Data_Source_Fallback SHALL retry primary source periodically after fallback
6. THE Data_Source_Fallback SHALL not block UI while fetching data

### Requirement 4: 缓存优化

**User Story:** 作为用户，我希望K线数据加载快速，以便能够流畅地切换时间周期和交易对。

#### Acceptance Criteria

1. THE Kline_Aggregator SHALL cache historical data in memory with TTL based on timeframe
2. THE Kline_Aggregator SHALL implement cache invalidation when switching trading pairs
3. THE Kline_Aggregator SHALL preload common timeframes (1h, 4h, 1d) for active trading pair
4. THE Kline_Aggregator SHALL use localStorage for persistent cache across sessions
5. THE Kline_Aggregator SHALL limit cache size to prevent memory issues (max 50MB)
6. THE Kline_Aggregator SHALL implement LRU eviction for cache management

### Requirement 5: 数据准确性验证

**User Story:** 作为用户，我希望K线数据准确反映真实市场，以便我的技术分析有意义。

#### Acceptance Criteria

1. THE System SHALL validate OHLCV data integrity (high >= max(open, close), low <= min(open, close))
2. THE System SHALL detect and handle data gaps (missing candles)
3. THE System SHALL display data source attribution (e.g., "数据来源: GeckoTerminal")
4. THE System SHALL show warning when using simulated data
5. THE System SHALL compare current price with latest candle close for consistency
6. THE System SHALL handle timezone correctly (UTC timestamps)

### Requirement 6: 池地址解析

**User Story:** 作为系统，我需要将代币地址转换为交易池地址，以便从DEX数据源获取正确的K线数据。

#### Acceptance Criteria

1. THE Pool_Resolver SHALL find the most liquid pool for a given token pair
2. THE Pool_Resolver SHALL cache pool addresses to avoid repeated lookups
3. THE Pool_Resolver SHALL support multiple DEX protocols per chain (Uniswap, SushiSwap, etc.)
4. THE Pool_Resolver SHALL prefer pools with higher liquidity
5. THE Pool_Resolver SHALL handle tokens with multiple pools (select best one)
6. THE Pool_Resolver SHALL return pool metadata (DEX name, fee tier, liquidity)

### Requirement 7: UI数据状态指示

**User Story:** 作为用户，我希望知道K线数据的来源和状态，以便了解数据的可靠性。

#### Acceptance Criteria

1. THE Chart_Container SHALL display loading indicator while fetching historical data
2. THE Chart_Container SHALL show data source badge (e.g., "GeckoTerminal" or "模拟数据")
3. THE Chart_Container SHALL indicate when data is stale (>5 minutes old)
4. THE Chart_Container SHALL show error message when data fetch fails
5. THE Chart_Container SHALL provide manual refresh button
6. THE Chart_Container SHALL display last update timestamp

## Technical Notes

### GeckoTerminal API Endpoints

```
# 获取池的OHLCV数据
GET https://api.geckoterminal.com/api/v2/networks/{network}/pools/{pool_address}/ohlcv/{timeframe}

# 搜索代币获取池地址
GET https://api.geckoterminal.com/api/v2/search/pools?query={token_address}&network={network}

# 支持的网络
- eth (Ethereum)
- bsc (BSC)
- polygon_pos (Polygon)
- arbitrum (Arbitrum)
- base (Base)
- optimism (Optimism)

# 支持的时间周期
- minute (1m)
- 5minute (5m)
- 15minute (15m)
- hour (1h)
- 4hour (4h)
- day (1d)
```

### 数据流架构

```
用户选择代币 → Pool_Resolver查找池地址 → Kline_Aggregator检查缓存
                                              ↓
                                         缓存命中? → 返回缓存数据
                                              ↓ 否
                                    GeckoTerminal_Provider获取数据
                                              ↓
                                         成功? → 缓存并返回
                                              ↓ 否
                                    Data_Source_Fallback → 模拟数据
```

## Out of Scope

1. Solana和其他非EVM链支持（项目明确不支持）
2. 付费API集成（如Birdeye Pro, Defined.fi）
3. 链上数据索引（复杂度过高）
4. 实时WebSocket K线更新（当前使用轮询即可）
5. 自定义指标计算（使用lightweight-charts内置功能）
