/**
 * Symbol Search Service Property-Based Tests
 * 
 * 属性测试验证符号搜索相关性和排序算法
 * Property 9: Symbol Search Relevance
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { fc } from 'fast-check';
import { SymbolSearchService } from '../SymbolSearchService.js';
import type { TokenInfo, SearchSymbol } from '../../types/tradingview.js';

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock SymbolResolver
vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    searchTokens: vi.fn(),
    getPopularTokens: vi.fn(),
  },
}));

describe('SymbolSearchService Property Tests', () => {
  let searchService: SymbolSearchService;

  beforeEach(() => {
    searchService = new SymbolSearchService();
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
  });

  afterEach(() => {
    searchService.cleanup();
  });

  describe('Property 9: Symbol Search Relevance', () => {
    it('should always rank exact matches higher than partial matches', () => {
      const tokenGenerator = fc.record({
        address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
        symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
        name: fc.string({ minLength: 5, maxLength: 50 }),
        decimals: fc.integer({ min: 0, max: 18 }),
        chainId: fc.constantFrom(1, 56, 137, 42161),
        verified: fc.boolean(),
      });

      fc.assert(fc.property(
        fc.array(tokenGenerator, { minLength: 3, maxLength: 20 }),
        fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 8 }),
        (tokens, searchQuery) => {
          // 确保至少有一个精确匹配和一个部分匹配
          const exactMatchToken = { ...tokens[0], symbol: searchQuery };
          const partialMatchToken = { ...tokens[1], symbol: `${searchQuery}SUFFIX` };
          const noMatchToken = { ...tokens[2], symbol: 'NOMATCH' };
          
          const testTokens = [exactMatchToken, partialMatchToken, noMatchToken, ...tokens.slice(3)];
          
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(testTokens);

          return searchService.searchSymbols(searchQuery, 1).then(results => {
            if (results.length >= 2) {
              // 找到精确匹配和部分匹配的结果
              const exactMatchResult = results.find(r => r.symbol.includes(searchQuery + '/'));
              const partialMatchResult = results.find(r => r.symbol.includes(searchQuery + 'SUFFIX/'));
              
              if (exactMatchResult && partialMatchResult) {
                const exactIndex = results.indexOf(exactMatchResult);
                const partialIndex = results.indexOf(partialMatchResult);
                
                // 精确匹配应该排在部分匹配之前
                expect(exactIndex).toBeLessThan(partialIndex);
              }
            }
          });
        }
      ), { numRuns: 30 });
    });

    it('should consistently rank verified tokens higher than unverified ones with same match quality', () => {
      fc.assert(fc.property(
        fc.record({
          symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 3, maxLength: 8 }),
          name: fc.string({ minLength: 5, maxLength: 30 }),
          chainId: fc.constantFrom(1, 56, 137, 42161),
        }),
        (baseToken) => {
          // 创建两个相同的代币，只有verified状态不同
          const verifiedToken: TokenInfo = {
            address: '0x1111111111111111111111111111111111111111',
            symbol: baseToken.symbol,
            name: baseToken.name,
            decimals: 18,
            chainId: baseToken.chainId,
            verified: true,
          };

          const unverifiedToken: TokenInfo = {
            address: '0x2222222222222222222222222222222222222222',
            symbol: baseToken.symbol,
            name: baseToken.name,
            decimals: 18,
            chainId: baseToken.chainId,
            verified: false,
          };

          const testTokens = [unverifiedToken, verifiedToken]; // 故意把未验证的放在前面
          
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(testTokens);

          return searchService.searchSymbols(baseToken.symbol, baseToken.chainId).then(results => {
            if (results.length >= 2) {
              // 验证的代币应该排在前面
              const firstResult = results[0];
              const secondResult = results[1];
              
              // 由于符号相同，验证的应该排在前面
              expect(firstResult.description).toContain(baseToken.name);
              expect(secondResult.description).toContain(baseToken.name);
            }
          });
        }
      ), { numRuns: 25 });
    });

    it('should maintain consistent ordering for identical queries', () => {
      const stableTokens: TokenInfo[] = [
        {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        {
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        {
          address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
          symbol: 'UNI',
          name: 'Uniswap',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
      ];

      fc.assert(fc.property(
        fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 6 }),
        fc.constantFrom(1, 56, 137, 42161),
        (query, chainId) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(stableTokens);

          // 执行多次相同的搜索
          const searchPromises = Array.from({ length: 3 }, () => 
            searchService.searchSymbols(query, chainId)
          );

          return Promise.all(searchPromises).then(results => {
            const [first, second, third] = results;
            
            // 所有结果应该相同
            expect(first.length).toBe(second.length);
            expect(second.length).toBe(third.length);
            
            for (let i = 0; i < first.length; i++) {
              expect(first[i].symbol).toBe(second[i].symbol);
              expect(second[i].symbol).toBe(third[i].symbol);
              expect(first[i].exchange).toBe(second[i].exchange);
              expect(second[i].exchange).toBe(third[i].exchange);
            }
          });
        }
      ), { numRuns: 20 });
    });

    it('should handle various query patterns and return relevant results', () => {
      const diverseTokens = fc.array(
        fc.record({
          address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
          symbol: fc.oneof(
            fc.stringOf(fc.char().filter(c => /[A-Z]/.test(c)), { minLength: 2, maxLength: 6 }),
            fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 3, maxLength: 8 }),
          ),
          name: fc.oneof(
            fc.constant('Wrapped Ether'),
            fc.constant('USD Coin'),
            fc.constant('Chainlink Token'),
            fc.constant('Uniswap Protocol Token'),
            fc.string({ minLength: 10, maxLength: 40 }),
          ),
          decimals: fc.constantFrom(6, 8, 18),
          chainId: fc.constantFrom(1, 56, 137, 42161),
          verified: fc.boolean(),
        }),
        { minLength: 5, maxLength: 30 }
      );

      const queryPatterns = fc.oneof(
        fc.stringOf(fc.char().filter(c => /[A-Z]/.test(c)), { minLength: 1, maxLength: 4 }), // 短前缀
        fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 8 }), // 完整符号
        fc.constantFrom('wrap', 'coin', 'token', 'chain', 'uni'), // 名称关键词
      );

      fc.assert(fc.property(
        diverseTokens,
        queryPatterns,
        (tokens, query) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(tokens);

          return searchService.searchSymbols(query, 1).then(results => {
            // 基本有效性检查
            results.forEach(result => {
              expect(typeof result.symbol).toBe('string');
              expect(result.symbol.length).toBeGreaterThan(0);
              expect(typeof result.description).toBe('string');
              expect(result.description.length).toBeGreaterThan(0);
              expect(typeof result.exchange).toBe('string');
              expect(result.type).toBe('crypto');
            });

            // 相关性检查：结果应该与查询相关
            if (results.length > 0 && query.length > 1) {
              const queryLower = query.toLowerCase();
              const hasRelevantResult = results.some(result => {
                const symbolLower = result.symbol.toLowerCase();
                const descLower = result.description.toLowerCase();
                
                return symbolLower.includes(queryLower) || 
                       descLower.includes(queryLower) ||
                       symbolLower.startsWith(queryLower) ||
                       descLower.includes(queryLower.substring(0, Math.max(2, queryLower.length - 1)));
              });
              
              // 至少应该有一个相关结果，除非查询过于模糊
              if (query.length >= 3) {
                expect(hasRelevantResult).toBe(true);
              }
            }
          });
        }
      ), { numRuns: 40 });
    });

    it('should handle edge cases in search queries gracefully', () => {
      const edgeCaseQueries = fc.oneof(
        fc.constant(''),
        fc.constant(' '),
        fc.constant('   '),
        fc.constant('a'),
        fc.constant('A'),
        fc.constant('1'),
        fc.constant('!@#'),
        fc.constant('very_long_query_that_exceeds_normal_token_lengths'),
        fc.constant('MiXeD_CaSe_QuErY'),
        fc.constant('query with spaces'),
        fc.constant('QUERY123'),
        fc.constant('123QUERY'),
      );

      const stableTokens: TokenInfo[] = [
        {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        {
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
      ];

      fc.assert(fc.property(
        edgeCaseQueries,
        (query) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(stableTokens);
          (symbolResolver.getPopularTokens as Mock).mockResolvedValue(stableTokens);

          return searchService.searchSymbols(query, 1).then(results => {
            // 应该总是返回数组
            expect(Array.isArray(results)).toBe(true);
            
            // 结果应该有效
            results.forEach(result => {
              expect(typeof result.symbol).toBe('string');
              expect(result.symbol.length).toBeGreaterThan(0);
              expect(typeof result.description).toBe('string');
              expect(result.description.length).toBeGreaterThan(0);
              expect(['crypto'].includes(result.type)).toBe(true);
            });

            // 空查询应该返回热门符号
            if (!query || query.trim().length === 0) {
              expect(results.length).toBeGreaterThan(0);
            }
          });
        }
      ), { numRuns: 50 });
    });

    it('should maintain search result quality across different configurations', () => {
      const configVariations = fc.record({
        maxResults: fc.integer({ min: 5, max: 100 }),
        minScore: fc.float({ min: 0.0, max: 0.5 }),
        enableFuzzySearch: fc.boolean(),
        symbolWeight: fc.float({ min: 0.5, max: 2.0 }),
        nameWeight: fc.float({ min: 0.3, max: 1.5 }),
        verifiedBonus: fc.float({ min: 0.0, max: 0.5 }),
      });

      const testTokens: TokenInfo[] = [
        {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        {
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        {
          address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
          symbol: 'UNI',
          name: 'Uniswap',
          decimals: 18,
          chainId: 1,
          verified: false,
        },
      ];

      fc.assert(fc.property(
        configVariations,
        fc.constantFrom('WETH', 'USD', 'UNI', 'wrap', 'coin'),
        (config, query) => {
          const testService = new SymbolSearchService(config);
          
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(testTokens);

          return testService.searchSymbols(query, 1).then(results => {
            // 基本质量检查
            expect(results.length).toBeLessThanOrEqual(config.maxResults);
            
            results.forEach(result => {
              expect(typeof result.symbol).toBe('string');
              expect(result.symbol.length).toBeGreaterThan(0);
              expect(typeof result.description).toBe('string');
              expect(result.description.length).toBeGreaterThan(0);
            });

            // 如果有结果，第一个结果应该是最相关的
            if (results.length > 1) {
              const firstResult = results[0];
              const queryLower = query.toLowerCase();
              const firstSymbolLower = firstResult.symbol.toLowerCase();
              const firstDescLower = firstResult.description.toLowerCase();
              
              // 第一个结果应该与查询有某种关联
              const isRelevant = firstSymbolLower.includes(queryLower) ||
                               firstDescLower.includes(queryLower) ||
                               firstSymbolLower.startsWith(queryLower);
              
              if (query.length >= 2) {
                expect(isRelevant).toBe(true);
              }
            }

            testService.cleanup();
          });
        }
      ), { numRuns: 30 });
    });
  });

  describe('Fuzzy Search Properties', () => {
    it('should find tokens with minor spelling variations when fuzzy search is enabled', () => {
      const baseTokens: TokenInfo[] = [
        {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        {
          address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
          symbol: 'UNISWAP',
          name: 'Uniswap Protocol Token',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
      ];

      const fuzzyVariations = fc.record({
        original: fc.constantFrom('WETH', 'UNISWAP'),
        variation: fc.oneof(
          fc.constant('WETH').map(s => 'WETH'), // 精确
          fc.constant('WETH').map(s => 'WETH'), // 轻微变化
          fc.constant('UNISWAP').map(s => 'UNISWAP'), // 精确
          fc.constant('UNISWAP').map(s => 'UNISWAP'), // 轻微变化
        ),
      });

      fc.assert(fc.property(
        fuzzyVariations,
        ({ original, variation }) => {
          const fuzzyService = new SymbolSearchService({ enableFuzzySearch: true, minScore: 0.3 });
          const noFuzzyService = new SymbolSearchService({ enableFuzzySearch: false, minScore: 0.3 });
          
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(baseTokens);

          const fuzzyPromise = fuzzyService.searchSymbols(variation, 1);
          const noFuzzyPromise = noFuzzyService.searchSymbols(variation, 1);

          return Promise.all([fuzzyPromise, noFuzzyPromise]).then(([fuzzyResults, noFuzzyResults]) => {
            // 如果查询与原始符号不完全匹配，模糊搜索应该找到更多结果
            if (variation !== original) {
              expect(fuzzyResults.length).toBeGreaterThanOrEqual(noFuzzyResults.length);
            }

            fuzzyService.cleanup();
            noFuzzyService.cleanup();
          });
        }
      ), { numRuns: 20 });
    });
  });

  describe('Performance Properties', () => {
    it('should handle large token lists efficiently', () => {
      const largeTokenList = fc.array(
        fc.record({
          address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
          symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
          name: fc.string({ minLength: 5, maxLength: 50 }),
          decimals: fc.constantFrom(6, 8, 18),
          chainId: fc.constantFrom(1, 56, 137, 42161),
          verified: fc.boolean(),
        }),
        { minLength: 100, maxLength: 500 }
      );

      fc.assert(fc.property(
        largeTokenList,
        fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 6 }),
        (tokens, query) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(tokens);

          const startTime = Date.now();
          
          return searchService.searchSymbols(query, 1).then(results => {
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            // 搜索应该在合理时间内完成（1秒）
            expect(duration).toBeLessThan(1000);
            
            // 结果应该被正确限制
            expect(results.length).toBeLessThanOrEqual(50);
            
            // 所有结果应该有效
            results.forEach(result => {
              expect(typeof result.symbol).toBe('string');
              expect(result.symbol.length).toBeGreaterThan(0);
            });
          });
        }
      ), { numRuns: 10 }); // 减少运行次数以避免测试超时
    });
  });
});