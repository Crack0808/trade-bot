/**
 * Price Oracle Service Tests
 * 
 * 测试价格聚合、验证和异常检测功能
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { PriceOracle } from '../PriceOracle.js';
import type { TokenInfo, PriceSource } from '../../types/tradingview.js';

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

const mockUSDT: TokenInfo = {
  address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  symbol: 'USDT',
  name: 'Tether USD',
  decimals: 6,
  chainId: 1,
  verified: true,
};

describe('PriceOracle', () => {
  let priceOracle: PriceOracle;

  beforeEach(() => {
    priceOracle = new PriceOracle({
      minSources: 2,
      maxPriceDeviation: 0.1,
      confidenceThreshold: 0.6,
      timeoutMs: 3000,
    });
    vi.clearAllTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Basic Functionality', () => {
    it('should initialize with default DEX configurations', () => {
      const supportedDEXs = priceOracle.getSupportedDEXs();
      
      expect(supportedDEXs.length).toBeGreaterThan(0);
      expect(supportedDEXs.some(dex => dex.name.includes('Uniswap'))).toBe(true);
      expect(supportedDEXs.some(dex => dex.name.includes('SushiSwap'))).toBe(true);
    });

    it('should enable and disable DEXs', () => {
      const dexs = priceOracle.getSupportedDEXs();
      const firstDex = dexs[0];
      
      expect(firstDex.enabled).toBe(true);
      
      priceOracle.toggleDEX(firstDex.name, false);
      const updatedDexs = priceOracle.getSupportedDEXs();
      const updatedFirstDex = updatedDexs.find(d => d.name === firstDex.name);
      
      expect(updatedFirstDex?.enabled).toBe(false);
    });
  });

  describe('Price Fetching', () => {
    it('should fetch price for a token pair', async () => {
      const quote = await priceOracle.getPrice(mockWETH, mockUSDC);
      
      expect(quote).toBeDefined();
      expect(quote.price).toBeGreaterThan(0n);
      expect(quote.sources.length).toBeGreaterThan(0);
      expect(quote.confidence).toBeGreaterThan(0);
      expect(quote.timestamp).toBeGreaterThan(0);
    });

    it('should cache price results', async () => {
      const quote1 = await priceOracle.getPrice(mockWETH, mockUSDC);
      const quote2 = await priceOracle.getPrice(mockWETH, mockUSDC);
      
      // Second call should be faster due to caching
      expect(quote1.timestamp).toBe(quote2.timestamp);
      expect(quote1.price).toBe(quote2.price);
    });

    it('should fetch multiple prices in batch', async () => {
      const pairs = [
        { tokenIn: mockWETH, tokenOut: mockUSDC },
        { tokenIn: mockWETH, tokenOut: mockUSDT },
      ];
      
      const quotes = await priceOracle.getPrices(pairs);
      
      expect(quotes).toHaveLength(2);
      expect(quotes[0].price).toBeGreaterThan(0n);
      expect(quotes[1].price).toBeGreaterThan(0n);
    });
  });

  describe('Price Validation', () => {
    it('should validate valid price quotes', () => {
      const validQuote = {
        price: BigInt('2500000000000000000000'), // 2500 ETH
        decimals: 18,
        timestamp: Date.now(),
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('2500000000000000000000'),
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
          {
            name: 'Uniswap V3',
            price: BigInt('2505000000000000000000'),
            liquidity: BigInt('2000000000000000000000000'),
            weight: 0.4,
          },
        ],
        confidence: 0.8,
      };

      const validation = priceOracle.validatePrice(validQuote);
      
      expect(validation.isValid).toBe(true);
      expect(validation.anomalies).toHaveLength(0);
    });

    it('should detect insufficient sources', () => {
      const invalidQuote = {
        price: BigInt('2500000000000000000000'),
        decimals: 18,
        timestamp: Date.now(),
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('2500000000000000000000'),
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
        ],
        confidence: 0.8,
      };

      const validation = priceOracle.validatePrice(invalidQuote);
      
      expect(validation.isValid).toBe(false);
      expect(validation.anomalies.some(a => a.includes('Insufficient sources'))).toBe(true);
    });

    it('should detect low confidence', () => {
      const lowConfidenceQuote = {
        price: BigInt('2500000000000000000000'),
        decimals: 18,
        timestamp: Date.now(),
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('2500000000000000000000'),
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
          {
            name: 'SushiSwap',
            price: BigInt('2505000000000000000000'),
            liquidity: BigInt('500000000000000000000000'),
            weight: 0.2,
          },
        ],
        confidence: 0.3, // Low confidence
      };

      const validation = priceOracle.validatePrice(lowConfidenceQuote);
      
      expect(validation.isValid).toBe(false);
      expect(validation.anomalies.some(a => a.includes('Low confidence'))).toBe(true);
    });

    it('should detect high price deviation', () => {
      const highDeviationQuote = {
        price: BigInt('2500000000000000000000'),
        decimals: 18,
        timestamp: Date.now(),
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('2500000000000000000000'), // 2500
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
          {
            name: 'SushiSwap',
            price: BigInt('3000000000000000000000'), // 3000 - 20% deviation
            liquidity: BigInt('500000000000000000000000'),
            weight: 0.2,
          },
        ],
        confidence: 0.8,
      };

      const validation = priceOracle.validatePrice(highDeviationQuote);
      
      expect(validation.isValid).toBe(false);
      expect(validation.anomalies.some(a => a.includes('High price deviation'))).toBe(true);
      expect(validation.alternativePrice).toBeDefined();
    });

    it('should detect stale data', () => {
      const staleQuote = {
        price: BigInt('2500000000000000000000'),
        decimals: 18,
        timestamp: Date.now() - 10 * 60 * 1000, // 10 minutes ago
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('2500000000000000000000'),
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
          {
            name: 'SushiSwap',
            price: BigInt('2505000000000000000000'),
            liquidity: BigInt('500000000000000000000000'),
            weight: 0.2,
          },
        ],
        confidence: 0.8,
      };

      const validation = priceOracle.validatePrice(staleQuote);
      
      expect(validation.isValid).toBe(false);
      expect(validation.anomalies.some(a => a.includes('Stale data'))).toBe(true);
    });

    it('should detect invalid price values', () => {
      const invalidPriceQuote = {
        price: BigInt('0'), // Zero price
        decimals: 18,
        timestamp: Date.now(),
        sources: [
          {
            name: 'Uniswap V2',
            price: BigInt('0'),
            liquidity: BigInt('1000000000000000000000000'),
            weight: 0.3,
          },
          {
            name: 'SushiSwap',
            price: BigInt('0'),
            liquidity: BigInt('500000000000000000000000'),
            weight: 0.2,
          },
        ],
        confidence: 0.8,
      };

      const validation = priceOracle.validatePrice(invalidPriceQuote);
      
      expect(validation.isValid).toBe(false);
      expect(validation.anomalies.some(a => a.includes('Invalid price'))).toBe(true);
    });
  });

  describe('Cache Management', () => {
    it('should provide cache statistics', () => {
      const stats = priceOracle.getCacheStats();
      
      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('ttl');
      expect(stats).toHaveProperty('enabledDEXs');
      expect(stats).toHaveProperty('totalDEXs');
      expect(typeof stats.size).toBe('number');
      expect(typeof stats.ttl).toBe('number');
    });

    it('should cleanup expired cache entries', async () => {
      // Get initial cache size
      const initialStats = priceOracle.getCacheStats();
      
      // Fetch a price to populate cache
      await priceOracle.getPrice(mockWETH, mockUSDC);
      
      const afterFetchStats = priceOracle.getCacheStats();
      expect(afterFetchStats.size).toBeGreaterThan(initialStats.size);
      
      // Manually trigger cleanup
      priceOracle.cleanup();
      
      // Cache should still contain recent entries
      const afterCleanupStats = priceOracle.getCacheStats();
      expect(afterCleanupStats.size).toBe(afterFetchStats.size);
    });
  });

  describe('Error Handling', () => {
    it('should handle DEX query failures gracefully', async () => {
      // Disable all DEXs to simulate failure
      const dexs = priceOracle.getSupportedDEXs();
      dexs.forEach(dex => priceOracle.toggleDEX(dex.name, false));
      
      await expect(priceOracle.getPrice(mockWETH, mockUSDC))
        .rejects.toThrow('Insufficient price sources');
    });

    it('should handle partial DEX failures', async () => {
      // This test relies on the mock implementation
      // In a real scenario, some DEXs might fail while others succeed
      const quote = await priceOracle.getPrice(mockWETH, mockUSDC);
      
      // Should still get a quote even if some sources fail
      expect(quote).toBeDefined();
      expect(quote.price).toBeGreaterThan(0n);
    });
  });

  describe('Property-Based Tests', () => {
    it('should maintain price consistency across multiple calls', async () => {
      const calls = 5;
      const quotes = await Promise.all(
        Array(calls).fill(null).map(() => priceOracle.getPrice(mockWETH, mockUSDC))
      );
      
      // All quotes should be identical due to caching
      const firstQuote = quotes[0];
      quotes.forEach(quote => {
        expect(quote.price).toBe(firstQuote.price);
        expect(quote.timestamp).toBe(firstQuote.timestamp);
      });
    });

    it('should provide reasonable confidence scores', async () => {
      const quote = await priceOracle.getPrice(mockWETH, mockUSDC);
      
      expect(quote.confidence).toBeGreaterThan(0);
      expect(quote.confidence).toBeLessThanOrEqual(1);
      
      // With multiple sources, confidence should be reasonable
      if (quote.sources.length >= 2) {
        expect(quote.confidence).toBeGreaterThan(0.3);
      }
    });

    it('should handle different token pairs consistently', async () => {
      const pairs = [
        { tokenIn: mockWETH, tokenOut: mockUSDC },
        { tokenIn: mockUSDC, tokenOut: mockWETH },
        { tokenIn: mockWETH, tokenOut: mockUSDT },
      ];
      
      const quotes = await Promise.all(
        pairs.map(pair => priceOracle.getPrice(pair.tokenIn, pair.tokenOut))
      );
      
      // All quotes should be valid
      quotes.forEach(quote => {
        expect(quote.price).toBeGreaterThan(0n);
        expect(quote.sources.length).toBeGreaterThan(0);
        expect(quote.confidence).toBeGreaterThan(0);
      });
      
      // Inverse relationship should hold approximately
      const ethToUsdcPrice = Number(quotes[0].price) / 1e18;
      const usdcToEthPrice = Number(quotes[1].price) / 1e18;
      const inverseProduct = ethToUsdcPrice * usdcToEthPrice;
      
      // Should be approximately 1 (allowing for some deviation due to different sources)
      expect(inverseProduct).toBeGreaterThan(0.8);
      expect(inverseProduct).toBeLessThan(1.2);
    });
  });
});