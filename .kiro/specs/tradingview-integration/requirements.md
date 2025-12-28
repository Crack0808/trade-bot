# Requirements Document

## Introduction

集成TradingView专业图表组件到DEX交易界面，替换当前简陋的K线图实现。同时修复价格数据源，使用真实的DEX价格数据而非模拟数据，提供专业级的交易体验。

## Glossary

- **TradingView_Widget**: TradingView提供的嵌入式图表组件
- **Datafeed_API**: TradingView图表所需的数据接口规范
- **Price_Oracle**: 价格预言机，提供准确的DEX价格数据
- **DEX_Aggregator**: DEX聚合器，从多个DEX获取最优价格
- **Real_Time_Feed**: 实时价格推送服务
- **Chart_Container**: 图表容器组件，管理TradingView实例
- **Symbol_Resolver**: 代币符号解析器，将代币地址转换为标准符号

## Requirements

### Requirement 1: TradingView图表集成

**User Story:** As a user, I want to see professional TradingView charts, so that I can analyze price movements with advanced technical analysis tools.

#### Acceptance Criteria

1. THE Chart_Container SHALL embed TradingView Charting Library widget
2. THE Chart_Container SHALL support all standard timeframes: 1m, 5m, 15m, 1h, 4h, 1d, 1w
3. THE Chart_Container SHALL display candlestick charts with proper OHLCV data
4. THE Chart_Container SHALL support TradingView's built-in technical indicators (MA, EMA, RSI, MACD, etc.)
5. THE Chart_Container SHALL allow users to draw trend lines, support/resistance levels
6. THE Chart_Container SHALL provide volume histogram below the price chart
7. THE Chart_Container SHALL support dark theme to match the DEX interface

### Requirement 2: 真实价格数据源

**User Story:** As a user, I want to see accurate real-time prices from DEX, so that I can make informed trading decisions based on actual market data.

#### Acceptance Criteria

1. THE Price_Oracle SHALL fetch real-time prices from major DEX protocols (Uniswap V2/V3, SushiSwap, PancakeSwap)
2. THE Price_Oracle SHALL aggregate prices from multiple DEX to find best rates
3. THE Price_Oracle SHALL use on-chain data or reliable price feeds (not mock data)
4. THE Price_Oracle SHALL handle price updates with sub-second latency for active trading pairs
5. THE Price_Oracle SHALL provide historical OHLCV data for chart rendering
6. THE Price_Oracle SHALL detect and handle price anomalies (flash loans, sandwich attacks)

### Requirement 3: Datafeed API实现

**User Story:** As a developer, I want a compliant TradingView datafeed, so that the chart can load and display market data correctly.

#### Acceptance Criteria

1. THE Datafeed_API SHALL implement TradingView UDF (Universal Data Feed) specification
2. THE Datafeed_API SHALL provide symbol search functionality for token pairs
3. THE Datafeed_API SHALL return proper symbol information (name, type, session, timezone)
4. THE Datafeed_API SHALL serve historical bars (OHLCV) data for requested timeframes
5. THE Datafeed_API SHALL support real-time data subscription via WebSocket
6. THE Datafeed_API SHALL handle symbol resolution for token addresses to readable names
7. THE Datafeed_API SHALL return proper error responses for invalid symbols or timeframes

### Requirement 4: 实时数据推送

**User Story:** As a user, I want to see live price updates on the chart, so that I can monitor market movements in real-time.

#### Acceptance Criteria

1. THE Real_Time_Feed SHALL establish WebSocket connection for live price updates
2. THE Real_Time_Feed SHALL push new price ticks to TradingView chart
3. THE Real_Time_Feed SHALL handle connection drops and automatic reconnection
4. THE Real_Time_Feed SHALL throttle updates to prevent UI flooding (max 1 update per second)
5. THE Real_Time_Feed SHALL only subscribe to data for currently viewed trading pairs
6. THE Real_Time_Feed SHALL unsubscribe from data when user switches pairs or closes chart

### Requirement 5: 代币符号管理

**User Story:** As a user, I want to see readable token names instead of addresses, so that I can easily identify trading pairs.

#### Acceptance Criteria

1. THE Symbol_Resolver SHALL maintain a database of token metadata (symbol, name, decimals)
2. THE Symbol_Resolver SHALL fetch token information from on-chain sources when not cached
3. THE Symbol_Resolver SHALL support popular token lists (Uniswap, CoinGecko, 1inch)
4. THE Symbol_Resolver SHALL format trading pair symbols as "TOKEN1/TOKEN2" (e.g., "WETH/USDC")
5. THE Symbol_Resolver SHALL handle unknown tokens gracefully with shortened addresses
6. THE Symbol_Resolver SHALL cache token metadata to reduce API calls

### Requirement 6: 图表配置与主题

**User Story:** As a user, I want the chart to match the DEX interface design, so that I have a consistent visual experience.

#### Acceptance Criteria

1. THE Chart_Container SHALL apply dark theme colors matching the DEX interface
2. THE Chart_Container SHALL hide TradingView branding and unnecessary UI elements
3. THE Chart_Container SHALL configure appropriate chart settings (grid, crosshair, toolbar)
4. THE Chart_Container SHALL set proper chart dimensions to fit the layout
5. THE Chart_Container SHALL disable features not relevant to DEX trading (alerts, publishing)
6. THE Chart_Container SHALL enable features useful for trading (order book, trade history)

### Requirement 7: 性能优化

**User Story:** As a user, I want fast chart loading and smooth interactions, so that I can analyze markets efficiently.

#### Acceptance Criteria

1. THE Chart_Container SHALL load TradingView library asynchronously to avoid blocking UI
2. THE Datafeed_API SHALL implement proper caching for historical data
3. THE Datafeed_API SHALL use pagination for large historical data requests
4. THE Real_Time_Feed SHALL implement efficient data structures for price updates
5. THE Chart_Container SHALL cleanup resources when component unmounts
6. THE System SHALL preload chart data for popular trading pairs

### Requirement 8: 错误处理与回退

**User Story:** As a user, I want graceful error handling when chart data is unavailable, so that I can still use the trading interface.

#### Acceptance Criteria

1. WHEN TradingView library fails to load, THE System SHALL display a fallback chart or error message
2. WHEN price data is unavailable, THE Chart_Container SHALL show appropriate loading or error state
3. WHEN WebSocket connection fails, THE Real_Time_Feed SHALL attempt reconnection with exponential backoff
4. WHEN symbol resolution fails, THE Symbol_Resolver SHALL display token addresses as fallback
5. THE System SHALL log chart-related errors for debugging without breaking the UI
6. THE System SHALL provide manual refresh option when data loading fails

### Requirement 9: 移动端适配

**User Story:** As a mobile user, I want responsive charts that work well on small screens, so that I can trade on mobile devices.

#### Acceptance Criteria

1. THE Chart_Container SHALL adapt chart size to container dimensions
2. THE Chart_Container SHALL enable touch gestures for pan and zoom on mobile
3. THE Chart_Container SHALL show simplified toolbar on small screens
4. THE Chart_Container SHALL maintain chart functionality across different screen sizes
5. THE Chart_Container SHALL handle orientation changes gracefully

### Requirement 10: 数据准确性验证

**User Story:** As a user, I want confidence that chart prices match actual DEX prices, so that I can trust the data for trading decisions.

#### Acceptance Criteria

1. THE Price_Oracle SHALL validate price data against multiple sources
2. THE Price_Oracle SHALL detect and filter out obvious price errors (>50% deviation)
3. THE Price_Oracle SHALL provide price source attribution (which DEX/oracle)
4. THE System SHALL display price update timestamps
5. THE System SHALL show price comparison with other major sources when available
6. THE System SHALL alert users when price data is stale (>5 minutes old)