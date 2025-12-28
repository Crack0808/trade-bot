# Requirements Document

## Introduction

DEX 量化交易机器人系统，面向普通用户与半专业用户的去中心化现货量化平台。用户通过钱包授权后，可使用策略工作室自建策略，系统自动在 DEX（如 Uniswap、PancakeSwap）上执行交易。与现有钱包授权系统集成，实现从登录→授权→策略→执行的完整闭环。

## Glossary

- **Strategy_Engine**: 策略引擎，负责解析策略配置、计算指标、生成交易信号
- **DSL_Interpreter**: 领域特定语言解释器，解析条件表达式（如 `cross_up(ema_fast, ema_slow) AND rsi < 70`）
- **Indicator_Calculator**: 指标计算器，计算 MA/EMA/RSI/MACD/BOLL 等技术指标
- **Risk_Engine**: 风控引擎，执行策略级、账户级、平台级风控规则
- **Execution_Engine**: 执行引擎，负责生成交易参数并调用智能合约执行
- **Market_Data_Service**: 行情数据服务，获取 DEX 价格、K线、流动性数据
- **Backtest_Engine**: 回测引擎，使用历史数据模拟策略执行
- **Paper_Trading_Engine**: 模拟盘引擎，使用实时数据但不实际下单
- **Strategy_Config**: 策略配置，JSON 格式的策略定义（指标、条件、动作、风控）
- **Authorization_Session**: 授权会话，来自钱包授权系统的用户授权凭证

## Requirements

### Requirement 1: 钱包授权集成

**User Story:** As a user, I want to use my existing wallet authorization to access the trading bot, so that I can securely manage my trading permissions.

#### Acceptance Criteria

1. WHEN a user accesses the trading bot, THE System SHALL verify the user has a valid Authorization_Session from the wallet authorization system
2. WHEN the Authorization_Session is invalid or expired, THE System SHALL redirect the user to the wallet connection flow
3. WHEN a user has authorized tokens with daily limits, THE Strategy_Engine SHALL respect those limits when generating trade signals
4. THE System SHALL display the user's current authorization status including authorized tokens and remaining daily limits

### Requirement 2: 行情数据服务

**User Story:** As a user, I want to see real-time DEX market data, so that I can make informed trading decisions and my strategies can react to market changes.

#### Acceptance Criteria

1. THE Market_Data_Service SHALL fetch price data from supported DEX protocols (Uniswap V2/V3, PancakeSwap)
2. THE Market_Data_Service SHALL aggregate OHLCV K-line data for timeframes: 1m, 5m, 15m, 1h, 4h, 1d
3. WHEN fetching price data, THE Market_Data_Service SHALL use on-chain data or reliable price oracles (Chainlink)
4. THE Market_Data_Service SHALL cache price data in Redis with appropriate TTL to reduce RPC calls
5. WHEN data gaps occur, THE Market_Data_Service SHALL automatically backfill missing K-line data
6. THE Market_Data_Service SHALL provide liquidity depth information for slippage estimation

### Requirement 3: 指标计算库

**User Story:** As a user, I want to use common technical indicators in my strategies, so that I can build effective trading rules.

#### Acceptance Criteria

1. THE Indicator_Calculator SHALL support the following indicators: MA, EMA, RSI, MACD, BOLL, ATR
2. THE Indicator_Calculator SHALL support volume-based indicators: Volume MA, OBV
3. THE Indicator_Calculator SHALL support price breakout detection: highest(n), lowest(n)
4. FOR ALL indicator calculations, THE Indicator_Calculator SHALL produce consistent results between backtest and live trading
5. WHEN insufficient data exists for indicator calculation, THE Indicator_Calculator SHALL return null and skip signal generation

### Requirement 4: 策略配置与 DSL

**User Story:** As a user, I want to define trading strategies using simple rules, so that I can automate my trading without writing code.

#### Acceptance Criteria

1. THE DSL_Interpreter SHALL support comparison operators: >, >=, <, <=, ==, !=
2. THE DSL_Interpreter SHALL support logical operators: AND, OR, NOT
3. THE DSL_Interpreter SHALL support crossover functions: cross_up(a, b), cross_down(a, b)
4. THE DSL_Interpreter SHALL support built-in variables: close, open, high, low, volume
5. THE DSL_Interpreter SHALL support indicator references by name (e.g., rsi, ema_fast)
6. WHEN parsing a Strategy_Config, THE DSL_Interpreter SHALL validate it against the JSON Schema
7. IF a Strategy_Config fails validation, THEN THE System SHALL return specific error messages indicating the issue
8. THE Strategy_Config_Printer SHALL format Strategy_Config objects back into valid JSON
9. FOR ALL valid Strategy_Config objects, parsing then printing then parsing SHALL produce an equivalent object (round-trip property)

### Requirement 5: 策略类型支持

**User Story:** As a user, I want to choose from different strategy types, so that I can use the approach that best fits my trading style.

#### Acceptance Criteria

1. THE Strategy_Engine SHALL support Rule-based strategies: indicator + condition + action
2. THE Strategy_Engine SHALL support Grid strategies: price range, grid count, rebalance rules
3. THE Strategy_Engine SHALL support DCA strategies: periodic investment with optional trigger conditions
4. WHEN a strategy is created, THE System SHALL assign it a lifecycle status: draft → backtest → paper → live → paused → stopped
5. THE System SHALL maintain strategy version history with parameter change records

### Requirement 6: 回测引擎

**User Story:** As a user, I want to backtest my strategies on historical data, so that I can evaluate performance before risking real funds.

#### Acceptance Criteria

1. THE Backtest_Engine SHALL use historical OHLCV data for simulation
2. THE Backtest_Engine SHALL simulate order execution using configurable fill rules (open price, close price, next candle)
3. THE Backtest_Engine SHALL account for trading fees and configurable slippage (in basis points)
4. THE Backtest_Engine SHALL generate performance reports including: equity curve, max drawdown, win rate, profit factor, trade count
5. THE Backtest_Engine SHALL provide detailed trade logs with entry/exit prices, reasons, and indicator values
6. THE Backtest_Engine SHALL use the same Indicator_Calculator and DSL_Interpreter as live trading for consistency

### Requirement 7: 模拟盘

**User Story:** As a user, I want to run my strategy in paper trading mode, so that I can validate it with real-time data without risking funds.

#### Acceptance Criteria

1. THE Paper_Trading_Engine SHALL maintain simulated balance and positions separate from real assets
2. THE Paper_Trading_Engine SHALL use the same execution pipeline as live trading except for actual on-chain execution
3. THE Paper_Trading_Engine SHALL track simulated P&L and generate the same reports as live trading
4. WHEN a strategy runs in paper mode, THE System SHALL require minimum N hours/days before allowing live mode (configurable)

### Requirement 8: 风控引擎

**User Story:** As a user, I want automatic risk controls to protect my funds, so that I can limit losses even when I'm not monitoring.

#### Acceptance Criteria

1. THE Risk_Engine SHALL enforce strategy-level rules: max position size %, single trade max %, stop-loss %, take-profit %
2. THE Risk_Engine SHALL enforce account-level rules: daily loss limit %, max drawdown threshold, max order frequency
3. THE Risk_Engine SHALL enforce platform-level rules: blacklisted tokens (low liquidity), DEX maintenance detection
4. WHEN a risk rule is violated, THE Risk_Engine SHALL take configured action: reject order, reduce-only mode, pause strategy, or kill switch
5. THE Risk_Engine SHALL implement cooldown period after stop-loss trigger (configurable minutes)
6. THE Risk_Engine SHALL respect the daily limits set in the user's token authorization

### Requirement 9: 执行引擎

**User Story:** As a user, I want my strategies to automatically execute trades on DEX, so that I don't have to manually place orders.

#### Acceptance Criteria

1. THE Execution_Engine SHALL support market orders (swap at current price with slippage tolerance)
2. THE Execution_Engine SHALL support limit orders via on-chain limit order protocols or off-chain monitoring
3. THE Execution_Engine SHALL generate unique transaction identifiers for idempotency
4. WHEN an order fails, THE Execution_Engine SHALL retry with configurable strategy (retry count, fallback to market order, or pause)
5. THE Execution_Engine SHALL call the TradingBotContract from the wallet authorization system to execute swaps
6. THE Execution_Engine SHALL verify sufficient token allowance before attempting execution
7. THE Execution_Engine SHALL update order status: PENDING → SUBMITTED → CONFIRMED → FILLED / FAILED

### Requirement 10: 快捷下单

**User Story:** As a user, I want to quickly place manual orders with one click, so that I can react fast to market opportunities.

#### Acceptance Criteria

1. THE System SHALL support one-click buy/sell by balance percentage (25%, 50%, 75%, 100%) or fixed amount
2. THE System SHALL support attaching risk controls to quick orders: stop-loss %, take-profit %, max slippage %
3. WHEN placing a quick order, THE System SHALL display confirmation with estimated execution price, fees, and risk warnings
4. THE System SHALL allow users to save quick order presets for frequently used configurations

### Requirement 11: 通知与审计

**User Story:** As a user, I want to receive notifications about my trading activity, so that I can stay informed about important events.

#### Acceptance Criteria

1. THE System SHALL support notification channels: Telegram, Email (at least one)
2. THE System SHALL send notifications for: position open/close, stop-loss triggered, risk control activated, execution failure
3. THE System SHALL maintain audit logs for: strategy signals, order requests/responses, transaction receipts, parameter changes
4. THE System SHALL provide performance reports: daily/weekly/monthly P&L, per-token contribution

### Requirement 12: AI 策略助手

**User Story:** As a user, I want AI to help me create strategies from natural language, so that I can build strategies without technical knowledge.

#### Acceptance Criteria

1. WHEN a user provides natural language input, THE AI_Assistant SHALL generate a valid Strategy_Config JSON
2. THE AI_Assistant SHALL provide risk explanations and parameter recommendations (without promising returns)
3. THE AI_Assistant SHALL enforce guardrails: always recommend backtest first, never claim guaranteed profits
4. IF the generated config fails Schema validation, THEN THE AI_Assistant SHALL return correction suggestions
5. THE AI_Assistant SHALL explain each parameter in plain language

### Requirement 13: 用户界面

**User Story:** As a user, I want an intuitive interface to manage my strategies and view performance, so that I can easily control my trading bot.

#### Acceptance Criteria

1. THE UI SHALL display strategy list with status, P&L, and quick actions (start/stop/edit)
2. THE UI SHALL provide strategy editor with indicator selection, condition builder, and risk settings
3. THE UI SHALL display real-time position and balance information
4. THE UI SHALL provide backtest results visualization with equity curve and trade markers
5. THE UI SHALL support responsive layout for desktop and mobile
6. THE UI SHALL integrate with the existing wallet authorization components

### Requirement 14: 错误处理

**User Story:** As a user, I want clear error messages when something goes wrong, so that I can understand and resolve issues.

#### Acceptance Criteria

1. WHEN a transaction fails on-chain, THE System SHALL display the revert reason in user-friendly language
2. WHEN RPC connection fails, THE System SHALL automatically retry with exponential backoff
3. WHEN a strategy encounters repeated failures, THE System SHALL auto-pause and notify the user
4. IF insufficient gas or token balance, THEN THE System SHALL prevent order submission and display clear message
