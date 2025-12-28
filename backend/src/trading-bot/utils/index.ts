/**
 * Trading Bot Utilities
 */

import { v4 as uuidv4 } from 'uuid';

// Re-export error utilities
export * from './errors.js';

/**
 * Generate a unique client order ID
 */
export function generateClientOrderId(prefix: string = 'ORD'): string {
  const timestamp = Date.now().toString(36);
  const random = uuidv4().split('-')[0];
  return `${prefix}_${timestamp}_${random}`.toUpperCase();
}

/**
 * Convert timeframe string to milliseconds
 */
export function timeframeToMs(timeframe: string): number {
  const map: Record<string, number> = {
    '1m': 60 * 1000,
    '5m': 5 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '4h': 4 * 60 * 60 * 1000,
    '1d': 24 * 60 * 60 * 1000,
  };
  return map[timeframe] || 60 * 1000;
}

/**
 * Round timestamp to timeframe boundary
 */
export function roundToTimeframe(timestamp: number, timeframe: string): number {
  const ms = timeframeToMs(timeframe);
  return Math.floor(timestamp / ms) * ms;
}

/**
 * Calculate percentage
 */
export function calculatePct(value: bigint, total: bigint): number {
  if (total === 0n) return 0;
  return Number((value * 10000n) / total) / 100;
}

/**
 * Apply percentage to amount
 */
export function applyPct(amount: bigint, pct: number): bigint {
  return (amount * BigInt(Math.floor(pct * 100))) / 10000n;
}

/**
 * Format bigint to decimal string
 */
export function formatUnits(value: bigint, decimals: number): string {
  const divisor = 10n ** BigInt(decimals);
  const intPart = value / divisor;
  const fracPart = value % divisor;
  const fracStr = fracPart.toString().padStart(decimals, '0');
  return `${intPart}.${fracStr}`;
}

/**
 * Parse decimal string to bigint
 */
export function parseUnits(value: string, decimals: number): bigint {
  const [intPart, fracPart = ''] = value.split('.');
  const paddedFrac = fracPart.padEnd(decimals, '0').slice(0, decimals);
  return BigInt(intPart + paddedFrac);
}

/**
 * Sleep utility
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (i < maxRetries - 1) {
        const delay = baseDelayMs * Math.pow(2, i);
        await sleep(delay);
      }
    }
  }
  
  throw lastError;
}
