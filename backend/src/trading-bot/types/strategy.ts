/**
 * Strategy Types for DEX Quant Trading Bot
 */

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export type IndicatorType = 'MA' | 'EMA' | 'RSI' | 'MACD' | 'BOLL' | 'ATR' | 'VOLUME_MA' | 'OBV';

export type StrategyStatus = 'draft' | 'backtest' | 'paper' | 'live' | 'paused' | 'stopped';

export type StrategyType = 'rule' | 'grid' | 'dca';

export interface IndicatorConfig {
  type: IndicatorType;
  period?: number;
  source?: 'open' | 'high' | 'low' | 'close' | 'volume';
  // MACD specific
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  // BOLL specific
  stdDev?: number;
}

export interface SizeConfig {
  mode: 'PCT_BALANCE' | 'FIXED_AMOUNT' | 'ALL_POSITION';
  value?: number;
}

export interface TradeAction {
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  size: SizeConfig;
  limitPrice?: bigint;
}

export interface EntryConfig {
  when: string; // DSL expression
  action: TradeAction;
}

export interface ExitConfig {
  when: string; // DSL expression
  action: TradeAction;
}

export interface RiskConfig {
  maxPositionPct?: number;
  maxSingleTradePct?: number;
  stopLossPct?: number;
  takeProfitPct?: number;
  dailyLossLimitPct?: number;
  cooldownMinutes?: number;
}

export interface StrategyConfig {
  symbol: string; // e.g., "WETH/USDC"
  timeframe: Timeframe;
  indicators: Record<string, IndicatorConfig>;
  entry: EntryConfig;
  exit: ExitConfig[];
  risk: RiskConfig;
}

export interface Strategy {
  id: string;
  userId: string; // wallet address
  name: string;
  type: StrategyType;
  status: StrategyStatus;
  config: StrategyConfig;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface StrategyVersion {
  id: string;
  strategyId: string;
  version: number;
  config: StrategyConfig;
  createdAt: Date;
  createdBy: string;
}

export interface StrategyRun {
  id: string;
  strategyId: string;
  mode: 'paper' | 'live';
  status: 'running' | 'paused' | 'stopped';
  startedAt: Date;
  stoppedAt?: Date;
  lastHeartbeat?: Date;
  runtimeState?: Record<string, unknown>;
}

export interface Signal {
  strategyId: string;
  strategyRunId: string;
  type: 'ENTRY' | 'EXIT';
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  size: SizeConfig;
  price?: bigint;
  reason: string;
  indicatorValues: Record<string, number | null>;
  timestamp: number;
}

export interface IndicatorResults {
  [indicatorName: string]: number | null;
}
