/**
 * Strategy Engine - Core strategy execution logic
 * 
 * Manages strategy lifecycle, processes K-lines, and generates trading signals
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import type {
  StrategyConfig,
  StrategyStatus,
  StrategyRun,
  Signal,
  IndicatorResults,
  OHLCV,
  EvalContext,
} from '../types/index.js';
import { getDSLInterpreter } from './DSLInterpreter.js';
import {
  calculateMA,
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBOLL,
  calculateATR,
  calculateOBV,
} from './IndicatorCalculator.js';
import { getStrategyConfigValidator } from './StrategyConfigValidator.js';

// Valid status transitions
const STATUS_TRANSITIONS: Record<StrategyStatus, StrategyStatus[]> = {
  draft: ['backtest', 'paper'],  // Allow direct transition to paper for testing
  backtest: ['draft', 'paper'],
  paper: ['backtest', 'live', 'paused', 'stopped'],
  live: ['paused', 'stopped'],
  paused: ['live', 'stopped'],
  stopped: ['draft'],
};

export interface StrategyEngineConfig {
  maxConcurrentStrategies?: number;
  signalCooldownMs?: number;
}

export interface ProcessResult {
  signal: Signal | null;
  indicatorValues: IndicatorResults;
  error?: string;
}

/**
 * Strategy Engine - Processes market data and generates signals
 */
export class StrategyEngine {
  private config: StrategyEngineConfig;
  private dslInterpreter = getDSLInterpreter();
  private configValidator = getStrategyConfigValidator();
  
  // Runtime state per strategy run
  private runStates: Map<string, StrategyRunState> = new Map();

  constructor(config: StrategyEngineConfig = {}) {
    this.config = {
      maxConcurrentStrategies: config.maxConcurrentStrategies ?? 50,
      signalCooldownMs: config.signalCooldownMs ?? 1000,
    };
  }

  /**
   * Load and validate a strategy configuration
   */
  loadStrategy(config: StrategyConfig): { valid: boolean; errors: string[] } {
    const result = this.configValidator.validate(config);
    return {
      valid: result.valid,
      errors: result.errors.map(e => `${e.path}: ${e.message}`),
    };
  }

  /**
   * Validate status transition
   */
  canTransition(from: StrategyStatus, to: StrategyStatus): boolean {
    return STATUS_TRANSITIONS[from]?.includes(to) ?? false;
  }

  /**
   * Get valid next statuses for a strategy
   */
  getValidTransitions(status: StrategyStatus): StrategyStatus[] {
    return STATUS_TRANSITIONS[status] ?? [];
  }

  /**
   * Initialize a strategy run
   */
  initializeRun(strategyRun: StrategyRun, config: StrategyConfig): void {
    const state: StrategyRunState = {
      runId: strategyRun.id,
      config,
      klineHistory: [],
      previousIndicators: null,
      previousPrice: null,
      lastSignalTime: 0,
      position: null,
    };
    this.runStates.set(strategyRun.id, state);
  }

  /**
   * Clean up a strategy run
   */
  cleanupRun(runId: string): void {
    this.runStates.delete(runId);
  }


  /**
   * Process a new K-line and generate signals
   */
  processKline(runId: string, kline: OHLCV): ProcessResult {
    const state = this.runStates.get(runId);
    if (!state) {
      return {
        signal: null,
        indicatorValues: {},
        error: `Strategy run ${runId} not initialized`,
      };
    }

    try {
      // Add kline to history
      state.klineHistory.push(kline);
      
      // Limit history size (keep last 500 candles)
      if (state.klineHistory.length > 500) {
        state.klineHistory = state.klineHistory.slice(-500);
      }

      // Calculate indicators
      const indicatorValues = this.calculateIndicators(state);

      // Build evaluation context
      const context = this.buildEvalContext(state, kline, indicatorValues);

      // Check for signals
      const signal = this.evaluateConditions(state, context, indicatorValues);

      // Update previous values for next iteration
      state.previousIndicators = { ...indicatorValues };
      state.previousPrice = {
        open: kline.open,
        high: kline.high,
        low: kline.low,
        close: kline.close,
        volume: kline.volume,
      };

      return { signal, indicatorValues };
    } catch (error) {
      return {
        signal: null,
        indicatorValues: {},
        error: (error as Error).message,
      };
    }
  }

  /**
   * Calculate all indicators defined in strategy config
   */
  private calculateIndicators(state: StrategyRunState): IndicatorResults {
    const results: IndicatorResults = {};
    const { config, klineHistory } = state;

    // Extract price arrays
    const closes = klineHistory.map(k => k.close);
    const highs = klineHistory.map(k => k.high);
    const lows = klineHistory.map(k => k.low);
    const volumes = klineHistory.map(k => k.volume);

    for (const [name, indicatorConfig] of Object.entries(config.indicators)) {
      const source = this.getSourceArray(indicatorConfig.source || 'close', {
        closes, highs, lows, volumes,
      });

      switch (indicatorConfig.type) {
        case 'MA':
          results[name] = calculateMA(
            source,
            indicatorConfig.period!
          ).slice(-1)[0] ?? null;
          break;

        case 'EMA':
          results[name] = calculateEMA(
            source,
            indicatorConfig.period!
          ).slice(-1)[0] ?? null;
          break;

        case 'RSI':
          results[name] = calculateRSI(
            source,
            indicatorConfig.period!
          ).slice(-1)[0] ?? null;
          break;

        case 'MACD': {
          const macd = calculateMACD(
            source,
            indicatorConfig.fastPeriod!,
            indicatorConfig.slowPeriod!,
            indicatorConfig.signalPeriod!
          );
          const lastIdx = macd.macd.length - 1;
          results[`${name}_macd`] = macd.macd[lastIdx] ?? null;
          results[`${name}_signal`] = macd.signal[lastIdx] ?? null;
          results[`${name}_histogram`] = macd.histogram[lastIdx] ?? null;
          results[name] = macd.macd[lastIdx] ?? null; // Default to MACD line
          break;
        }

        case 'BOLL': {
          const boll = calculateBOLL(
            source,
            indicatorConfig.period!,
            indicatorConfig.stdDev ?? 2
          );
          const lastIdx = boll.middle.length - 1;
          results[`${name}_upper`] = boll.upper[lastIdx] ?? null;
          results[`${name}_middle`] = boll.middle[lastIdx] ?? null;
          results[`${name}_lower`] = boll.lower[lastIdx] ?? null;
          results[name] = boll.middle[lastIdx] ?? null; // Default to middle band
          break;
        }

        case 'ATR':
          results[name] = calculateATR(
            klineHistory,
            indicatorConfig.period!
          ).slice(-1)[0] ?? null;
          break;

        case 'VOLUME_MA':
          results[name] = calculateMA(
            volumes,
            indicatorConfig.period!
          ).slice(-1)[0] ?? null;
          break;

        case 'OBV':
          results[name] = calculateOBV(klineHistory).slice(-1)[0] ?? null;
          break;
      }
    }

    return results;
  }

  private getSourceArray(
    source: string,
    data: { closes: number[]; highs: number[]; lows: number[]; volumes: number[] }
  ): number[] {
    switch (source) {
      case 'high': return data.highs;
      case 'low': return data.lows;
      case 'volume': return data.volumes;
      case 'close':
      default: return data.closes;
    }
  }


  /**
   * Build evaluation context for DSL interpreter
   */
  private buildEvalContext(
    state: StrategyRunState,
    kline: OHLCV,
    indicators: IndicatorResults
  ): EvalContext {
    const { klineHistory, previousIndicators, previousPrice } = state;

    return {
      indicators,
      previousIndicators: previousIndicators ?? undefined,
      price: {
        open: kline.open,
        high: kline.high,
        low: kline.low,
        close: kline.close,
        volume: kline.volume,
      },
      previousPrice: previousPrice ?? undefined,
      history: {
        high: klineHistory.map(k => k.high),
        low: klineHistory.map(k => k.low),
        close: klineHistory.map(k => k.close),
      },
    };
  }

  /**
   * Evaluate entry and exit conditions
   */
  private evaluateConditions(
    state: StrategyRunState,
    context: EvalContext,
    indicatorValues: IndicatorResults
  ): Signal | null {
    const { config, lastSignalTime, position } = state;
    const now = Date.now();

    // Check cooldown
    if (now - lastSignalTime < this.config.signalCooldownMs!) {
      return null;
    }

    try {
      // If no position, check entry condition
      if (!position) {
        const entryAst = this.dslInterpreter.parse(config.entry.when);
        const shouldEnter = this.dslInterpreter.evaluate(entryAst, context);

        if (shouldEnter) {
          state.lastSignalTime = now;
          state.position = {
            side: config.entry.action.side,
            entryTime: now,
          };

          return {
            strategyId: '', // Will be filled by caller
            strategyRunId: state.runId,
            type: 'ENTRY',
            side: config.entry.action.side,
            orderType: config.entry.action.orderType,
            size: config.entry.action.size,
            price: config.entry.action.limitPrice,
            reason: `Entry condition met: ${config.entry.when}`,
            indicatorValues,
            timestamp: now,
          };
        }
      } else {
        // Check exit conditions
        for (const exit of config.exit) {
          const exitAst = this.dslInterpreter.parse(exit.when);
          const shouldExit = this.dslInterpreter.evaluate(exitAst, context);

          if (shouldExit) {
            state.lastSignalTime = now;
            state.position = null;

            return {
              strategyId: '',
              strategyRunId: state.runId,
              type: 'EXIT',
              side: exit.action.side,
              orderType: exit.action.orderType,
              size: exit.action.size,
              price: exit.action.limitPrice,
              reason: `Exit condition met: ${exit.when}`,
              indicatorValues,
              timestamp: now,
            };
          }
        }
      }
    } catch (error) {
      console.error('Error evaluating conditions:', error);
    }

    return null;
  }

  /**
   * Get current position for a strategy run
   */
  getPosition(runId: string): PositionState | null {
    return this.runStates.get(runId)?.position ?? null;
  }

  /**
   * Manually set position (for recovery or testing)
   */
  setPosition(runId: string, position: PositionState | null): void {
    const state = this.runStates.get(runId);
    if (state) {
      state.position = position;
    }
  }

  /**
   * Get strategy run state (for debugging/monitoring)
   */
  getRunState(runId: string): StrategyRunState | undefined {
    return this.runStates.get(runId);
  }

  /**
   * Get number of active strategy runs
   */
  getActiveRunCount(): number {
    return this.runStates.size;
  }
}

/**
 * Internal state for a running strategy
 */
interface StrategyRunState {
  runId: string;
  config: StrategyConfig;
  klineHistory: OHLCV[];
  previousIndicators: IndicatorResults | null;
  previousPrice: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  } | null;
  lastSignalTime: number;
  position: PositionState | null;
}

interface PositionState {
  side: 'BUY' | 'SELL';
  entryTime: number;
  entryPrice?: number;
  quantity?: number;
}

// Singleton instance
let strategyEngineInstance: StrategyEngine | null = null;

export function getStrategyEngine(config?: StrategyEngineConfig): StrategyEngine {
  if (!strategyEngineInstance) {
    strategyEngineInstance = new StrategyEngine(config);
  }
  return strategyEngineInstance;
}

export function resetStrategyEngine(): void {
  strategyEngineInstance = null;
}
