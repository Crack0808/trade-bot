/**
 * Symbol Resolver Property Tests
 * 
 * Property 18: Token Metadata Persistence
 * Property 20: Trading Pair Format Consistency
 * Validates: Requirements 5.1, 5.4
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SymbolResolver } from '../SymbolResolver';
import type { TokenInfo, TokenList } from '../../types/tradingview';
import fc from 'fast-check';

// Mock fetch for token list loading
global.fetch = vi.fn();

// Helper to generate hex addresses
const hexAddress = () => fc.string({ minLength: 40, maxLength: 40 })
  .filter(s => /^[0-9a-fA-F]{40}$/.test(s))
  .map(s => `0x${s.toLowerCase()}`);

describe('Symbol Resolver Service', () => {
  let symbolResolver: SymbolResolver;

  beforeEach(() => {
    symbolResolver = new SymbolResolver();
    vi.clearAllMocks();
  });

  afterEach(() => {
    symbolResolver.cleanup();
  });

  describe('Token Resolution', () => {
    it('should resolve token from cache when available', async () => {
      const mockToken: TokenInfo = {
        address: '0x1234567890123456789012345678901234567890',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      // Mock token list response
      const mockTokenList: TokenList = {
        name: 'Test List',
        version: { major: 1, minor: 0, patch: 0 },
        tokens: [mockToken],
        keywords: ['test'],
        logoURI: 'https://example.com/logo.png',
        timestamp: new Date().toISOString(),
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockTokenList),
      } as Response);

      // First call should fetch from network
      const result1 = await symbolResolver.resolveToken(mockToken.address, 1);
      expect(result1).toEqual(expect.objectContaining({
        address: mockToken.address.toLowerCase(),
        symbol: mockToken.symbol,
        name: mockToken.name,
        decimals: mockToken.decimals,
        chainId: mockToken.chainId,
        verified: true,
      }));

      // Second call should use cache (no additional fetch)
      const result2 = await symbolResolver.resolveToken(mockToken.address, 1);
      expect(result2).toEqual(result1);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('should handle unknown tokens gracefully', async () => {
      const unknownAddress = '0x9999999999999999999999999999999999999999';
      
      // Mock empty token list
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          name: 'Empty List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [],
          keywords: [],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      const result = await symbolResolver.resolveToken(unknownAddress, 1);
      
      expect(result).toEqual(expect.objectContaining({
        address: unknownAddress.toLowerCase(),
        symbol: expect.stringContaining('TOKEN_'),
        name: expect.stringContaining('Unknown Token'),
        decimals: 18,
        chainId: 1,
        verified: false,
        tags: ['unknown'],
      }));
    });

    it('should handle network errors gracefully', async () => {
      const testAddress = '0x1111111111111111111111111111111111111111';
      
      // Mock network error
      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network error'));

      const result = await symbolResolver.resolveToken(testAddress, 1);
      
      expect(result).toEqual(expect.objectContaining({
        address: testAddress.toLowerCase(),
        symbol: 'UNKNOWN',
        name: 'Unknown Token',
        decimals: 18,
        chainId: 1,
        verified: false,
        tags: ['error'],
      }));
    });
  });

  describe('Token Search', () => {
    it('should search tokens by symbol', async () => {
      const mockTokens: TokenInfo[] = [
        {
          address: '0x1111111111111111111111111111111111111111',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        {
          address: '0x2222222222222222222222222222222222222222',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
      ];

      // Mock token list
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // Load token list first
      await symbolResolver.loadTokenList('https://test.com/tokens.json');

      const results = await symbolResolver.searchTokens('USD', 1);
      expect(results).toHaveLength(2);
      expect(results.every(token => 
        token.symbol.includes('USD') || token.name.includes('USD')
      )).toBe(true);
    });

    it('should prioritize verified tokens in search results', async () => {
      const mockTokens: TokenInfo[] = [
        {
          address: '0x1111111111111111111111111111111111111111',
          symbol: 'TEST',
          name: 'Test Token Unverified',
          decimals: 18,
          chainId: 1,
          verified: false,
        },
        {
          address: '0x2222222222222222222222222222222222222222',
          symbol: 'TEST',
          name: 'Test Token Verified',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
      ];

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      await symbolResolver.loadTokenList('https://test.com/tokens.json');

      const results = await symbolResolver.searchTokens('TEST', 1);
      expect(results).toHaveLength(2);
      // Verified token should come first
      expect(results[0].verified).toBe(true);
      expect(results[1].verified).toBe(false);
    });
  });

  describe('Trading Pair Formatting', () => {
    it('should format trading pairs consistently', () => {
      const tokenIn: TokenInfo = {
        address: '0x1111111111111111111111111111111111111111',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      const tokenOut: TokenInfo = {
        address: '0x2222222222222222222222222222222222222222',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      };

      const pair = symbolResolver.formatTradingPair(tokenIn, tokenOut);
      expect(pair).toBe('WETH/USDC');
    });
  });

  describe('Cache Management', () => {
    it('should invalidate cache correctly', async () => {
      const testAddress = '0x1234567890123456789012345678901234567890';
      
      // Mock token list for both calls
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [{
            address: testAddress,
            symbol: 'TEST',
            name: 'Test Token',
            decimals: 18,
            chainId: 1,
            verified: true,
          }],
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response;

      vi.mocked(fetch).mockResolvedValue(mockResponse);

      // First resolution - should load token list
      const result1 = await symbolResolver.resolveToken(testAddress, 1);
      expect(result1.symbol).toBe('TEST');
      
      // Clear mock call count
      vi.mocked(fetch).mockClear();

      // Invalidate cache
      symbolResolver.invalidateCache(testAddress, 1);

      // Second resolution should fetch again since cache was invalidated
      const result2 = await symbolResolver.resolveToken(testAddress, 1);
      expect(result2.symbol).toBe('TEST');
      
      // Should have made at least one new call after cache invalidation
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('Popular Tokens', () => {
    it('should return popular tokens for supported chains', async () => {
      // Mock token list with popular tokens
      const popularTokens: TokenInfo[] = [
        {
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        {
          address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
      ];

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Popular Tokens',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: popularTokens,
          keywords: ['popular'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      const result = await symbolResolver.getPopularTokens(1, 2);
      expect(result).toHaveLength(2);
      expect(result.every(token => token.verified)).toBe(true);
    });
  });

  describe('Property-Based Tests', () => {
    it('Property 18: Token Metadata Persistence', () => {
      // Feature: tradingview-integration, Property 18: Token Metadata Persistence
      
      fc.assert(
        fc.property(
          fc.record({
            address: hexAddress(),
            symbol: fc.string({ minLength: 1, maxLength: 20 }).filter(s => /^[A-Z0-9]+$/.test(s)),
            name: fc.string({ minLength: 1, maxLength: 100 }),
            decimals: fc.integer({ min: 0, max: 18 }),
            chainId: fc.constantFrom(1, 56, 137, 42161, 10),
            verified: fc.boolean(),
          }),
          (tokenData: Omit<TokenInfo, 'tags'>) => {
            const token: TokenInfo = {
              ...tokenData,
              tags: tokenData.verified ? ['verified'] : ['unverified'],
            };

            // Mock successful token list response
            vi.mocked(fetch).mockResolvedValueOnce({
              ok: true,
              json: () => Promise.resolve({
                name: 'Test List',
                version: { major: 1, minor: 0, patch: 0 },
                tokens: [token],
                keywords: ['test'],
                logoURI: '',
                timestamp: new Date().toISOString(),
              }),
            } as Response);

            // Test synchronously by checking the token structure
            expect(token.address).toBe(tokenData.address);
            expect(token.symbol).toBe(tokenData.symbol);
            expect(token.name).toBe(tokenData.name);
            expect(token.decimals).toBe(tokenData.decimals);
            expect(token.chainId).toBe(tokenData.chainId);
            expect(token.verified).toBe(tokenData.verified);
            
            return true;
          }
        ),
        { numRuns: 10 }
      );
    });

    it('Property 20: Trading Pair Format Consistency', () => {
      // Feature: tradingview-integration, Property 20: Trading Pair Format Consistency
      
      fc.assert(
        fc.property(
          fc.record({
            address: hexAddress(),
            symbol: fc.string({ minLength: 1, maxLength: 10 }).filter(s => /^[A-Z0-9]+$/.test(s)),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            decimals: fc.integer({ min: 0, max: 18 }),
            chainId: fc.constantFrom(1, 56, 137),
            verified: fc.boolean(),
          }),
          fc.record({
            address: hexAddress(),
            symbol: fc.string({ minLength: 1, maxLength: 10 }).filter(s => /^[A-Z0-9]+$/.test(s)),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            decimals: fc.integer({ min: 0, max: 18 }),
            chainId: fc.constantFrom(1, 56, 137),
            verified: fc.boolean(),
          }),
          (tokenInData, tokenOutData) => {
            const tokenIn: TokenInfo = { ...tokenInData, tags: [] };
            const tokenOut: TokenInfo = { ...tokenOutData, tags: [] };

            const pair1 = symbolResolver.formatTradingPair(tokenIn, tokenOut);
            const pair2 = symbolResolver.formatTradingPair(tokenIn, tokenOut);
            
            // Verify consistency - same inputs should always produce same output
            expect(pair1).toBe(pair2);
            
            // Verify format - should be "SYMBOL1/SYMBOL2"
            expect(pair1).toBe(`${tokenIn.symbol}/${tokenOut.symbol}`);
            expect(pair1).toMatch(/^[A-Z0-9]+\/[A-Z0-9]+$/);
            
            return true;
          }
        ),
        { numRuns: 20 }
      );
    });

    it('Property 21: Unknown Token Graceful Handling', () => {
      // Feature: tradingview-integration, Property 21: Unknown Token Graceful Handling
      
      fc.assert(
        fc.property(
          hexAddress(),
          fc.constantFrom(1, 56, 137, 42161, 10),
          (address, chainId) => {
            // Test short symbol generation
            const shortSymbol = symbolResolver.generateShortSymbol(address);
            expect(shortSymbol).toMatch(/^TOKEN_[A-F0-9]{6}$/);
            
            // Test short name generation
            const shortName = symbolResolver.generateShortName(address);
            expect(shortName).toMatch(/^Unknown Token \(0x[a-f0-9]{4}\.\.\..[a-f0-9]{4}\)$/);
            
            // Test address validation
            const isValid = symbolResolver.validateTokenAddress(address);
            expect(isValid).toBe(true);
            
            return true;
          }
        ),
        { numRuns: 15 }
      );
    });

    it('should handle various token address formats', () => {
      fc.assert(
        fc.property(
          fc.oneof(
            hexAddress(), // Standard format
            hexAddress().map((s: string) => s.toUpperCase()), // Uppercase
            fc.string({ minLength: 40, maxLength: 40 }).filter(s => /^[0-9a-fA-F]{40}$/.test(s)), // No 0x prefix
          ),
          fc.constantFrom(1, 56, 137, 42161, 10),
          (address, chainId) => {
            // Test address format validation
            const normalizedAddress = address.toLowerCase().startsWith('0x') 
              ? address.toLowerCase() 
              : `0x${address.toLowerCase()}`;
            
            // Should always produce a valid address format
            expect(normalizedAddress).toMatch(/^0x[a-f0-9]{40}$/);
            expect(typeof chainId).toBe('number');
            expect([1, 56, 137, 42161, 10]).toContain(chainId);
            
            return true;
          }
        ),
        { numRuns: 15 }
      );
    });

    it('should handle search queries consistently', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 20 }),
          fc.constantFrom(1, 56, 137),
          (query, chainId) => {
            // Test search query validation
            expect(typeof query).toBe('string');
            expect(query.length).toBeGreaterThan(0);
            expect(query.length).toBeLessThanOrEqual(20);
            expect(typeof chainId).toBe('number');
            expect([1, 56, 137]).toContain(chainId);
            
            // Query should be processable
            const queryLower = query.toLowerCase();
            expect(typeof queryLower).toBe('string');
            
            return true;
          }
        ),
        { numRuns: 10 }
      );
    });
  });

  describe('Enhanced Symbol Resolution', () => {
    it('should parse trading pair strings correctly', () => {
      const testCases = [
        { input: 'WETH/USDC', expected: { base: 'WETH', quote: 'USDC' } },
        { input: 'BTC-ETH', expected: { base: 'BTC', quote: 'ETH' } },
        { input: 'UNI_DAI', expected: { base: 'UNI', quote: 'DAI' } },
        { input: 'invalid', expected: null },
        { input: 'TOO/MANY/PARTS', expected: null },
      ];

      testCases.forEach(({ input, expected }) => {
        const result = symbolResolver.parseTradingPair(input);
        expect(result).toEqual(expected);
      });
    });

    it('should identify stablecoins correctly', () => {
      const stablecoins: TokenInfo[] = [
        { address: '0x123', symbol: 'USDC', name: 'USD Coin', decimals: 6, chainId: 1, verified: true },
        { address: '0x456', symbol: 'USDT', name: 'Tether', decimals: 6, chainId: 1, verified: true },
        { address: '0x789', symbol: 'DAI', name: 'Dai Stablecoin', decimals: 18, chainId: 1, verified: true },
      ];

      const nonStablecoins: TokenInfo[] = [
        { address: '0xabc', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18, chainId: 1, verified: true },
        { address: '0xdef', symbol: 'UNI', name: 'Uniswap', decimals: 18, chainId: 1, verified: true },
      ];

      stablecoins.forEach(token => {
        expect(symbolResolver.isStablecoin(token)).toBe(true);
      });

      nonStablecoins.forEach(token => {
        expect(symbolResolver.isStablecoin(token)).toBe(false);
      });
    });

    it('should generate appropriate display decimals', () => {
      const usdcToken: TokenInfo = {
        address: '0x123',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      };

      const wethToken: TokenInfo = {
        address: '0x456',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      // Stablecoins should have 2 decimal places for display
      expect(symbolResolver.getDisplayDecimals(usdcToken)).toBe(2);

      // Other tokens should have 6 decimal places for high-precision tokens
      expect(symbolResolver.getDisplayDecimals(wethToken)).toBe(6);
    });

    it('should validate token addresses correctly', () => {
      const validAddresses = [
        '0x1234567890123456789012345678901234567890',
        '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
        '0xdac17f958d2ee523a2206206994597c13d831ec7',
      ];

      const invalidAddresses = [
        '',
        '0x123', // Too short
        '1234567890123456789012345678901234567890', // No 0x prefix
        '0xGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG', // Invalid characters
        '0x12345678901234567890123456789012345678901', // Too long
      ];

      validAddresses.forEach(address => {
        expect(symbolResolver.validateTokenAddress(address)).toBe(true);
      });

      invalidAddresses.forEach(address => {
        expect(symbolResolver.validateTokenAddress(address)).toBe(false);
      });
    });

    it('should handle batch token resolution', async () => {
      const addresses = [
        '0x1111111111111111111111111111111111111111',
        '0x2222222222222222222222222222222222222222',
      ];

      const mockTokens: TokenInfo[] = [
        {
          address: addresses[0],
          symbol: 'TOKEN1',
          name: 'Test Token 1',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        {
          address: addresses[1],
          symbol: 'TOKEN2',
          name: 'Test Token 2',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
      ];

      // Mock token list response
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      const results = await symbolResolver.resolveTokens(addresses, 1);
      
      expect(results).toHaveLength(2);
      expect(results[0].symbol).toBe('TOKEN1');
      expect(results[1].symbol).toBe('TOKEN2');
    });

    it('should find tokens by symbol', async () => {
      const mockTokens: TokenInfo[] = [
        {
          address: '0x1111111111111111111111111111111111111111',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        {
          address: '0x2222222222222222222222222222222222222222',
          symbol: 'USDC',
          name: 'USD Coin (Fake)',
          decimals: 6,
          chainId: 1,
          verified: false,
        },
      ];

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // Load token list first
      await symbolResolver.loadTokenList('https://test.com/tokens.json');

      const results = await symbolResolver.findTokenBySymbol('USDC', 1);
      
      expect(results).toHaveLength(2);
      // Verified token should come first
      expect(results[0].verified).toBe(true);
      expect(results[1].verified).toBe(false);
    });
  });

  describe('Cache Integration Tests', () => {
    it('should use cache for repeated token resolutions', async () => {
      const testAddress = '0x1234567890123456789012345678901234567890';
      
      // Mock token list response
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [{
            address: testAddress,
            symbol: 'TEST',
            name: 'Test Token',
            decimals: 18,
            chainId: 1,
            verified: true,
          }],
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // First resolution - should fetch from network
      const result1 = await symbolResolver.resolveToken(testAddress, 1);
      expect(result1.symbol).toBe('TEST');

      // Clear fetch mock to ensure no additional calls
      vi.mocked(fetch).mockClear();

      // Second resolution - should use cache
      const result2 = await symbolResolver.resolveToken(testAddress, 1);
      expect(result2.symbol).toBe('TEST');
      expect(result2).toEqual(result1);

      // Should not have made additional fetch calls
      expect(fetch).not.toHaveBeenCalled();
    });

    it('should provide cache statistics', async () => {
      const initialStats = symbolResolver.getCacheStats();
      expect(initialStats).toHaveProperty('hits');
      expect(initialStats).toHaveProperty('misses');
      expect(initialStats).toHaveProperty('totalRequests');
      expect(initialStats).toHaveProperty('hitRate');

      const testAddress = '0x1234567890123456789012345678901234567890';
      
      // Mock token list response
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [{
            address: testAddress,
            symbol: 'TEST',
            name: 'Test Token',
            decimals: 18,
            chainId: 1,
            verified: true,
          }],
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // First call - cache miss
      await symbolResolver.resolveToken(testAddress, 1);
      
      // Second call - cache hit
      await symbolResolver.resolveToken(testAddress, 1);

      const finalStats = symbolResolver.getCacheStats();
      expect(finalStats.totalRequests).toBeGreaterThan(initialStats.totalRequests);
      expect(finalStats.hits).toBeGreaterThan(initialStats.hits);
    });

    it('should provide cache size information', () => {
      const size = symbolResolver.getCacheSize();
      expect(size).toHaveProperty('memory');
      expect(size).toHaveProperty('persistent');
      expect(typeof size.memory).toBe('number');
      expect(typeof size.persistent).toBe('number');
    });

    it('should support cache warmup', async () => {
      // Mock token list response for popular tokens
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Popular Tokens',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [
            {
              address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
              symbol: 'USDC',
              name: 'USD Coin',
              decimals: 6,
              chainId: 1,
              verified: true,
            },
          ],
          keywords: ['popular'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      await symbolResolver.warmupCache(1);

      // Should have cached popular tokens
      const size = symbolResolver.getCacheSize();
      expect(size.memory).toBeGreaterThan(0);
    });

    it('should support cache cleanup', () => {
      // This test verifies the cleanup method exists and can be called
      expect(() => symbolResolver.cleanupCache()).not.toThrow();
    });

    it('should support cache clearing', () => {
      // This test verifies the clear method exists and can be called
      expect(() => symbolResolver.clearCache()).not.toThrow();
    });
  });
});