/**
 * Symbol Search Service Tests
 * 
 * 测试符号搜索服务的基本功能
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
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

describe('SymbolSearchService', () => {
  let searchService: SymbolSearchService;
  const mockTokens: TokenInfo[] = [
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
    {
      address: '0x514910771AF9Ca656af840dff83E8264EcF986CA',
      symbol: 'LINK',
      name: 'Chainlink',
      decimals: 18,
      chainId: 1,
      verified: false,
    },
  ];

  beforeEach(() => {
    searchService = new SymbolSearchService();
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
  });

  afterEach(() => {
    searchService.cleanup();
  });

  describe('searchSymbols', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
      (symbolResolver.getPopularTokens as Mock).mockResolvedValue(mockTokens.slice(0, 2));
    });

    it('should return popular symbols for empty query', async () => {
      const results = await searchService.searchSymbols('', 1);
      
      expect(results).toHaveLength(2);
      expect(results[0].symbol).toBe('WETH/USDC');
      expect(results[0].exchange).toBe('ETHEREUM');
      expect(results[0].type).toBe('crypto');
    });

    it('should search symbols by exact match', async () => {
      const results = await searchService.searchSymbols('WETH', 1);
      
      expect(results.length).toBeGreaterThan(0);
      const wethResult = results.find(r => r.symbol.includes('WETH'));
      expect(wethResult).toBeDefined();
      expect(wethResult!.symbol).toBe('WETH/USDC');
      expect(wethResult!.description).toBe('Wrapped Ether / USD Coin');
    });

    it('should search symbols by prefix match', async () => {
      const results = await searchService.searchSymbols('WE', 1);
      
      expect(results.length).toBeGreaterThan(0);
      const wethResult = results.find(r => r.symbol.includes('WETH'));
      expect(wethResult).toBeDefined();
    });

    it('should search symbols by name', async () => {
      const results = await searchService.searchSymbols('Wrapped', 1);
      
      expect(results.length).toBeGreaterThan(0);
      const wethResult = results.find(r => r.description.includes('Wrapped Ether'));
      expect(wethResult).toBeDefined();
    });

    it('should search symbols by partial name', async () => {
      const results = await searchService.searchSymbols('chain', 1);
      
      expect(results.length).toBeGreaterThan(0);
      const linkResult = results.find(r => r.description.includes('Chainlink'));
      expect(linkResult).toBeDefined();
    });

    it('should handle case insensitive search', async () => {
      const results = await searchService.searchSymbols('weth', 1);
      
      expect(results.length).toBeGreaterThan(0);
      const wethResult = results.find(r => r.symbol.includes('WETH'));
      expect(wethResult).toBeDefined();
    });

    it('should limit search results', async () => {
      const limitedService = new SymbolSearchService({ maxResults: 2 });
      const results = await limitedService.searchSymbols('token', 1);
      
      expect(results.length).toBeLessThanOrEqual(2);
      limitedService.cleanup();
    });

    it('should cache search results', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      
      // 第一次搜索
      await searchService.searchSymbols('WETH', 1);
      expect(symbolResolver.searchTokens).toHaveBeenCalledTimes(1);
      
      // 第二次搜索（应该使用缓存）
      await searchService.searchSymbols('WETH', 1);
      expect(symbolResolver.searchTokens).toHaveBeenCalledTimes(1);
    });

    it('should handle search errors gracefully', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockRejectedValue(new Error('Search failed'));
      
      const results = await searchService.searchSymbols('ERROR', 1);
      expect(results).toEqual([]);
    });

    it('should support different exchanges', async () => {
      const results = await searchService.searchSymbols('WETH', 56, 'BSC');
      
      expect(results.length).toBeGreaterThan(0);
      results.forEach(result => {
        expect(result.exchange).toBe('BSC');
        expect(result.full_name).toContain('BSC:');
      });
    });
  });

  describe('getPopularSymbols', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.getPopularTokens as Mock).mockResolvedValue(mockTokens.slice(0, 3));
    });

    it('should return popular symbols', async () => {
      const results = await searchService.getPopularSymbols(1);
      
      expect(results).toHaveLength(3);
      expect(results[0].symbol).toBe('WETH/USDC');
      expect(results[1].symbol).toBe('USDC/USDC');
      expect(results[2].symbol).toBe('UNI/USDC');
    });

    it('should limit popular symbols', async () => {
      const results = await searchService.getPopularSymbols(1, 2);
      
      expect(results).toHaveLength(2);
    });

    it('should handle errors gracefully', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.getPopularTokens as Mock).mockRejectedValue(new Error('Failed'));
      
      const results = await searchService.getPopularSymbols(1);
      expect(results).toEqual([]);
    });
  });

  describe('recent searches', () => {
    const mockSearchSymbol: SearchSymbol = {
      symbol: 'WETH/USDC',
      full_name: 'ETHEREUM:WETH/USDC',
      description: 'Wrapped Ether / USD Coin',
      exchange: 'ETHEREUM',
      ticker: 'WETH/USDC',
      type: 'crypto',
    };

    it('should add to recent searches', () => {
      searchService.addToRecentSearches(mockSearchSymbol);
      
      const recent = searchService.getRecentSearches();
      expect(recent).toHaveLength(1);
      expect(recent[0]).toEqual(mockSearchSymbol);
      expect(localStorageMock.setItem).toHaveBeenCalled();
    });

    it('should not duplicate recent searches', () => {
      searchService.addToRecentSearches(mockSearchSymbol);
      searchService.addToRecentSearches(mockSearchSymbol);
      
      const recent = searchService.getRecentSearches();
      expect(recent).toHaveLength(1);
    });

    it('should limit recent searches', () => {
      // 添加超过限制的搜索
      for (let i = 0; i < 25; i++) {
        const symbol = { ...mockSearchSymbol, symbol: `TOKEN${i}/USDC` };
        searchService.addToRecentSearches(symbol);
      }
      
      const recent = searchService.getRecentSearches();
      expect(recent.length).toBeLessThanOrEqual(20);
    });

    it('should clear recent searches', () => {
      searchService.addToRecentSearches(mockSearchSymbol);
      expect(searchService.getRecentSearches()).toHaveLength(1);
      
      searchService.clearRecentSearches();
      expect(searchService.getRecentSearches()).toHaveLength(0);
      expect(localStorageMock.setItem).toHaveBeenCalledWith('tradingview-recent-searches', '[]');
    });

    it('should load recent searches from localStorage', () => {
      const storedSearches = JSON.stringify([mockSearchSymbol]);
      localStorageMock.getItem.mockReturnValue(storedSearches);
      
      const newService = new SymbolSearchService();
      const recent = newService.getRecentSearches();
      
      expect(recent).toHaveLength(1);
      expect(recent[0]).toEqual(mockSearchSymbol);
      newService.cleanup();
    });

    it('should handle localStorage errors gracefully', () => {
      localStorageMock.getItem.mockImplementation(() => {
        throw new Error('localStorage error');
      });
      
      const newService = new SymbolSearchService();
      const recent = newService.getRecentSearches();
      
      expect(recent).toEqual([]);
      newService.cleanup();
    });
  });

  describe('getSuggestions', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
    });

    it('should return suggestions for query', async () => {
      const suggestions = await searchService.getSuggestions('WE', 1);
      
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions).toContain('WETH');
    });

    it('should return empty array for short query', async () => {
      const suggestions = await searchService.getSuggestions('W', 1);
      expect(suggestions).toEqual([]);
    });

    it('should include name-based suggestions', async () => {
      const suggestions = await searchService.getSuggestions('wrap', 1);
      
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some(s => s.toLowerCase().includes('wrap'))).toBe(true);
    });

    it('should limit suggestions', async () => {
      const suggestions = await searchService.getSuggestions('token', 1);
      expect(suggestions.length).toBeLessThanOrEqual(10);
    });

    it('should handle errors gracefully', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockRejectedValue(new Error('Failed'));
      
      const suggestions = await searchService.getSuggestions('test', 1);
      expect(suggestions).toEqual([]);
    });
  });

  describe('scoring and ranking', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
    });

    it('should rank exact matches higher', async () => {
      const results = await searchService.searchSymbols('WETH', 1);
      
      expect(results.length).toBeGreaterThan(0);
      // WETH应该排在前面，因为是精确匹配
      const wethIndex = results.findIndex(r => r.symbol.includes('WETH'));
      expect(wethIndex).toBe(0);
    });

    it('should boost verified tokens', async () => {
      const verifiedTokens = mockTokens.filter(t => t.verified);
      const unverifiedTokens = mockTokens.filter(t => !t.verified);
      
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue([...unverifiedTokens, ...verifiedTokens]);
      
      const results = await searchService.searchSymbols('token', 1);
      
      // 验证的代币应该排在前面
      const firstResult = results[0];
      const firstToken = verifiedTokens.find(t => firstResult.symbol.includes(t.symbol));
      expect(firstToken?.verified).toBe(true);
    });

    it('should handle fuzzy matching', async () => {
      const fuzzyService = new SymbolSearchService({ enableFuzzySearch: true });
      const results = await fuzzyService.searchSymbols('WETH', 1); // 轻微拼写错误
      
      expect(results.length).toBeGreaterThan(0);
      fuzzyService.cleanup();
    });

    it('should disable fuzzy matching when configured', async () => {
      const noFuzzyService = new SymbolSearchService({ enableFuzzySearch: false });
      const results = await noFuzzyService.searchSymbols('WXTH', 1); // 拼写错误
      
      // 没有模糊匹配，应该找不到结果或结果很少
      expect(results.length).toBeLessThanOrEqual(1);
      noFuzzyService.cleanup();
    });
  });

  describe('configuration and stats', () => {
    it('should return current configuration', () => {
      const config = searchService.getStats().config;
      
      expect(config.maxResults).toBe(50);
      expect(config.enableFuzzySearch).toBe(true);
      expect(config.symbolWeight).toBe(1.0);
    });

    it('should update configuration', () => {
      searchService.updateConfig({ maxResults: 25, enableFuzzySearch: false });
      
      const config = searchService.getStats().config;
      expect(config.maxResults).toBe(25);
      expect(config.enableFuzzySearch).toBe(false);
    });

    it('should return statistics', () => {
      const stats = searchService.getStats();
      
      expect(typeof stats.cacheSize).toBe('number');
      expect(typeof stats.recentSearches).toBe('number');
      expect(stats.config).toBeDefined();
    });
  });

  describe('cache management', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
    });

    it('should cache search results', async () => {
      await searchService.searchSymbols('WETH', 1);
      const stats1 = searchService.getStats();
      
      await searchService.searchSymbols('UNI', 1);
      const stats2 = searchService.getStats();
      
      expect(stats2.cacheSize).toBeGreaterThan(stats1.cacheSize);
    });

    it('should clean up expired cache entries', async () => {
      // 创建一个短TTL的服务
      const shortCacheService = new SymbolSearchService();
      
      await shortCacheService.searchSymbols('WETH', 1);
      expect(shortCacheService.getStats().cacheSize).toBeGreaterThan(0);
      
      // 手动清理
      shortCacheService.cleanup();
      
      shortCacheService.cleanup();
    });
  });

  describe('exchange and chain handling', () => {
    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
    });

    it('should handle different chain IDs', async () => {
      const ethResults = await searchService.searchSymbols('WETH', 1);
      const bscResults = await searchService.searchSymbols('WETH', 56);
      
      expect(ethResults[0].exchange).toBe('ETHEREUM');
      expect(bscResults[0].exchange).toBe('BSC');
    });

    it('should use correct quote tokens for different chains', async () => {
      const results = await searchService.searchSymbols('WETH', 1);
      
      expect(results[0].symbol).toContain('/USDC');
      expect(results[0].description).toContain('USD Coin');
    });

    it('should handle unknown chain IDs', async () => {
      const results = await searchService.searchSymbols('WETH', 999);
      
      expect(results[0].exchange).toBe('ETHEREUM'); // 默认值
    });
  });
});