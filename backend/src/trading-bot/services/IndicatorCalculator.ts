/**
 * Indicator Calculator - Technical analysis indicators
 * 
 * Implements: MA, EMA, RSI, MACD, BOLL, ATR, VOLUME_MA, OBV
 * Property 4: Indicator Calculation Consistency - Same input produces same output
 * Property 5: Indicator Null on Insufficient Data
 */

import type { 
  IndicatorType, 
  IndicatorConfig, 
  IndicatorResults,
  OHLCV,
  StrategyConfig 
} from '../types/index.js';

export interface IIndicatorCalculator {
  calculate(type: IndicatorType, data: number[], params: IndicatorConfig): (number | null)[];
  calculateAll(config: StrategyConfig, klines: OHLCV[]): IndicatorResults;
}

/**
 * Simple Moving Average
 */
export function calculateMA(data: number[], period: number): (number | null)[] {
  if (data.length < period) {
    return new Array(data.length).fill(null);
  }

  const result: (number | null)[] = new Array(period - 1).fill(null);
  
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j];
    }
    result.push(sum / period);
  }

  return result;
}

/**
 * Exponential Moving Average
 */
export function calculateEMA(data: number[], period: number): (number | null)[] {
  if (data.length < period) {
    return new Array(data.length).fill(null);
  }

  const result: (number | null)[] = [];
  const multiplier = 2 / (period + 1);

  // First EMA is SMA
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i];
    result.push(null);
  }
  result[period - 1] = sum / period;

  // Calculate EMA for remaining data
  for (let i = period; i < data.length; i++) {
    const prevEma = result[i - 1];
    if (prevEma === null) continue;
    const ema = (data[i] - prevEma) * multiplier + prevEma;
    result.push(ema);
  }

  return result;
}

/**
 * Relative Strength Index
 */
export function calculateRSI(data: number[], period: number = 14): (number | null)[] {
  if (data.length < period + 1) {
    return new Array(data.length).fill(null);
  }

  const result: (number | null)[] = new Array(period).fill(null);
  const gains: number[] = [];
  const losses: number[] = [];

  // Calculate price changes
  for (let i = 1; i < data.length; i++) {
    const change = data[i] - data[i - 1];
    gains.push(change > 0 ? change : 0);
    losses.push(change < 0 ? -change : 0);
  }

  // First average gain/loss
  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;

  // First RSI
  if (avgLoss === 0) {
    result.push(100);
  } else {
    const rs = avgGain / avgLoss;
    result.push(100 - (100 / (1 + rs)));
  }

  // Calculate remaining RSI values using smoothed averages
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;

    if (avgLoss === 0) {
      result.push(100);
    } else {
      const rs = avgGain / avgLoss;
      result.push(100 - (100 / (1 + rs)));
    }
  }

  return result;
}

/**
 * MACD (Moving Average Convergence Divergence)
 */
export function calculateMACD(
  data: number[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): { macd: (number | null)[]; signal: (number | null)[]; histogram: (number | null)[] } {
  const minPeriod = slowPeriod + signalPeriod - 1;
  
  if (data.length < minPeriod) {
    const nullArray = new Array(data.length).fill(null);
    return { macd: nullArray, signal: nullArray, histogram: nullArray };
  }

  const fastEMA = calculateEMA(data, fastPeriod);
  const slowEMA = calculateEMA(data, slowPeriod);

  // MACD line = Fast EMA - Slow EMA
  const macdLine: (number | null)[] = [];
  for (let i = 0; i < data.length; i++) {
    if (fastEMA[i] === null || slowEMA[i] === null) {
      macdLine.push(null);
    } else {
      macdLine.push(fastEMA[i]! - slowEMA[i]!);
    }
  }

  // Signal line = EMA of MACD line
  const validMacd = macdLine.filter(v => v !== null) as number[];
  const signalEMA = calculateEMA(validMacd, signalPeriod);
  
  // Align signal with MACD
  const signal: (number | null)[] = new Array(slowPeriod - 1).fill(null);
  signal.push(...signalEMA);

  // Histogram = MACD - Signal
  const histogram: (number | null)[] = [];
  for (let i = 0; i < data.length; i++) {
    if (macdLine[i] === null || signal[i] === null) {
      histogram.push(null);
    } else {
      histogram.push(macdLine[i]! - signal[i]!);
    }
  }

  return { macd: macdLine, signal, histogram };
}

/**
 * Bollinger Bands
 */
export function calculateBOLL(
  data: number[],
  period: number = 20,
  stdDev: number = 2
): { upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[] } {
  if (data.length < period) {
    const nullArray = new Array(data.length).fill(null);
    return { upper: nullArray, middle: nullArray, lower: nullArray };
  }

  const middle = calculateMA(data, period);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];

  for (let i = 0; i < data.length; i++) {
    if (middle[i] === null) {
      upper.push(null);
      lower.push(null);
    } else {
      // Calculate standard deviation
      const slice = data.slice(Math.max(0, i - period + 1), i + 1);
      const mean = middle[i]!;
      const variance = slice.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / slice.length;
      const std = Math.sqrt(variance);

      upper.push(mean + stdDev * std);
      lower.push(mean - stdDev * std);
    }
  }

  return { upper, middle, lower };
}

/**
 * Average True Range
 */
export function calculateATR(klines: OHLCV[], period: number = 14): (number | null)[] {
  if (klines.length < period + 1) {
    return new Array(klines.length).fill(null);
  }

  const trueRanges: number[] = [];

  // First TR is just high - low
  trueRanges.push(klines[0].high - klines[0].low);

  // Calculate True Range for remaining candles
  for (let i = 1; i < klines.length; i++) {
    const high = klines[i].high;
    const low = klines[i].low;
    const prevClose = klines[i - 1].close;

    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trueRanges.push(tr);
  }

  // ATR is EMA of True Range
  return calculateEMA(trueRanges, period);
}

/**
 * Volume Moving Average
 */
export function calculateVolumeMA(klines: OHLCV[], period: number = 20): (number | null)[] {
  const volumes = klines.map(k => k.volume);
  return calculateMA(volumes, period);
}

/**
 * On-Balance Volume
 */
export function calculateOBV(klines: OHLCV[]): number[] {
  if (klines.length === 0) return [];

  const result: number[] = [klines[0].volume];

  for (let i = 1; i < klines.length; i++) {
    const prevOBV = result[i - 1];
    const currentClose = klines[i].close;
    const prevClose = klines[i - 1].close;
    const volume = klines[i].volume;

    if (currentClose > prevClose) {
      result.push(prevOBV + volume);
    } else if (currentClose < prevClose) {
      result.push(prevOBV - volume);
    } else {
      result.push(prevOBV);
    }
  }

  return result;
}

/**
 * Highest value over N periods
 */
export function calculateHighest(data: number[], period: number): (number | null)[] {
  if (data.length < period) {
    return new Array(data.length).fill(null);
  }

  const result: (number | null)[] = new Array(period - 1).fill(null);

  for (let i = period - 1; i < data.length; i++) {
    let highest = data[i];
    for (let j = 1; j < period; j++) {
      highest = Math.max(highest, data[i - j]);
    }
    result.push(highest);
  }

  return result;
}

/**
 * Lowest value over N periods
 */
export function calculateLowest(data: number[], period: number): (number | null)[] {
  if (data.length < period) {
    return new Array(data.length).fill(null);
  }

  const result: (number | null)[] = new Array(period - 1).fill(null);

  for (let i = period - 1; i < data.length; i++) {
    let lowest = data[i];
    for (let j = 1; j < period; j++) {
      lowest = Math.min(lowest, data[i - j]);
    }
    result.push(lowest);
  }

  return result;
}

/**
 * Main Indicator Calculator class
 */
export class IndicatorCalculator implements IIndicatorCalculator {
  /**
   * Calculate a single indicator
   */
  calculate(type: IndicatorType, data: number[], params: IndicatorConfig): (number | null)[] {
    const period = params.period || 14;

    switch (type) {
      case 'MA':
        return calculateMA(data, period);
      case 'EMA':
        return calculateEMA(data, period);
      case 'RSI':
        return calculateRSI(data, period);
      case 'VOLUME_MA':
        return calculateMA(data, period);
      default:
        throw new Error(`Unsupported indicator type for simple calculation: ${type}`);
    }
  }

  /**
   * Calculate all indicators for a strategy
   */
  calculateAll(config: StrategyConfig, klines: OHLCV[]): IndicatorResults {
    const results: IndicatorResults = {};

    if (klines.length === 0) {
      return results;
    }

    // Extract price data
    const priceData: Record<string, number[]> = {
      open: klines.map(k => k.open),
      high: klines.map(k => k.high),
      low: klines.map(k => k.low),
      close: klines.map(k => k.close),
      volume: klines.map(k => k.volume),
    };

    // Calculate each indicator
    for (const [name, indicatorConfig] of Object.entries(config.indicators)) {
      const source = indicatorConfig.source || 'close';
      const data = priceData[source];
      const period = indicatorConfig.period || 14;

      switch (indicatorConfig.type) {
        case 'MA':
          const maValues = calculateMA(data, period);
          results[name] = maValues[maValues.length - 1] ?? null;
          break;

        case 'EMA':
          const emaValues = calculateEMA(data, period);
          results[name] = emaValues[emaValues.length - 1] ?? null;
          break;

        case 'RSI':
          const rsiValues = calculateRSI(data, period);
          results[name] = rsiValues[rsiValues.length - 1] ?? null;
          break;

        case 'MACD':
          const macdResult = calculateMACD(
            data,
            indicatorConfig.fastPeriod || 12,
            indicatorConfig.slowPeriod || 26,
            indicatorConfig.signalPeriod || 9
          );
          results[`${name}_macd`] = macdResult.macd[macdResult.macd.length - 1] ?? null;
          results[`${name}_signal`] = macdResult.signal[macdResult.signal.length - 1] ?? null;
          results[`${name}_histogram`] = macdResult.histogram[macdResult.histogram.length - 1] ?? null;
          // Also store main value
          results[name] = macdResult.macd[macdResult.macd.length - 1] ?? null;
          break;

        case 'BOLL':
          const bollResult = calculateBOLL(data, period, indicatorConfig.stdDev || 2);
          results[`${name}_upper`] = bollResult.upper[bollResult.upper.length - 1] ?? null;
          results[`${name}_middle`] = bollResult.middle[bollResult.middle.length - 1] ?? null;
          results[`${name}_lower`] = bollResult.lower[bollResult.lower.length - 1] ?? null;
          // Main value is middle band
          results[name] = bollResult.middle[bollResult.middle.length - 1] ?? null;
          break;

        case 'ATR':
          const atrValues = calculateATR(klines, period);
          results[name] = atrValues[atrValues.length - 1] ?? null;
          break;

        case 'VOLUME_MA':
          const volMaValues = calculateVolumeMA(klines, period);
          results[name] = volMaValues[volMaValues.length - 1] ?? null;
          break;

        case 'OBV':
          const obvValues = calculateOBV(klines);
          results[name] = obvValues[obvValues.length - 1] ?? null;
          break;

        default:
          console.warn(`Unknown indicator type: ${indicatorConfig.type}`);
      }
    }

    return results;
  }

  /**
   * Calculate indicator series (all values, not just latest)
   */
  calculateSeries(
    type: IndicatorType,
    klines: OHLCV[],
    params: IndicatorConfig
  ): (number | null)[] {
    const source = params.source || 'close';
    const period = params.period || 14;

    const priceData: Record<string, number[]> = {
      open: klines.map(k => k.open),
      high: klines.map(k => k.high),
      low: klines.map(k => k.low),
      close: klines.map(k => k.close),
      volume: klines.map(k => k.volume),
    };

    const data = priceData[source];

    switch (type) {
      case 'MA':
        return calculateMA(data, period);
      case 'EMA':
        return calculateEMA(data, period);
      case 'RSI':
        return calculateRSI(data, period);
      case 'ATR':
        return calculateATR(klines, period);
      case 'VOLUME_MA':
        return calculateVolumeMA(klines, period);
      case 'OBV':
        return calculateOBV(klines);
      default:
        throw new Error(`Use specific methods for complex indicators: ${type}`);
    }
  }
}

// Singleton instance
let indicatorCalculatorInstance: IndicatorCalculator | null = null;

export function getIndicatorCalculator(): IndicatorCalculator {
  if (!indicatorCalculatorInstance) {
    indicatorCalculatorInstance = new IndicatorCalculator();
  }
  return indicatorCalculatorInstance;
}
