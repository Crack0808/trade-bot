/**
 * K-line Aggregator - Aggregates price data into OHLCV candles
 */

import type { OHLCV, Address } from '../types/index.js';
import { timeframeToMs, roundToTimeframe } from '../utils/index.js';

export interface PriceTick {
  price: number;
  volume: number;
  timestamp: number;
}

export interface KlineAggregatorConfig {
  redisUrl?: string;
  maxKlinesPerPair?: number;
}

/**
 * Validates OHLCV data invariants
 * Property 2: OHLCV Data Invariant
 */
export function validateOHLCV(kline: OHLCV): boolean {
  // high >= max(open, close)
  if (kline.high < Math.max(kline.open, kline.close)) return false;
  
  // low <= min(open, close)
  if (kline.low > Math.min(kline.open, kline.close)) return false;
  
  // high >= low
  if (kline.high < kline.low) return false;
  
  // volume >= 0
  if (kline.volume < 0) return false;
  
  return true;
}

/**
 * Normalizes OHLCV data to ensure invariants hold
 */
export function normalizeOHLCV(kline: Partial<OHLCV> & { timestamp: number }): OHLCV {
  const open = kline.open ?? 0;
  const close = kline.close ?? open;
  const high = Math.max(kline.high ?? open, open, close);
  const low = Math.min(kline.low ?? open, open, close);
  const volume = Math.max(kline.volume ?? 0, 0);

  return {
    timestamp: kline.timestamp,
    open,
    high,
    low,
    close,
    volume,
  };
}

export class KlineAggregator {
  private maxKlinesPerPair: number;
  private currentCandles: Map<string, OHLCV>;
  private memoryStorage: Map<string, OHLCV[]>; // Use memory storage for demo

  constructor(cfg?: KlineAggregatorConfig) {
    this.maxKlinesPerPair = cfg?.maxKlinesPerPair || 1000;
    this.currentCandles = new Map();
    this.memoryStorage = new Map();
    console.log('KlineAggregator initialized with memory storage');
  }

  /**
   * Generate cache key for K-line data
   */
  private getCacheKey(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string
  ): string {
    return `klines:${chainId}:${tokenIn.toLowerCase()}:${tokenOut.toLowerCase()}:${timeframe}`;
  }

  /**
   * Process a new price tick and update K-line
   */
  async processTick(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string,
    tick: PriceTick
  ): Promise<OHLCV | null> {
    const candleKey = `${this.getCacheKey(tokenIn, tokenOut, chainId, timeframe)}:current`;
    const candleTimestamp = roundToTimeframe(tick.timestamp, timeframe);
    
    // Get or create current candle
    let currentCandle = this.currentCandles.get(candleKey);
    
    if (!currentCandle || currentCandle.timestamp !== candleTimestamp) {
      // Save previous candle if exists
      if (currentCandle && currentCandle.timestamp < candleTimestamp) {
        await this.saveKline(tokenIn, tokenOut, chainId, timeframe, currentCandle);
      }
      
      // Start new candle
      currentCandle = {
        timestamp: candleTimestamp,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: tick.volume,
      };
    } else {
      // Update existing candle
      currentCandle.high = Math.max(currentCandle.high, tick.price);
      currentCandle.low = Math.min(currentCandle.low, tick.price);
      currentCandle.close = tick.price;
      currentCandle.volume += tick.volume;
    }

    this.currentCandles.set(candleKey, currentCandle);
    
    // Return completed candle if we moved to a new period
    const previousTimestamp = roundToTimeframe(tick.timestamp - 1, timeframe);
    if (previousTimestamp < candleTimestamp) {
      return currentCandle;
    }
    
    return null;
  }

  /**
   * Save a completed K-line to storage
   */
  async saveKline(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string,
    kline: OHLCV
  ): Promise<void> {
    // Validate before saving
    if (!validateOHLCV(kline)) {
      console.warn('Invalid OHLCV data, normalizing:', kline);
      kline = normalizeOHLCV(kline);
    }

    const cacheKey = this.getCacheKey(tokenIn, tokenOut, chainId, timeframe);
    this.saveToMemory(cacheKey, kline);
  }

  private saveToMemory(cacheKey: string, kline: OHLCV): void {
    let klines = this.memoryStorage.get(cacheKey) || [];
    klines.push(kline);
    
    // Sort by timestamp and trim to max size
    klines.sort((a, b) => a.timestamp - b.timestamp);
    if (klines.length > this.maxKlinesPerPair) {
      klines = klines.slice(-this.maxKlinesPerPair);
    }
    
    this.memoryStorage.set(cacheKey, klines);
  }

  /**
   * Get K-lines from storage
   */
  async getKlines(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string,
    limit: number,
    startTime?: number,
    endTime?: number
  ): Promise<OHLCV[]> {
    const cacheKey = this.getCacheKey(tokenIn, tokenOut, chainId, timeframe);
    return this.getFromMemory(cacheKey, limit, startTime, endTime);
  }

  private getFromMemory(
    cacheKey: string, 
    limit: number, 
    startTime?: number, 
    endTime?: number
  ): OHLCV[] {
    let klines = this.memoryStorage.get(cacheKey) || [];
    
    // Filter by time range if specified
    if (startTime !== undefined && endTime !== undefined) {
      klines = klines.filter(k => k.timestamp >= startTime && k.timestamp <= endTime);
    }
    
    // Return latest N
    return klines.slice(-limit);
  }

  /**
   * Check for gaps in K-line data
   * Property 3: K-line Continuity
   */
  async findGaps(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string,
    startTime: number,
    endTime: number
  ): Promise<Array<{ start: number; end: number }>> {
    const klines = await this.getKlines(
      tokenIn,
      tokenOut,
      chainId,
      timeframe,
      10000,
      startTime,
      endTime
    );

    if (klines.length === 0) {
      return [{ start: startTime, end: endTime }];
    }

    const gaps: Array<{ start: number; end: number }> = [];
    const intervalMs = timeframeToMs(timeframe);

    // Check gap at start
    if (klines[0].timestamp > startTime + intervalMs) {
      gaps.push({ start: startTime, end: klines[0].timestamp - intervalMs });
    }

    // Check gaps between candles
    for (let i = 1; i < klines.length; i++) {
      const expectedTimestamp = klines[i - 1].timestamp + intervalMs;
      if (klines[i].timestamp > expectedTimestamp) {
        gaps.push({
          start: expectedTimestamp,
          end: klines[i].timestamp - intervalMs,
        });
      }
    }

    // Check gap at end
    const lastTimestamp = klines[klines.length - 1].timestamp;
    if (lastTimestamp + intervalMs < endTime) {
      gaps.push({ start: lastTimestamp + intervalMs, end: endTime });
    }

    return gaps;
  }

  /**
   * Backfill missing K-line data
   */
  async backfillGaps(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string,
    gaps: Array<{ start: number; end: number }>,
    fetchKlines: (start: number, end: number) => Promise<OHLCV[]>
  ): Promise<number> {
    let filledCount = 0;

    for (const gap of gaps) {
      try {
        const klines = await fetchKlines(gap.start, gap.end);
        
        for (const kline of klines) {
          await this.saveKline(tokenIn, tokenOut, chainId, timeframe, kline);
          filledCount++;
        }
      } catch (error) {
        console.error(`Failed to backfill gap ${gap.start}-${gap.end}:`, error);
      }
    }

    return filledCount;
  }

  /**
   * Verify K-line continuity (no gaps)
   */
  async verifyContinuity(
    tokenIn: Address,
    tokenOut: Address,
    chainId: number,
    timeframe: string
  ): Promise<boolean> {
    const klines = await this.getKlines(tokenIn, tokenOut, chainId, timeframe, 10000);
    
    if (klines.length < 2) return true;

    const intervalMs = timeframeToMs(timeframe);

    for (let i = 1; i < klines.length; i++) {
      const expectedTimestamp = klines[i - 1].timestamp + intervalMs;
      if (klines[i].timestamp !== expectedTimestamp) {
        return false;
      }
    }

    return true;
  }

  /**
   * Close connections
   */
  async close(): Promise<void> {
    // No connections to close in memory mode
    console.log('KlineAggregator closed');
  }
}

// Singleton instance
let klineAggregatorInstance: KlineAggregator | null = null;

export function getKlineAggregator(): KlineAggregator {
  if (!klineAggregatorInstance) {
    klineAggregatorInstance = new KlineAggregator();
  }
  return klineAggregatorInstance;
}
