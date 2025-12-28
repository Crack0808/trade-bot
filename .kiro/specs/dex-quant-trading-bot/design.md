# Design Document: DEX Quant Trading Bot

## Overview

DEX 量化交易机器人系统，基于 React + TypeScript 前端和 Node.js 后端，与现有钱包授权系统集成。系统采用事件驱动架构，实现从行情获取→策略计算→风控校验→链上执行的完整交易闭环。

核心设计原则：
- **安全优先**：策略以配置形式运行，不执行任意代码
- **非托管**：资产始终在用户钱包，通过智能合约授权执行
- **可审计**：所有交易信号和执行记录完整留存
- **模块化**：各服务独立，便于扩展和维护

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Frontend (React)                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │ Strategy     │  │ Backtest     │  │ Dashboard    │  │ Quick Order      │ │
│  │ Studio       │  │ Viewer       │  │ & Positions  │  │ Panel            │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └────────┬─────────┘ │
│         │                 │                 │                    │           │
│  ┌──────┴─────────────────┴─────────────────┴────────────────────┴─────────┐ │
│  │                    Wallet Authorization (Existing)                       │ │
│  │              wagmi + RainbowKit + TradingBotContract                     │ │
│  └──────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Backend Services                                │
│                                                                              │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐       │
│  │ Market Data      │    │ Strategy         │    │ Execution        │       │
│  │ Service          │    │ Service          │    │ Service          │       │
│  │                  │    │                  │    │                  │       │
│  │ • Price Feed     │    │ • DSL Parser     │    │ • Order Manager  │       │
│  │ • K-line Agg     │    │ • Indicator Calc │    │ • TX Builder     │       │
│  │ • Cache Layer    │    │ • Signal Gen     │    │ • Status Tracker │       │
│  └────────┬─────────┘    └────────┬─────────┘    └────────┬─────────┘       │
│           │                       │                       │                  │
│           ▼                       ▼                       ▼                  │
│  ┌──────────────────────────────────────────────────────────────────┐       │
│  │                      Event Bus (Redis Stream)                     │       │
│  └──────────────────────────────────────────────────────────────────┘       │
│           │                       │                       │                  │
│           ▼                       ▼                       ▼                  │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐       │
│  │ Risk Engine      │    │ Backtest Engine  │    │ Notification     │       │
│  │                  │    │                  │    │ Service          │       │
│  │ • Rule Checker   │    │ • Simulator      │    │ • Telegram       │       │
│  │ • Limit Enforcer │    │ • Report Gen     │    │ • Email          │       │
│  │ • Kill Switch    │    │ • Trade Logger   │    │ • Audit Log      │       │
│  └──────────────────┘    └──────────────────┘    └──────────────────┘       │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           External Dependencies                              │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐       │
│  │ DEX Protocols    │    │ Price Oracles    │    │ Blockchain RPC   │       │
│  │ • Uniswap V2/V3  │    │ • Chainlink      │    │ • Alchemy/Infura │       │
│  │ • PancakeSwap    │    │ • DEX TWAP       │    │ • QuickNode      │       │
│  └──────────────────┘    └──────────────────┘    └──────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. Market Data Service

负责获取和聚合 DEX 行情数据。

```typescript
interface IMarketDataService {
  // 获取当前价格
  getPrice(tokenIn: Address, tokenOut: Address, chainId: number): Promise<PriceData>;
  
  // 获取 K 线数据
  getKlines(params: KlineParams): Promise<OHLCV[]>;
  
  // 订阅价格更新
  subscribePrice(pair: TradingPair, callback: PriceCallback): Unsubscribe;
  
  // 获取流动性深度（用于滑点估算）
  getLiquidity(pair: TradingPair): Promise<LiquidityDepth>;
}

interface PriceData {
  price: bigint;
  decimals: number;
  timestamp: number;
  source: 'dex' | 'oracle';
}

interface OHLCV {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface KlineParams {
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  timeframe: '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
  limit: number;
}
```

### 2. Indicator Calculator

技术指标计算模块，回测和实盘共用。

```typescript
interface IIndicatorCalculator {
  // 计算单个指标
  calculate(type: IndicatorType, data: number[], params: IndicatorParams): number[];
  
  // 批量计算策略所需指标
  calculateAll(config: StrategyConfig, klines: OHLCV[]): IndicatorResults;
}

type IndicatorType = 'MA' | 'EMA' | 'RSI' | 'MACD' | 'BOLL' | 'ATR' | 'VOLUME_MA' | 'OBV';

interface IndicatorParams {
  period?: number;
  source?: 'open' | 'high' | 'low' | 'close' | 'volume';
  // MACD 特有
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  // BOLL 特有
  stdDev?: number;
}

interface IndicatorResults {
  [indicatorName: string]: number | null;
}
```

### 3. DSL Interpreter

策略条件表达式解析器。

```typescript
interface IDSLInterpreter {
  // 解析表达式
  parse(expression: string): ASTNode;
  
  // 执行表达式求值
  evaluate(ast: ASTNode, context: EvalContext): boolean;
  
  // 验证表达式语法
  validate(expression: string): ValidationResult;
}

interface ASTNode {
  type: 'comparison' | 'logical' | 'function' | 'variable' | 'literal';
  operator?: string;
  left?: ASTNode;
  right?: ASTNode;
  name?: string;
  args?: ASTNode[];
  value?: number | string;
}

interface EvalContext {
  indicators: IndicatorResults;
  price: { open: number; high: number; low: number; close: number; volume: number };
  previousIndicators?: IndicatorResults;
}

// 支持的 DSL 语法
// 比较: >, >=, <, <=, ==, !=
// 逻辑: AND, OR, NOT
// 函数: cross_up(a, b), cross_down(a, b), highest(n), lowest(n)
// 变量: close, open, high, low, volume, 指标名
```

### 4. Strategy Engine

策略引擎，负责信号生成。

```typescript
interface IStrategyEngine {
  // 加载策略配置
  loadStrategy(config: StrategyConfig): Strategy;
  
  // 处理新 K 线，生成信号
  processKline(strategyId: string, kline: OHLCV): Signal | null;
  
  // 获取策略状态
  getStatus(strategyId: string): StrategyStatus;
}

interface StrategyConfig {
  symbol: string;           // e.g., "WETH/USDC"
  timeframe: Timeframe;
  indicators: Record<string, IndicatorConfig>;
  entry: {
    when: string;           // DSL 表达式
    action: TradeAction;
  };
  exit: Array<{
    when: string;
    action: TradeAction;
  }>;
  risk: RiskConfig;
}

interface Signal {
  strategyId: string;
  type: 'ENTRY' | 'EXIT';
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  size: SizeConfig;
  price?: bigint;
  reason: string;
  indicatorValues: IndicatorResults;
  timestamp: number;
}

type StrategyStatus = 'draft' | 'backtest' | 'paper' | 'live' | 'paused' | 'stopped';
```

### 5. Risk Engine

风控引擎，多层级风控校验。

```typescript
interface IRiskEngine {
  // 校验订单是否符合风控规则
  validateOrder(order: OrderRequest, context: RiskContext): RiskCheckResult;
  
  // 获取用户风控状态
  getRiskStatus(userId: string): UserRiskStatus;
  
  // 触发紧急停止
  triggerKillSwitch(userId: string, reason: string): Promise<void>;
}

interface RiskContext {
  userId: string;
  strategyId?: string;
  currentPosition: Position;
  dailyPnL: number;
  dailyOrderCount: number;
  tokenAuthorization: TokenAuthorization;  // 来自钱包授权系统
}

interface RiskCheckResult {
  allowed: boolean;
  action?: 'reject' | 'reduce_only' | 'pause_strategy' | 'kill_switch';
  reason?: string;
  adjustedSize?: bigint;
}

interface RiskConfig {
  maxPositionPct: number;      // 最大持仓比例
  maxSingleTradePct: number;   // 单笔最大比例
  stopLossPct: number;         // 止损百分比
  takeProfitPct: number;       // 止盈百分比
  dailyLossLimitPct: number;   // 每日最大亏损
  cooldownMinutes: number;     // 止损后冷却时间
}
```

### 6. Execution Engine

执行引擎，负责链上交易执行。

```typescript
interface IExecutionEngine {
  // 提交订单
  submitOrder(order: OrderRequest): Promise<OrderResult>;
  
  // 取消订单
  cancelOrder(orderId: string): Promise<boolean>;
  
  // 获取订单状态
  getOrderStatus(orderId: string): Promise<OrderStatus>;
}

interface OrderRequest {
  userId: string;
  strategyId?: string;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  minAmountOut: bigint;
  orderType: 'MARKET' | 'LIMIT';
  limitPrice?: bigint;
  deadline: number;
  clientOrderId: string;
}

interface OrderResult {
  orderId: string;
  status: OrderStatus;
  txHash?: string;
  amountOut?: bigint;
  error?: string;
}

type OrderStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FILLED' | 'FAILED' | 'CANCELLED';
```

### 7. Backtest Engine

回测引擎，使用历史数据模拟策略执行。

```typescript
interface IBacktestEngine {
  // 运行回测
  run(params: BacktestParams): Promise<BacktestResult>;
  
  // 获取回测进度
  getProgress(taskId: string): BacktestProgress;
}

interface BacktestParams {
  strategyConfig: StrategyConfig;
  startTime: number;
  endTime: number;
  initialBalance: number;
  feeRate: number;          // 手续费率 (bps)
  slippage: number;         // 滑点 (bps)
  fillRule: 'open' | 'close' | 'next_open';
}

interface BacktestResult {
  taskId: string;
  summary: {
    totalReturn: number;
    maxDrawdown: number;
    winRate: number;
    profitFactor: number;
    tradeCount: number;
    sharpeRatio: number;
  };
  equityCurve: Array<{ timestamp: number; equity: number }>;
  trades: TradeRecord[];
  monthlyReturns: Record<string, number>;
}

interface TradeRecord {
  entryTime: number;
  exitTime: number;
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  size: number;
  pnl: number;
  pnlPct: number;
  entryReason: string;
  exitReason: string;
  indicatorValues: IndicatorResults;
}
```

## Data Models

### Database Schema (PostgreSQL)

```sql
-- 策略表
CREATE TABLE strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,  -- 钱包地址
  name VARCHAR(100) NOT NULL,
  type VARCHAR(20) NOT NULL,     -- 'rule' | 'grid' | 'dca'
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  config_json JSONB NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 策略版本历史
CREATE TABLE strategy_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id UUID REFERENCES strategies(id),
  version INT NOT NULL,
  config_json JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  created_by VARCHAR(42)
);

-- 策略运行实例
CREATE TABLE strategy_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id UUID REFERENCES strategies(id),
  mode VARCHAR(10) NOT NULL,     -- 'paper' | 'live'
  status VARCHAR(20) NOT NULL,   -- 'running' | 'paused' | 'stopped'
  started_at TIMESTAMP DEFAULT NOW(),
  stopped_at TIMESTAMP,
  last_heartbeat TIMESTAMP,
  runtime_state JSONB
);

-- 订单表
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  strategy_run_id UUID REFERENCES strategy_runs(id),
  client_order_id VARCHAR(64) UNIQUE NOT NULL,
  token_in VARCHAR(42) NOT NULL,
  token_out VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  side VARCHAR(4) NOT NULL,      -- 'BUY' | 'SELL'
  order_type VARCHAR(10) NOT NULL,
  amount_in NUMERIC(78) NOT NULL,
  min_amount_out NUMERIC(78),
  status VARCHAR(20) NOT NULL,
  tx_hash VARCHAR(66),
  amount_out NUMERIC(78),
  gas_used NUMERIC(78),
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 持仓快照
CREATE TABLE positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  token VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  amount NUMERIC(78) NOT NULL,
  avg_entry_price NUMERIC(78),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, token, chain_id)
);

-- 每日 PnL
CREATE TABLE pnl_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  date DATE NOT NULL,
  realized_pnl NUMERIC(78) DEFAULT 0,
  unrealized_pnl NUMERIC(78) DEFAULT 0,
  fees NUMERIC(78) DEFAULT 0,
  trade_count INT DEFAULT 0,
  UNIQUE(user_id, date)
);

-- 风控规则
CREATE TABLE risk_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(20) NOT NULL,    -- 'platform' | 'user' | 'strategy'
  owner_id VARCHAR(64),          -- user_id or strategy_id
  rule_key VARCHAR(50) NOT NULL,
  rule_value JSONB NOT NULL,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 风控事件
CREATE TABLE risk_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  strategy_run_id UUID,
  level VARCHAR(10) NOT NULL,    -- 'info' | 'warning' | 'critical'
  event_type VARCHAR(50) NOT NULL,
  detail JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 审计日志
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id VARCHAR(42) NOT NULL,
  action VARCHAR(50) NOT NULL,
  target_type VARCHAR(30),
  target_id VARCHAR(64),
  detail JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 快捷下单预设
CREATE TABLE quick_order_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(42) NOT NULL,
  name VARCHAR(50) NOT NULL,
  token_in VARCHAR(42) NOT NULL,
  token_out VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  side VARCHAR(4) NOT NULL,
  order_type VARCHAR(10) NOT NULL,
  amount_type VARCHAR(10) NOT NULL,  -- 'percent' | 'fixed'
  amount_value NUMERIC(78) NOT NULL,
  stop_loss_pct NUMERIC(5,2),
  take_profit_pct NUMERIC(5,2),
  max_slippage_pct NUMERIC(5,2),
  created_at TIMESTAMP DEFAULT NOW()
);

-- K线数据 (可选用 TimescaleDB)
CREATE TABLE klines (
  token_in VARCHAR(42) NOT NULL,
  token_out VARCHAR(42) NOT NULL,
  chain_id INT NOT NULL,
  timeframe VARCHAR(5) NOT NULL,
  timestamp TIMESTAMP NOT NULL,
  open NUMERIC(78) NOT NULL,
  high NUMERIC(78) NOT NULL,
  low NUMERIC(78) NOT NULL,
  close NUMERIC(78) NOT NULL,
  volume NUMERIC(78) NOT NULL,
  PRIMARY KEY (token_in, token_out, chain_id, timeframe, timestamp)
);
```

### Strategy Config JSON Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["symbol", "timeframe", "indicators", "entry", "exit", "risk"],
  "properties": {
    "symbol": {
      "type": "string",
      "pattern": "^[A-Z0-9]+/[A-Z0-9]+$"
    },
    "timeframe": {
      "type": "string",
      "enum": ["1m", "5m", "15m", "1h", "4h", "1d"]
    },
    "indicators": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "required": ["type"],
        "properties": {
          "type": { "enum": ["MA", "EMA", "RSI", "MACD", "BOLL", "ATR", "VOLUME_MA", "OBV"] },
          "period": { "type": "integer", "minimum": 1 },
          "source": { "enum": ["open", "high", "low", "close", "volume"] }
        }
      }
    },
    "entry": {
      "type": "object",
      "required": ["when", "action"],
      "properties": {
        "when": { "type": "string" },
        "action": { "$ref": "#/definitions/tradeAction" }
      }
    },
    "exit": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["when", "action"],
        "properties": {
          "when": { "type": "string" },
          "action": { "$ref": "#/definitions/tradeAction" }
        }
      }
    },
    "risk": {
      "type": "object",
      "properties": {
        "maxPositionPct": { "type": "number", "minimum": 0, "maximum": 100 },
        "stopLossPct": { "type": "number", "minimum": 0 },
        "takeProfitPct": { "type": "number", "minimum": 0 },
        "dailyLossLimitPct": { "type": "number", "minimum": 0 },
        "cooldownMinutes": { "type": "integer", "minimum": 0 }
      }
    }
  },
  "definitions": {
    "tradeAction": {
      "type": "object",
      "required": ["side", "orderType", "size"],
      "properties": {
        "side": { "enum": ["BUY", "SELL"] },
        "orderType": { "enum": ["MARKET", "LIMIT"] },
        "size": {
          "type": "object",
          "required": ["mode"],
          "properties": {
            "mode": { "enum": ["PCT_BALANCE", "FIXED_AMOUNT", "ALL_POSITION"] },
            "value": { "type": "number" }
          }
        }
      }
    }
  }
}
```



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Daily Limit Enforcement

*For any* trade execution request and user with configured daily limits, the executed amount SHALL never exceed the user's remaining daily limit for that token.

**Validates: Requirements 1.3, 8.6**

### Property 2: OHLCV Data Invariant

*For any* aggregated K-line (OHLCV) data point, the following invariants SHALL hold:
- high >= max(open, close)
- low <= min(open, close)
- high >= low
- volume >= 0

**Validates: Requirements 2.2**

### Property 3: K-line Continuity After Backfill

*For any* time series of K-lines after backfill operation, there SHALL be no timestamp gaps (each consecutive K-line timestamp differs by exactly the timeframe interval).

**Validates: Requirements 2.5**

### Property 4: Indicator Calculation Consistency

*For any* indicator type and input data, the Indicator_Calculator SHALL produce identical results whether called from backtest engine or live trading engine.

**Validates: Requirements 3.4**

### Property 5: Indicator Null on Insufficient Data

*For any* indicator calculation where the required period exceeds the available data length, the Indicator_Calculator SHALL return null.

**Validates: Requirements 3.5**

### Property 6: DSL Expression Evaluation Correctness

*For any* valid DSL expression and evaluation context, the DSL_Interpreter SHALL:
- Correctly evaluate comparison operators (>, >=, <, <=, ==, !=)
- Correctly evaluate logical operators (AND, OR, NOT)
- Correctly evaluate cross_up/cross_down functions based on previous and current values

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

### Property 7: Strategy Config Round-Trip

*For any* valid StrategyConfig object, serializing to JSON then parsing back SHALL produce an equivalent object.

**Validates: Requirements 4.8, 4.9**

### Property 8: Strategy Status Validity

*For any* strategy, its status SHALL always be one of: 'draft', 'backtest', 'paper', 'live', 'paused', 'stopped', and status transitions SHALL follow the valid lifecycle flow.

**Validates: Requirements 5.4**

### Property 9: Strategy Version Monotonicity

*For any* strategy, version numbers in strategy_versions table SHALL be strictly monotonically increasing.

**Validates: Requirements 5.5**

### Property 10: Backtest Determinism

*For any* backtest with identical StrategyConfig, historical data, and parameters, the BacktestResult SHALL be identical across multiple runs.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

### Property 11: Paper Trading P&L Accuracy

*For any* paper trading session, the calculated P&L SHALL equal the sum of (exit_price - entry_price) * size for all closed positions, minus fees.

**Validates: Requirements 7.1, 7.3**

### Property 12: Paper Trading Time Gate

*For any* strategy attempting to transition from 'paper' to 'live' status, the transition SHALL be rejected if paper trading duration is less than the configured minimum.

**Validates: Requirements 7.4**

### Property 13: Risk Rule Enforcement

*For any* order request, if it violates any enabled risk rule (strategy-level, account-level, or platform-level), the Risk_Engine SHALL reject or modify the order according to the configured action.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

### Property 14: Order Status Transition Validity

*For any* order, status transitions SHALL only follow valid paths:
- PENDING → SUBMITTED → CONFIRMED → FILLED
- PENDING → SUBMITTED → FAILED
- PENDING → CANCELLED
- SUBMITTED → CANCELLED

**Validates: Requirements 9.7**

### Property 15: Allowance Verification Before Execution

*For any* order submission, if the user's token allowance to the TradingBotContract is less than the order amount, the Execution_Engine SHALL reject the order before attempting on-chain execution.

**Validates: Requirements 9.6**

## Error Handling

| Error | Condition | Response |
|-------|-----------|----------|
| `InvalidSession` | Authorization session invalid or expired | Redirect to wallet connection |
| `InsufficientAllowance` | Token allowance < order amount | Reject order, display allowance required |
| `DailyLimitExceeded` | Order would exceed daily limit | Reject order, show remaining limit |
| `RiskRuleViolation` | Order violates risk rule | Take configured action (reject/reduce/pause) |
| `InvalidStrategyConfig` | Config fails JSON Schema validation | Return specific validation errors |
| `InsufficientData` | Not enough K-lines for indicator | Skip signal generation, log warning |
| `ExecutionFailed` | On-chain transaction reverted | Retry or pause strategy based on config |
| `RPCConnectionFailed` | Cannot connect to blockchain RPC | Retry with exponential backoff |
| `DEXLiquidityInsufficient` | Slippage would exceed tolerance | Reject order, suggest smaller size |
| `CooldownActive` | Strategy in post-stop-loss cooldown | Reject entry orders until cooldown expires |

## Testing Strategy

### Unit Tests

Unit tests verify specific examples and edge cases:

- Indicator calculations with known inputs/outputs
- DSL parsing for various expression types
- Strategy config validation (valid and invalid cases)
- Risk rule evaluation for boundary conditions
- Order status state machine transitions

### Property-Based Tests

Property-based tests verify universal properties across many generated inputs using `fast-check`:

- **Minimum 100 iterations per property test**
- Each test references its design document property
- Tag format: **Feature: dex-quant-trading-bot, Property {number}: {property_text}**

Property tests to implement:
1. Daily limit enforcement across random trade sequences
2. OHLCV invariants for randomly generated price data
3. K-line continuity after simulated gap scenarios
4. Indicator consistency between backtest and live modes
5. DSL evaluation correctness for generated expressions
6. Strategy config round-trip serialization
7. Risk rule enforcement for random order/context combinations
8. Order status transition validity

### Integration Tests

- End-to-end strategy execution flow (paper trading)
- Wallet authorization integration
- DEX price feed integration
- Notification delivery

### Test Configuration

```typescript
// vitest.config.ts
export default {
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
};

// Property test example
import fc from 'fast-check';

describe('Property Tests', () => {
  it('Property 2: OHLCV Data Invariant', () => {
    fc.assert(
      fc.property(
        fc.record({
          open: fc.float({ min: 0.01, max: 100000 }),
          close: fc.float({ min: 0.01, max: 100000 }),
          high: fc.float({ min: 0.01, max: 100000 }),
          low: fc.float({ min: 0.01, max: 100000 }),
          volume: fc.float({ min: 0 }),
        }),
        (ohlcv) => {
          // Normalize to valid OHLCV
          const normalized = normalizeOHLCV(ohlcv);
          
          // Verify invariants
          expect(normalized.high).toBeGreaterThanOrEqual(Math.max(normalized.open, normalized.close));
          expect(normalized.low).toBeLessThanOrEqual(Math.min(normalized.open, normalized.close));
          expect(normalized.high).toBeGreaterThanOrEqual(normalized.low);
          expect(normalized.volume).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```
