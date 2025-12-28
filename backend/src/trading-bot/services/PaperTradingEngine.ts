/**
 * Paper Trading Engine - Simulated live trading
 * 
 * Runs strategies in real-time with simulated order execution
 * Uses the same execution pipeline as live trading (except actual chain execution)
 * 
 * Requirements: 7.1, 7.2, 7.3, 7.4
 */

import type {
  StrategyConfig,
  StrategyRun,
  OHLCV,
  Signal,
  OrderRequest,
  OrderResult,
  StrategyRiskConfig,
} from '../types/index.js';
import { StrategyEngine, type ProcessResult } from './StrategyEngine.js';
import { RiskEngine } from './RiskEngine.js';

export interface PaperTradingConfig {
  // Minimum hours to run before allowing live mode
  minPaperHours: number;
  // Simulated slippage in basis points
  slippageBps: number;
  // Simulated fee in basis points
  feeBps: number;
}

const DEFAULT_CONFIG: PaperTradingConfig = {
  minPaperHours: 24,
  slippageBps: 10,
  feeBps: 30,
};

interface PaperPosition {
  symbol: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  quantity: number;
  entryTime: number;
  unrealizedPnL: number;
}

interface PaperAccount {
  userId: string;
  balance: number;
  initialBalance: number;
  positions: Map<string, PaperPosition>;
  trades: PaperTrade[];
  totalPnL: number;
  startTime: number;
}

interface PaperTrade {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  quantity: number;
  fee: number;
  pnl: number;
  timestamp: number;
  reason: string;
}

interface PaperRunState {
  runId: string;
  strategyId: string;
  config: StrategyConfig;
  account: PaperAccount;
  startTime: number;
  lastKlineTime: number;
  status: 'running' | 'paused' | 'stopped';
}

/**
 * Paper Trading Engine - Simulates live trading
 */
export class PaperTradingEngine {
  private config: PaperTradingConfig;
  private strategyEngine: StrategyEngine;
  private riskEngine: RiskEngine;
  private runStates: Map<string, PaperRunState> = new Map();

  constructor(config: Partial<PaperTradingConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.strategyEngine = new StrategyEngine();
    this.riskEngine = new RiskEngine();
  }

  /**
   * Start a paper trading run
   */
  startRun(
    strategyRun: StrategyRun,
    strategyConfig: StrategyConfig,
    initialBalance: number
  ): { success: boolean; error?: string } {
    // Validate strategy
    const validation = this.strategyEngine.loadStrategy(strategyConfig);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join(', ') };
    }

    const now = Date.now();
    const account: PaperAccount = {
      userId: strategyRun.id.split('-')[0], // Extract userId from runId
      balance: initialBalance,
      initialBalance,
      positions: new Map(),
      trades: [],
      totalPnL: 0,
      startTime: now,
    };

    const state: PaperRunState = {
      runId: strategyRun.id,
      strategyId: strategyRun.strategyId,
      config: strategyConfig,
      account,
      startTime: now,
      lastKlineTime: 0,
      status: 'running',
    };

    this.runStates.set(strategyRun.id, state);
    this.strategyEngine.initializeRun(strategyRun, strategyConfig);
    this.riskEngine.initializeAccount(account.userId);

    return { success: true };
  }

  /**
   * Stop a paper trading run
   */
  stopRun(runId: string): { success: boolean; summary?: PaperTradingSummary } {
    const state = this.runStates.get(runId);
    if (!state) {
      return { success: false };
    }

    state.status = 'stopped';
    this.strategyEngine.cleanupRun(runId);

    const summary = this.generateSummary(state);
    this.runStates.delete(runId);

    return { success: true, summary };
  }

  /**
   * Pause a paper trading run
   */
  pauseRun(runId: string): boolean {
    const state = this.runStates.get(runId);
    if (!state || state.status !== 'running') return false;
    state.status = 'paused';
    return true;
  }

  /**
   * Resume a paused run
   */
  resumeRun(runId: string): boolean {
    const state = this.runStates.get(runId);
    if (!state || state.status !== 'paused') return false;
    state.status = 'running';
    return true;
  }


  /**
   * Process a new K-line
   */
  processKline(runId: string, kline: OHLCV): ProcessResult & { order?: OrderResult } {
    const state = this.runStates.get(runId);
    if (!state || state.status !== 'running') {
      return { signal: null, indicatorValues: {}, error: 'Run not active' };
    }

    state.lastKlineTime = kline.timestamp;

    // Update unrealized P&L for open positions
    this.updateUnrealizedPnL(state, kline.close);

    // Process through strategy engine
    const result = this.strategyEngine.processKline(runId, kline);

    if (result.signal) {
      // Validate through risk engine
      const riskResult = this.validateSignal(state, result.signal, kline.close);
      
      if (riskResult.allowed) {
        const order = this.executeSignal(state, result.signal, kline);
        return { ...result, order };
      } else {
        return { ...result, error: riskResult.reason };
      }
    }

    // Check stop loss / take profit
    this.checkRiskLimits(state, kline);

    return result;
  }

  /**
   * Validate signal through risk engine
   */
  private validateSignal(
    state: PaperRunState,
    signal: Signal,
    currentPrice: number
  ): { allowed: boolean; reason?: string } {
    const { account, config } = state;
    
    // Build mock order request
    const orderRequest: Partial<OrderRequest> = {
      userId: account.userId,
      side: signal.side,
      orderType: signal.orderType,
      amountIn: BigInt(Math.floor(this.calculateOrderSize(account, signal, currentPrice) * 1e18)),
    };

    // Build risk config from strategy
    const riskConfig: StrategyRiskConfig = {
      maxPositionPct: config.risk.maxPositionPct || 30,
      maxSingleTradePct: config.risk.maxSingleTradePct || 10,
      stopLossPct: config.risk.stopLossPct || 0,
      takeProfitPct: config.risk.takeProfitPct || 0,
      dailyLossLimitPct: config.risk.dailyLossLimitPct || 5,
      cooldownMinutes: config.risk.cooldownMinutes || 0,
    };

    // For paper trading, we use simplified risk context
    const riskContext = {
      userId: account.userId,
      currentPosition: null,
      dailyPnL: BigInt(Math.floor(account.totalPnL * 1e18)),
      dailyOrderCount: account.trades.length,
      tokenAuthorization: {
        token: '0x0' as `0x${string}`,
        allowance: BigInt(1e30),
        dailyLimit: BigInt(1e30),
        dailyUsed: 0n,
        remainingDailyLimit: BigInt(1e30),
        isRevoked: false,
      },
    };

    const result = this.riskEngine.validateOrder(
      orderRequest as OrderRequest,
      riskConfig,
      riskContext
    );

    return {
      allowed: result.allowed,
      reason: result.violations.map(v => v.message).join('; '),
    };
  }

  /**
   * Execute a signal (simulated)
   */
  private executeSignal(
    state: PaperRunState,
    signal: Signal,
    kline: OHLCV
  ): OrderResult {
    const { config } = state;
    const executionPrice = this.applySlippage(kline.close, signal.side);
    const symbol = config.symbol;

    if (signal.type === 'ENTRY') {
      return this.openPosition(state, signal, executionPrice, kline.timestamp);
    } else {
      return this.closePosition(state, symbol, executionPrice, kline.timestamp, signal.reason);
    }
  }

  /**
   * Open a new position
   */
  private openPosition(
    state: PaperRunState,
    signal: Signal,
    price: number,
    timestamp: number
  ): OrderResult {
    const { account, config } = state;
    const symbol = config.symbol;

    const orderSize = this.calculateOrderSize(account, signal, price);
    const quantity = orderSize / price;
    const fee = orderSize * (this.config.feeBps / 10000);

    if (orderSize + fee > account.balance) {
      return {
        orderId: '',
        clientOrderId: `paper-${timestamp}`,
        status: 'FAILED',
        error: 'Insufficient balance',
        timestamp,
      };
    }

    // Deduct from balance
    account.balance -= orderSize + fee;

    // Create position
    const position: PaperPosition = {
      symbol,
      side: signal.side === 'BUY' ? 'LONG' : 'SHORT',
      entryPrice: price,
      quantity,
      entryTime: timestamp,
      unrealizedPnL: 0,
    };

    account.positions.set(symbol, position);

    // Record trade
    account.trades.push({
      id: `trade-${account.trades.length + 1}`,
      symbol,
      side: signal.side,
      price,
      quantity,
      fee,
      pnl: 0,
      timestamp,
      reason: signal.reason,
    });

    return {
      orderId: `paper-${timestamp}`,
      clientOrderId: `paper-${timestamp}`,
      status: 'FILLED',
      amountIn: BigInt(Math.floor(orderSize * 1e18)),
      amountOut: BigInt(Math.floor(quantity * 1e18)),
      timestamp,
    };
  }

  /**
   * Close an existing position
   */
  private closePosition(
    state: PaperRunState,
    symbol: string,
    price: number,
    timestamp: number,
    reason: string
  ): OrderResult {
    const { account } = state;
    const position = account.positions.get(symbol);

    if (!position) {
      return {
        orderId: '',
        clientOrderId: `paper-${timestamp}`,
        status: 'FAILED',
        error: 'No position to close',
        timestamp,
      };
    }

    const exitValue = position.quantity * price;
    const fee = exitValue * (this.config.feeBps / 10000);

    // Calculate P&L
    let pnl: number;
    if (position.side === 'LONG') {
      pnl = (price - position.entryPrice) * position.quantity - fee;
    } else {
      pnl = (position.entryPrice - price) * position.quantity - fee;
    }

    // Update balance
    account.balance += exitValue - fee;
    account.totalPnL += pnl;

    // Record trade
    account.trades.push({
      id: `trade-${account.trades.length + 1}`,
      symbol,
      side: position.side === 'LONG' ? 'SELL' : 'BUY',
      price,
      quantity: position.quantity,
      fee,
      pnl,
      timestamp,
      reason,
    });

    // Remove position
    account.positions.delete(symbol);

    // Record in risk engine
    this.riskEngine.recordTrade(account.userId, BigInt(Math.floor(pnl * 1e18)));

    return {
      orderId: `paper-${timestamp}`,
      clientOrderId: `paper-${timestamp}`,
      status: 'FILLED',
      amountIn: BigInt(Math.floor(position.quantity * 1e18)),
      amountOut: BigInt(Math.floor(exitValue * 1e18)),
      timestamp,
    };
  }


  /**
   * Check stop loss and take profit
   */
  private checkRiskLimits(state: PaperRunState, kline: OHLCV): void {
    const { account, config } = state;
    const { risk } = config;

    for (const [symbol, position] of account.positions) {
      // Check stop loss
      if (risk.stopLossPct) {
        const stopPrice = position.side === 'LONG'
          ? position.entryPrice * (1 - risk.stopLossPct / 100)
          : position.entryPrice * (1 + risk.stopLossPct / 100);

        if (
          (position.side === 'LONG' && kline.low <= stopPrice) ||
          (position.side === 'SHORT' && kline.high >= stopPrice)
        ) {
          this.closePosition(
            state,
            symbol,
            stopPrice,
            kline.timestamp,
            `Stop loss at ${risk.stopLossPct}%`
          );
          
          // Record stop loss for cooldown
          this.riskEngine.recordTrade(account.userId, 0n, true);
          continue;
        }
      }

      // Check take profit
      if (risk.takeProfitPct) {
        const tpPrice = position.side === 'LONG'
          ? position.entryPrice * (1 + risk.takeProfitPct / 100)
          : position.entryPrice * (1 - risk.takeProfitPct / 100);

        if (
          (position.side === 'LONG' && kline.high >= tpPrice) ||
          (position.side === 'SHORT' && kline.low <= tpPrice)
        ) {
          this.closePosition(
            state,
            symbol,
            tpPrice,
            kline.timestamp,
            `Take profit at ${risk.takeProfitPct}%`
          );
        }
      }
    }
  }

  /**
   * Update unrealized P&L for all positions
   */
  private updateUnrealizedPnL(state: PaperRunState, currentPrice: number): void {
    for (const position of state.account.positions.values()) {
      if (position.side === 'LONG') {
        position.unrealizedPnL = (currentPrice - position.entryPrice) * position.quantity;
      } else {
        position.unrealizedPnL = (position.entryPrice - currentPrice) * position.quantity;
      }
    }
  }

  /**
   * Calculate order size based on signal
   */
  private calculateOrderSize(
    account: PaperAccount,
    signal: Signal,
    _price: number
  ): number {
    switch (signal.size.mode) {
      case 'PCT_BALANCE':
        return account.balance * ((signal.size.value || 10) / 100);
      case 'FIXED_AMOUNT':
        return signal.size.value || 100;
      case 'ALL_POSITION':
        return account.balance * 0.95;
      default:
        return account.balance * 0.1;
    }
  }

  /**
   * Apply slippage to price
   */
  private applySlippage(price: number, side: 'BUY' | 'SELL'): number {
    const slippage = price * (this.config.slippageBps / 10000);
    return side === 'BUY' ? price + slippage : price - slippage;
  }

  /**
   * Check if run has met minimum paper trading time
   */
  canGoLive(runId: string): { allowed: boolean; hoursRemaining?: number } {
    const state = this.runStates.get(runId);
    if (!state) {
      return { allowed: false };
    }

    const hoursRun = (Date.now() - state.startTime) / (1000 * 60 * 60);
    const hoursRemaining = this.config.minPaperHours - hoursRun;

    return {
      allowed: hoursRemaining <= 0,
      hoursRemaining: hoursRemaining > 0 ? hoursRemaining : undefined,
    };
  }

  /**
   * Get current account state
   */
  getAccountState(runId: string): PaperAccount | undefined {
    return this.runStates.get(runId)?.account;
  }

  /**
   * Get run status
   */
  getRunStatus(runId: string): PaperRunState | undefined {
    return this.runStates.get(runId);
  }

  /**
   * Generate trading summary
   */
  private generateSummary(state: PaperRunState): PaperTradingSummary {
    const { account, startTime } = state;
    const runDurationHours = (Date.now() - startTime) / (1000 * 60 * 60);

    const winningTrades = account.trades.filter(t => t.pnl > 0);
    const losingTrades = account.trades.filter(t => t.pnl < 0);

    const totalReturn = account.balance - account.initialBalance;
    const totalReturnPct = (totalReturn / account.initialBalance) * 100;

    return {
      runId: state.runId,
      strategyId: state.strategyId,
      runDurationHours,
      initialBalance: account.initialBalance,
      finalBalance: account.balance,
      totalReturn,
      totalReturnPct,
      totalTrades: account.trades.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: account.trades.length > 0 ? (winningTrades.length / account.trades.length) * 100 : 0,
      totalFees: account.trades.reduce((sum, t) => sum + t.fee, 0),
      canGoLive: runDurationHours >= this.config.minPaperHours,
    };
  }
}

export interface PaperTradingSummary {
  runId: string;
  strategyId: string;
  runDurationHours: number;
  initialBalance: number;
  finalBalance: number;
  totalReturn: number;
  totalReturnPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalFees: number;
  canGoLive: boolean;
}

// Singleton instance
let paperTradingEngineInstance: PaperTradingEngine | null = null;

export function getPaperTradingEngine(config?: Partial<PaperTradingConfig>): PaperTradingEngine {
  if (!paperTradingEngineInstance) {
    paperTradingEngineInstance = new PaperTradingEngine(config);
  }
  return paperTradingEngineInstance;
}

export function resetPaperTradingEngine(): void {
  paperTradingEngineInstance = null;
}
