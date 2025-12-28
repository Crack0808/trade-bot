/**
 * Backtest Engine - Historical strategy simulation
 * 
 * Runs strategies against historical data to evaluate performance
 * Implements simulated order matching with configurable slippage and fees
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
 */

import type {
  StrategyConfig,
  OHLCV,
  BacktestParams,
  BacktestResult,
  BacktestSummary,
  TradeRecord,
  EquityPoint,
  MonthlyReturn,
  Signal,
  IndicatorResults,
} from '../types/index.js';
import { StrategyEngine } from './StrategyEngine.js';

export interface BacktestEngineConfig {
  // Default fee in basis points (e.g., 30 = 0.3%)
  defaultFeeBps: number;
  // Default slippage in basis points
  defaultSlippageBps: number;
  // Initial balance for simulation
  defaultInitialBalance: number;
}

const DEFAULT_CONFIG: BacktestEngineConfig = {
  defaultFeeBps: 30,
  defaultSlippageBps: 10,
  defaultInitialBalance: 10000,
};

interface SimulatedPosition {
  side: 'BUY' | 'SELL';
  entryPrice: number;
  quantity: number;
  entryTime: number;
  entryReason: string;
  entryIndicators: IndicatorResults;
}

interface SimulatedAccount {
  balance: number;
  position: SimulatedPosition | null;
  trades: TradeRecord[];
  equityCurve: EquityPoint[];
  initialBalance: number;
}

/**
 * Backtest Engine - Simulates strategy execution on historical data
 */
export class BacktestEngine {
  private config: BacktestEngineConfig;
  private strategyEngine: StrategyEngine;

  constructor(config: Partial<BacktestEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.strategyEngine = new StrategyEngine();
  }

  /**
   * Run a backtest
   */
  async run(
    params: BacktestParams,
    klines: OHLCV[]
  ): Promise<BacktestResult> {
    const startTime = Date.now();
    const taskId = `backtest-${startTime}`;
    
    // Validate inputs
    if (klines.length === 0) {
      return {
        taskId,
        status: 'failed',
        progress: 0,
        equityCurve: [],
        trades: [],
        monthlyReturns: [],
        error: 'No historical data provided',
        startedAt: startTime,
        completedAt: Date.now(),
      };
    }

    // Validate strategy config
    const validation = this.strategyEngine.loadStrategy(params.strategyConfig);
    if (!validation.valid) {
      return {
        taskId,
        status: 'failed',
        progress: 0,
        equityCurve: [],
        trades: [],
        monthlyReturns: [],
        error: `Invalid strategy config: ${validation.errors.join(', ')}`,
        startedAt: startTime,
        completedAt: Date.now(),
      };
    }

    // Initialize simulation
    const account: SimulatedAccount = {
      balance: params.initialBalance || this.config.defaultInitialBalance,
      initialBalance: params.initialBalance || this.config.defaultInitialBalance,
      position: null,
      trades: [],
      equityCurve: [],
    };

    const feeBps = params.feeRate ?? this.config.defaultFeeBps;
    const slippageBps = params.slippage ?? this.config.defaultSlippageBps;

    // Initialize strategy run
    const runId = taskId;
    this.strategyEngine.initializeRun(
      { id: runId, strategyId: '', mode: 'paper', status: 'running', startedAt: new Date() },
      params.strategyConfig
    );

    // Filter klines by time range
    const filteredKlines = klines.filter(
      k => k.timestamp >= params.startTime && k.timestamp <= params.endTime
    );

    // Process each kline
    for (let i = 0; i < filteredKlines.length; i++) {
      const kline = filteredKlines[i];
      
      // Process kline and get signal
      const result = this.strategyEngine.processKline(runId, kline);
      
      if (result.signal) {
        this.executeSignal(
          account,
          result.signal,
          kline,
          feeBps,
          slippageBps,
          params.strategyConfig
        );
      }

      // Check stop loss / take profit
      if (account.position) {
        this.checkRiskLimits(account, kline, params.strategyConfig, feeBps, slippageBps);
      }

      // Record equity point
      const equity = this.calculateEquity(account, kline.close);
      const peak = Math.max(account.initialBalance, ...account.equityCurve.map(e => e.equity), equity);
      const drawdown = peak - equity;
      const drawdownPct = peak > 0 ? (drawdown / peak) * 100 : 0;
      
      account.equityCurve.push({
        timestamp: kline.timestamp,
        equity,
        drawdown,
        drawdownPct,
      });
    }

    // Close any remaining position at last price
    if (account.position && filteredKlines.length > 0) {
      const lastKline = filteredKlines[filteredKlines.length - 1];
      this.closePosition(account, lastKline.close, lastKline.timestamp, 'End of backtest', feeBps);
    }

    // Cleanup
    this.strategyEngine.cleanupRun(runId);

    // Calculate metrics
    const summary = this.calculateSummary(account);
    const monthlyReturns = this.calculateMonthlyReturns(account);

    return {
      taskId,
      status: 'completed',
      progress: 100,
      summary,
      equityCurve: account.equityCurve,
      trades: account.trades,
      monthlyReturns,
      startedAt: startTime,
      completedAt: Date.now(),
    };
  }


  /**
   * Execute a trading signal
   */
  private executeSignal(
    account: SimulatedAccount,
    signal: Signal,
    kline: OHLCV,
    feeBps: number,
    slippageBps: number,
    _config: StrategyConfig
  ): void {
    const executionPrice = this.applySlippage(kline.close, signal.side, slippageBps);

    if (signal.type === 'ENTRY' && !account.position) {
      // Calculate position size
      const sizeValue = this.calculatePositionSize(account.balance, signal.size, executionPrice);
      const quantity = sizeValue / executionPrice;
      const fee = sizeValue * (feeBps / 10000);

      // Check if we have enough balance
      if (sizeValue + fee > account.balance) {
        return; // Skip trade if insufficient balance
      }

      // Open position
      account.position = {
        side: signal.side,
        entryPrice: executionPrice,
        quantity,
        entryTime: kline.timestamp,
        entryReason: signal.reason,
        entryIndicators: signal.indicatorValues,
      };

      account.balance -= sizeValue + fee;
    } else if (signal.type === 'EXIT' && account.position) {
      this.closePosition(
        account,
        executionPrice,
        kline.timestamp,
        signal.reason,
        feeBps,
        signal.indicatorValues
      );
    }
  }

  /**
   * Close current position
   */
  private closePosition(
    account: SimulatedAccount,
    price: number,
    timestamp: number,
    reason: string,
    feeBps: number,
    exitIndicators?: IndicatorResults
  ): void {
    if (!account.position) return;

    const { position } = account;
    const exitValue = position.quantity * price;
    const fee = exitValue * (feeBps / 10000);

    // Calculate P&L
    let pnl: number;
    if (position.side === 'BUY') {
      pnl = (price - position.entryPrice) * position.quantity - fee;
    } else {
      pnl = (position.entryPrice - price) * position.quantity - fee;
    }

    const pnlPct = (pnl / (position.entryPrice * position.quantity)) * 100;

    // Update balance
    account.balance += exitValue - fee;

    // Record trade
    account.trades.push({
      id: `trade-${account.trades.length + 1}`,
      entryTime: position.entryTime,
      exitTime: timestamp,
      side: position.side,
      entryPrice: position.entryPrice,
      exitPrice: price,
      size: position.quantity,
      pnl,
      pnlPct,
      fees: fee + (position.entryPrice * position.quantity * feeBps / 10000),
      entryReason: position.entryReason,
      exitReason: reason,
      indicatorValues: exitIndicators || position.entryIndicators,
      holdingPeriod: timestamp - position.entryTime,
    });

    account.position = null;
  }

  /**
   * Check and execute stop loss / take profit
   */
  private checkRiskLimits(
    account: SimulatedAccount,
    kline: OHLCV,
    config: StrategyConfig,
    feeBps: number,
    _slippageBps: number
  ): void {
    if (!account.position) return;

    const { position } = account;
    const { risk } = config;

    // Check stop loss
    if (risk.stopLossPct) {
      const stopPrice = position.side === 'BUY'
        ? position.entryPrice * (1 - risk.stopLossPct / 100)
        : position.entryPrice * (1 + risk.stopLossPct / 100);

      if (
        (position.side === 'BUY' && kline.low <= stopPrice) ||
        (position.side === 'SELL' && kline.high >= stopPrice)
      ) {
        this.closePosition(
          account,
          stopPrice,
          kline.timestamp,
          `Stop loss triggered at ${risk.stopLossPct}%`,
          feeBps
        );
        return;
      }
    }

    // Check take profit
    if (risk.takeProfitPct) {
      const tpPrice = position.side === 'BUY'
        ? position.entryPrice * (1 + risk.takeProfitPct / 100)
        : position.entryPrice * (1 - risk.takeProfitPct / 100);

      if (
        (position.side === 'BUY' && kline.high >= tpPrice) ||
        (position.side === 'SELL' && kline.low <= tpPrice)
      ) {
        this.closePosition(
          account,
          tpPrice,
          kline.timestamp,
          `Take profit triggered at ${risk.takeProfitPct}%`,
          feeBps
        );
      }
    }
  }

  /**
   * Calculate position size based on size config
   */
  private calculatePositionSize(
    balance: number,
    sizeConfig: Signal['size'],
    _price: number
  ): number {
    switch (sizeConfig.mode) {
      case 'PCT_BALANCE':
        return balance * ((sizeConfig.value || 10) / 100);
      case 'FIXED_AMOUNT':
        return sizeConfig.value || 100;
      case 'ALL_POSITION':
        return balance * 0.95; // Leave 5% for fees
      default:
        return balance * 0.1;
    }
  }

  /**
   * Apply slippage to execution price
   */
  private applySlippage(price: number, side: 'BUY' | 'SELL', slippageBps: number): number {
    const slippage = price * (slippageBps / 10000);
    return side === 'BUY' ? price + slippage : price - slippage;
  }

  /**
   * Calculate current equity
   */
  private calculateEquity(account: SimulatedAccount, currentPrice: number): number {
    let equity = account.balance;
    
    if (account.position) {
      const positionValue = account.position.quantity * currentPrice;
      if (account.position.side === 'BUY') {
        equity += positionValue;
      } else {
        // For short positions, add the difference
        equity += account.position.quantity * (account.position.entryPrice - currentPrice) + positionValue;
      }
    }

    return equity;
  }


  /**
   * Calculate performance summary
   */
  private calculateSummary(account: SimulatedAccount): BacktestSummary {
    const { trades, equityCurve, initialBalance } = account;
    
    const winningTrades = trades.filter(t => t.pnl > 0);
    const losingTrades = trades.filter(t => t.pnl < 0);

    // Calculate returns
    const finalEquity = equityCurve[equityCurve.length - 1]?.equity || initialBalance;
    const totalReturn = finalEquity - initialBalance;
    const totalReturnPct = (totalReturn / initialBalance) * 100;

    // Calculate max drawdown
    const maxDrawdown = Math.max(...equityCurve.map(e => e.drawdown), 0);
    const maxDrawdownPct = Math.max(...equityCurve.map(e => e.drawdownPct), 0);

    // Calculate win rate
    const winRate = trades.length > 0
      ? (winningTrades.length / trades.length) * 100
      : 0;

    // Calculate profit factor
    const grossProfit = winningTrades.reduce((sum, t) => sum + t.pnl, 0);
    const grossLoss = Math.abs(losingTrades.reduce((sum, t) => sum + t.pnl, 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

    // Calculate average trade
    const avgWin = winningTrades.length > 0
      ? winningTrades.reduce((sum, t) => sum + t.pnl, 0) / winningTrades.length
      : 0;
    const avgLoss = losingTrades.length > 0
      ? Math.abs(losingTrades.reduce((sum, t) => sum + t.pnl, 0) / losingTrades.length)
      : 0;

    // Calculate Sharpe ratio
    const returns: number[] = [];
    for (let i = 1; i < equityCurve.length; i++) {
      const ret = (equityCurve[i].equity - equityCurve[i - 1].equity) / equityCurve[i - 1].equity;
      returns.push(ret);
    }
    const avgReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const stdReturn = returns.length > 0
      ? Math.sqrt(returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length)
      : 0;
    const sharpeRatio = stdReturn > 0 ? (avgReturn / stdReturn) * Math.sqrt(252) : 0;

    // Calculate Sortino ratio (downside deviation only)
    const negativeReturns = returns.filter(r => r < 0);
    const downsideDeviation = negativeReturns.length > 0
      ? Math.sqrt(negativeReturns.reduce((sum, r) => sum + r * r, 0) / negativeReturns.length)
      : 0;
    const sortinoRatio = downsideDeviation > 0 ? (avgReturn / downsideDeviation) * Math.sqrt(252) : 0;

    // Calculate Calmar ratio
    const calmarRatio = maxDrawdownPct > 0 ? totalReturnPct / maxDrawdownPct : 0;

    return {
      totalReturn,
      totalReturnPct,
      maxDrawdown,
      maxDrawdownPct,
      winRate,
      profitFactor,
      tradeCount: trades.length,
      winCount: winningTrades.length,
      lossCount: losingTrades.length,
      avgWin,
      avgLoss,
      sharpeRatio,
      sortinoRatio,
      calmarRatio,
    };
  }

  /**
   * Calculate monthly returns
   */
  private calculateMonthlyReturns(account: SimulatedAccount): MonthlyReturn[] {
    const { equityCurve } = account;
    if (equityCurve.length === 0) return [];

    const monthlyData: Map<string, { startEquity: number; endEquity: number; trades: number }> = new Map();

    for (const point of equityCurve) {
      const date = new Date(point.timestamp);
      const key = `${date.getFullYear()}-${date.getMonth() + 1}`;
      
      if (!monthlyData.has(key)) {
        monthlyData.set(key, { startEquity: point.equity, endEquity: point.equity, trades: 0 });
      } else {
        monthlyData.get(key)!.endEquity = point.equity;
      }
    }

    // Count trades per month
    for (const trade of account.trades) {
      const date = new Date(trade.exitTime);
      const key = `${date.getFullYear()}-${date.getMonth() + 1}`;
      if (monthlyData.has(key)) {
        monthlyData.get(key)!.trades++;
      }
    }

    const results: MonthlyReturn[] = [];
    for (const [key, data] of monthlyData) {
      const [year, month] = key.split('-').map(Number);
      const returnValue = data.endEquity - data.startEquity;
      const returnPct = (returnValue / data.startEquity) * 100;
      
      results.push({
        year,
        month,
        return: returnValue,
        returnPct,
        tradeCount: data.trades,
      });
    }

    return results.sort((a, b) => a.year * 100 + a.month - (b.year * 100 + b.month));
  }
}

// Singleton instance
let backtestEngineInstance: BacktestEngine | null = null;

export function getBacktestEngine(config?: Partial<BacktestEngineConfig>): BacktestEngine {
  if (!backtestEngineInstance) {
    backtestEngineInstance = new BacktestEngine(config);
  }
  return backtestEngineInstance;
}

export function resetBacktestEngine(): void {
  backtestEngineInstance = null;
}
