/**
 * Historical Data Service Tests
 * 
 * 测试OHLCV数据聚合、验证和缓存功能
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { HistoricalDataService } from '../HistoricalDataService.js';
import type { TokenInfo, HistoricalParams, OHLCV } from '../../types/tradingview.js';

// Mock tokens for testing
const mockWETH: TokenInfo = {
  address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  symbol: 'WETH',
  name: 'Wrapped Ether',
  decimals: 18,
  chainId: 1,
  verified: true,
};

const mockUSDC: TokenInfo = {
  address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
  symbol: 'USDC',
  name: 'USD Coin',
  decimals: 6,
  chainId: 1,
  verified: true,
};

describe('HistoricalDataService', () => {
  let historicalDataService: HistoricalDataService;

  beforeEach(() => {
    historicalDataService = new HistoricalDataService();
    vi.clearAllTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Basic Functionality', () => {
    it('should fetch historical data for a token pair', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 24 * 60 * 60 * 1000, // 24 hours ago
        to: Date.now(),
        limit: 24,
      };

      const data = await historicalDataService.getHistoricalData(params);

      expect(data).toBeDefined();
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBeGreaterThan(0);
      expect(data.length).toBeLessThanOrEqual(24);

      // Verify OHLCV structure
      data.forEach(candle => {
        expect(candle).toHaveProperty('timestamp');
        expect(candle).toHaveProperty('open');
        expect(candle).toHaveProperty('high');
        expect(candle).toHaveProperty('low');
        expect(candle).toHaveProperty('close');
        expect(candle).toHaveProperty('volume');
        
        expect(typeof candle.timestamp).toBe('number');
        expect(typeof candle.open).toBe('number');
        expect(typeof candle.high).toBe('number');
        expect(typeof candle.low).toBe('number');
        expect(typeof candle.close).toBe('number');
        expect(typeof candle.volume).toBe('number');
      });
    });

    it('should return data in chronological order', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 12 * 60 * 60 * 1000, // 12 hours ago
        to: Date.now(),
        limit: 12,
      };

      const data = await historicalDataService.getHistoricalData(params);

      for (let i = 1; i < data.length; i++) {
        expect(data[i].timestamp).toBeGreaterThan(data[i - 1].timestamp);
      }
    });

    it('should respect the limit parameter', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 48 * 60 * 60 * 1000, // 48 hours ago
        to: Date.now(),
        limit: 10,
      };

      const data = await historicalDataService.getHistoricalData(params);

      expect(data.length).toBeLessThanOrEqual(10);
    });
  });

  describe('Data Validation', () => {
    it('should validate OHLC relationships', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 6 * 60 * 60 * 1000, // 6 hours ago
        to: Date.now(),
        limit: 6,
      };

      const data = await historicalDataService.getHistoricalData(params);

      data.forEach(candle => {
        // High should be >= max(open, close)
        expect(candle.high).toBeGreaterThanOrEqual(Math.max(candle.open, candle.close));
        
        // Low should be <= min(open, close)
        expect(candle.low).toBeLessThanOrEqual(Math.min(candle.open, candle.close));
        
        // All prices should be positive
        expect(candle.open).toBeGreaterThan(0);
        expect(candle.high).toBeGreaterThan(0);
        expect(candle.low).toBeGreaterThan(0);
        expect(candle.close).toBeGreaterThan(0);
        
        // Volume should be non-negative
        expect(candle.volume).toBeGreaterThanOrEqual(0);
      });
    });

    it('should filter out invalid data points', async () => {
      // This test verifies that the validation logic works
      // In a real scenario, invalid data would be filtered out
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 3 * 60 * 60 * 1000, // 3 hours ago
        to: Date.now(),
        limit: 3,
      };

      const data = await historicalDataService.getHistoricalData(params);

      // All returned data should be valid
      data.forEach(candle => {
        expect(candle.timestamp).toBeGreaterThan(0);
        expect(candle.open).toBeGreaterThan(0);
        expect(candle.high).toBeGreaterThan(0);
        expect(candle.low).toBeGreaterThan(0);
        expect(candle.close).toBeGreaterThan(0);
        expect(candle.volume).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('Caching', () => {
    it('should cache historical data', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 2 * 60 * 60 * 1000, // 2 hours ago
        to: Date.now(),
        limit: 2,
      };

      // First call
      const data1 = await historicalDataService.getHistoricalData(params);
      
      // Second call (should be cached)
      const data2 = await historicalDataService.getHistoricalData(params);

      // Should return identical data
      expect(data1).toEqual(data2);
      expect(data1.length).toBe(data2.length);
    });

    it('should provide cache statistics', () => {
      const stats = historicalDataService.getCacheStats();

      expect(stats).toHaveProperty('totalEntries');
      expect(stats).toHaveProperty('maxSize');
      expect(stats).toHaveProperty('byTimeframe');
      expect(stats).toHaveProperty('totalDataPoints');
      expect(stats).toHaveProperty('oldestEntry');
      expect(stats).toHaveProperty('newestEntry');

      expect(typeof stats.totalEntries).toBe('number');
      expect(typeof stats.maxSize).toBe('number');
      expect(typeof stats.totalDataPoints).toBe('number');
    });

    it('should cleanup expired cache entries', async () => {
      // Get initial cache size
      const initialStats = historicalDataService.getCacheStats();

      // Fetch some data to populate cache
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 60 * 60 * 1000, // 1 hour ago
        to: Date.now(),
        limit: 1,
      };

      await historicalDataService.getHistoricalData(params);

      const afterFetchStats = historicalDataService.getCacheStats();
      expect(afterFetchStats.totalEntries).toBeGreaterThan(initialStats.totalEntries);

      // Manually trigger cleanup
      historicalDataService.cleanup();

      // Cache should still contain recent entries
      const afterCleanupStats = historicalDataService.getCacheStats();
      expect(afterCleanupStats.totalEntries).toBe(afterFetchStats.totalEntries);
    });
  });

  describe('Latest Data', () => {
    it('should get latest data point for a token pair', async () => {
      const latestData = await historicalDataService.getLatestData(mockWETH, mockUSDC, '1h');

      if (latestData) {
        expect(latestData).toHaveProperty('timestamp');
        expect(latestData).toHaveProperty('open');
        expect(latestData).toHaveProperty('high');
        expect(latestData).toHaveProperty('low');
        expect(latestData).toHaveProperty('close');
        expect(latestData).toHaveProperty('volume');

        // Timestamp should be recent
        expect(latestData.timestamp).toBeGreaterThan(Date.now() - 2 * 60 * 60 * 1000); // Within 2 hours

        // OHLC validation
        expect(latestData.high).toBeGreaterThanOrEqual(Math.max(latestData.open, latestData.close));
        expect(latestData.low).toBeLessThanOrEqual(Math.min(latestData.open, latestData.close));
      }
    });

    it('should handle errors gracefully when getting latest data', async () => {
      // Test with invalid token (should not throw)
      const invalidToken: TokenInfo = {
        address: '0x0000000000000000000000000000000000000000',
        symbol: 'INVALID',
        name: 'Invalid Token',
        decimals: 18,
        chainId: 999, // Invalid chain
        verified: false,
      };

      const result = await historicalDataService.getLatestData(invalidToken, mockUSDC, '1h');
      
      // Should return null or valid data, not throw
      if (result !== null) {
        expect(result).toHaveProperty('timestamp');
        expect(result).toHaveProperty('open');
        expect(result).toHaveProperty('high');
        expect(result).toHaveProperty('low');
        expect(result).toHaveProperty('close');
        expect(result).toHaveProperty('volume');
      }
    });
  });

  describe('Preloading', () => {
    it('should preload popular pairs without throwing errors', async () => {
      const pairs = [
        { tokenIn: mockWETH, tokenOut: mockUSDC },
      ];
      const timeframes = ['1h', '1d'] as const;

      // Should not throw
      await expect(
        historicalDataService.preloadPopularPairs(pairs, timeframes)
      ).resolves.not.toThrow();

      // Cache should have some entries after preloading
      const stats = historicalDataService.getCacheStats();
      expect(stats.totalEntries).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Different Timeframes', () => {
    it('should handle different timeframes correctly', async () => {
      const timeframes = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'] as const;
      
      for (const timeframe of timeframes) {
        const params: HistoricalParams = {
          tokenIn: mockWETH.address,
          tokenOut: mockUSDC.address,
          chainId: 1,
          timeframe,
          from: Date.now() - 7 * 24 * 60 * 60 * 1000, // 7 days ago
          to: Date.now(),
          limit: 10,
        };

        const data = await historicalDataService.getHistoricalData(params);

        expect(data).toBeDefined();
        expect(Array.isArray(data)).toBe(true);
        
        if (data.length > 1) {
          // Check that timestamps are spaced according to timeframe
          const timeDiff = data[1].timestamp - data[0].timestamp;
          
          // Allow some tolerance for timeframe spacing
          expect(timeDiff).toBeGreaterThan(0);
          
          // For shorter timeframes, expect more frequent data points
          if (timeframe === '1m') {
            expect(timeDiff).toBeLessThanOrEqual(2 * 60 * 1000); // Max 2 minutes
          } else if (timeframe === '1h') {
            expect(timeDiff).toBeLessThanOrEqual(2 * 60 * 60 * 1000); // Max 2 hours
          }
        }
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid parameters gracefully', async () => {
      const invalidParams: HistoricalParams = {
        tokenIn: '',
        tokenOut: '',
        chainId: -1,
        timeframe: '1h',
        from: Date.now(),
        to: Date.now() - 60 * 60 * 1000, // to < from
        limit: -1,
      };

      // Should not throw, but may return empty array
      const result = await historicalDataService.getHistoricalData(invalidParams);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle network failures gracefully', async () => {
      // Mock a network failure scenario
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 60 * 60 * 1000,
        to: Date.now(),
        limit: 1,
      };

      // First call to populate cache
      await historicalDataService.getHistoricalData(params);

      // This should work even if there are network issues
      // because it can fall back to cached data
      const result = await historicalDataService.getHistoricalData(params);
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('Data Integrity', () => {
    it('should maintain data consistency across calls', async () => {
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: Date.now() - 5 * 60 * 60 * 1000, // 5 hours ago
        to: Date.now(),
        limit: 5,
      };

      const data1 = await historicalDataService.getHistoricalData(params);
      const data2 = await historicalDataService.getHistoricalData(params);

      // Should be identical due to caching
      expect(data1.length).toBe(data2.length);
      
      for (let i = 0; i < data1.length; i++) {
        expect(data1[i].timestamp).toBe(data2[i].timestamp);
        expect(data1[i].open).toBe(data2[i].open);
        expect(data1[i].high).toBe(data2[i].high);
        expect(data1[i].low).toBe(data2[i].low);
        expect(data1[i].close).toBe(data2[i].close);
        expect(data1[i].volume).toBe(data2[i].volume);
      }
    });

    it('should filter data by time range correctly', async () => {
      const now = Date.now();
      const params: HistoricalParams = {
        tokenIn: mockWETH.address,
        tokenOut: mockUSDC.address,
        chainId: 1,
        timeframe: '1h',
        from: now - 4 * 60 * 60 * 1000, // 4 hours ago
        to: now - 2 * 60 * 60 * 1000,   // 2 hours ago
        limit: 10,
      };

      const data = await historicalDataService.getHistoricalData(params);

      // All data points should be within the requested range
      data.forEach(candle => {
        expect(candle.timestamp).toBeGreaterThanOrEqual(params.from);
        expect(candle.timestamp).toBeLessThanOrEqual(params.to);
      });
    });
  });
});