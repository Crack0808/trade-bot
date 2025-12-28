/**
 * Backtest Types for DEX Quant Trading Bot
 */

import type { StrategyConfig, IndicatorResults } from './strategy.js';

export type FillRule = 'open' | 'close' | 'next_open';

export interface BacktestParams {
  strategyConfig: StrategyConfig;
  startTime: number;
  endTime: number;
  initialBalance: number;
  feeRate: number; // basis points (e.g., 30 = 0.3%)
  slippage: number; // basis points
  fillRule: FillRule;
}

export interface BacktestSummary {
  totalReturn: number;
  totalReturnPct: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  winRate: number;
  profitFactor: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  avgWin: number;
  avgLoss: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
}

export interface EquityPoint {
  timestamp: number;
  equity: number;
  drawdown: number;
  drawdownPct: number;
}

export interface TradeRecord {
  id: string;
  entryTime: number;
  exitTime: number;
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  size: number;
  pnl: number;
  pnlPct: number;
  fees: number;
  entryReason: string;
  exitReason: string;
  indicatorValues: IndicatorResults;
  holdingPeriod: number; // in milliseconds
}

export interface MonthlyReturn {
  year: number;
  month: number;
  return: number;
  returnPct: number;
  tradeCount: number;
}

export interface BacktestResult {
  taskId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number; // 0-100
  summary?: BacktestSummary;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  monthlyReturns: MonthlyReturn[];
  error?: string;
  startedAt: number;
  completedAt?: number;
}

export interface BacktestProgress {
  taskId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  currentTime?: number;
  tradesProcessed?: number;
}
