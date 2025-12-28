/**
 * Symbol Search Service
 * 
 * 符号搜索服务，实现模糊搜索算法和结果相关性排序
 * Requirements 3.2: 实现模糊搜索算法
 */

import type { TokenInfo, SearchSymbol } from '../types/tradingview.js';
import { symbolResolver } from './SymbolResolver.js';

interface SearchResult {
  token: TokenInfo;
  score: number;
  matchType: 'exact' | 'prefix' | 'contains' | 'fuzzy';
  matchedField: 'symbol' | 'name' | 'address';
}

interface SearchConfig {
  maxResults: number;
  minScore: number;
  enableFuzzySearch: boolean;
  symbolWeight: number;
  nameWeight: number;
  addressWeight: number;
  verifiedBonus: number;
  popularityBonus: number;
}

export interface ISymbolSearchService {
  // 搜索符号
  searchSymbols(query: string, chainId: number, exchange?: string): Promise<SearchSymbol[]>;
  
  // 获取热门符号
  getPopularSymbols(chainId: number, limit?: number): Promise<SearchSymbol[]>;
  
  // 获取最近搜索
  getRecentSearches(limit?: number): SearchSymbol[];
  
  // 添加到最近搜索
  addToRecentSearches(symbol: SearchSymbol): void;
  
  // 清除最近搜索
  clearRecentSearches(): void;
  
  // 获取搜索建议
  getSuggestions(query: string, chainId: number): Promise<string[]>;
}

export class SymbolSearchService implements ISymbolSearchService {
  private config: SearchConfig;
  private recentSearches: SearchSymbol[] = [];
  private readonly MAX_RECENT_SEARCHES = 20;
  private searchCache = new Map<string, { results: SearchSymbol[]; timestamp: number }>();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5分钟缓存

  constructor(config?: Partial<SearchConfig>) {
    this.config = {
      maxResults: 50,
      minScore: 0.1,
      enableFuzzySearch: true,
      symbolWeight: 1.0,
      nameWeight: 0.8,
      addressWeight: 0.6,
      verifiedBonus: 0.2,
      popularityBonus: 0.1,
      ...config,
    };

    this.loadRecentSearches();
  }

  /**
   * 搜索符号
   * Requirements 3.2: 实现模糊搜索算法
   */
  async searchSymbols(query: string, chainId: number, exchange?: string): Promise<SearchSymbol[]> {
    if (!query || query.trim().length === 0) {
      return this.getPopularSymbols(chainId, this.config.maxResults);
    }

    const normalizedQuery = query.trim().toLowerCase();
    const cacheKey = `${chainId}:${normalizedQuery}:${exchange || 'all'}`;

    // 检查缓存
    const cached = this.searchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.results;
    }

    try {
      // 从SymbolResolver获取代币列表
      const tokens = await symbolResolver.searchTokens(normalizedQuery, chainId);
      
      // 计算搜索结果得分
      const searchResults = this.scoreSearchResults(tokens, normalizedQuery);
      
      // 排序和过滤
      const filteredResults = searchResults
        .filter(result => result.score >= this.config.minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, this.config.maxResults);

      // 转换为SearchSymbol格式
      const symbols = filteredResults.map(result => 
        this.tokenToSearchSymbol(result.token, exchange || this.getDefaultExchange(chainId))
      );

      // 缓存结果
      this.searchCache.set(cacheKey, {
        results: symbols,
        timestamp: Date.now(),
      });

      return symbols;
    } catch (error) {
      console.error('Symbol search failed:', error);
      return [];
    }
  }

  /**
   * 获取热门符号
   */
  async getPopularSymbols(chainId: number, limit: number = 20): Promise<SearchSymbol[]> {
    try {
      const popularTokens = await symbolResolver.getPopularTokens(chainId, limit);
      const exchange = this.getDefaultExchange(chainId);
      
      return popularTokens.map(token => this.tokenToSearchSymbol(token, exchange));
    } catch (error) {
      console.error('Failed to get popular symbols:', error);
      return [];
    }
  }

  /**
   * 获取最近搜索
   */
  getRecentSearches(limit: number = 10): SearchSymbol[] {
    return this.recentSearches.slice(0, limit);
  }

  /**
   * 添加到最近搜索
   */
  addToRecentSearches(symbol: SearchSymbol): void {
    // 移除重复项
    this.recentSearches = this.recentSearches.filter(s => s.symbol !== symbol.symbol);
    
    // 添加到开头
    this.recentSearches.unshift(symbol);
    
    // 限制数量
    if (this.recentSearches.length > this.MAX_RECENT_SEARCHES) {
      this.recentSearches = this.recentSearches.slice(0, this.MAX_RECENT_SEARCHES);
    }
    
    // 保存到本地存储
    this.saveRecentSearches();
  }

  /**
   * 清除最近搜索
   */
  clearRecentSearches(): void {
    this.recentSearches = [];
    this.saveRecentSearches();
  }

  /**
   * 获取搜索建议
   */
  async getSuggestions(query: string, chainId: number): Promise<string[]> {
    if (!query || query.length < 2) {
      return [];
    }

    try {
      const tokens = await symbolResolver.searchTokens(query, chainId);
      const suggestions = new Set<string>();

      // 添加符号建议
      tokens.forEach(token => {
        if (token.symbol.toLowerCase().startsWith(query.toLowerCase())) {
          suggestions.add(token.symbol);
        }
        
        // 添加名称建议（取前几个单词）
        const nameWords = token.name.toLowerCase().split(' ');
        nameWords.forEach(word => {
          if (word.startsWith(query.toLowerCase()) && word.length > 2) {
            suggestions.add(word);
          }
        });
      });

      return Array.from(suggestions).slice(0, 10);
    } catch (error) {
      console.error('Failed to get suggestions:', error);
      return [];
    }
  }

  /**
   * 计算搜索结果得分
   */
  private scoreSearchResults(tokens: TokenInfo[], query: string): SearchResult[] {
    return tokens.map(token => {
      const symbolScore = this.calculateFieldScore(token.symbol.toLowerCase(), query, this.config.symbolWeight);
      const nameScore = this.calculateFieldScore(token.name.toLowerCase(), query, this.config.nameWeight);
      const addressScore = this.calculateFieldScore(token.address.toLowerCase(), query, this.config.addressWeight);

      // 找到最佳匹配
      let bestScore = 0;
      let matchType: SearchResult['matchType'] = 'fuzzy';
      let matchedField: SearchResult['matchedField'] = 'symbol';

      if (symbolScore.score > bestScore) {
        bestScore = symbolScore.score;
        matchType = symbolScore.matchType;
        matchedField = 'symbol';
      }

      if (nameScore.score > bestScore) {
        bestScore = nameScore.score;
        matchType = nameScore.matchType;
        matchedField = 'name';
      }

      if (addressScore.score > bestScore) {
        bestScore = addressScore.score;
        matchType = addressScore.matchType;
        matchedField = 'address';
      }

      // 应用奖励
      if (token.verified) {
        bestScore += this.config.verifiedBonus;
      }

      // 流行度奖励（基于符号长度，短符号通常更流行）
      if (token.symbol.length <= 4) {
        bestScore += this.config.popularityBonus;
      }

      return {
        token,
        score: Math.min(1.0, bestScore), // 限制在1.0以内
        matchType,
        matchedField,
      };
    });
  }

  /**
   * 计算字段匹配得分
   */
  private calculateFieldScore(field: string, query: string, weight: number): { score: number; matchType: SearchResult['matchType'] } {
    // 精确匹配
    if (field === query) {
      return { score: 1.0 * weight, matchType: 'exact' };
    }

    // 前缀匹配
    if (field.startsWith(query)) {
      const ratio = query.length / field.length;
      return { score: 0.9 * ratio * weight, matchType: 'prefix' };
    }

    // 包含匹配
    if (field.includes(query)) {
      const ratio = query.length / field.length;
      return { score: 0.7 * ratio * weight, matchType: 'contains' };
    }

    // 模糊匹配
    if (this.config.enableFuzzySearch) {
      const fuzzyScore = this.calculateFuzzyScore(field, query);
      if (fuzzyScore > 0.3) {
        return { score: fuzzyScore * 0.5 * weight, matchType: 'fuzzy' };
      }
    }

    return { score: 0, matchType: 'fuzzy' };
  }

  /**
   * 计算模糊匹配得分（Levenshtein距离）
   */
  private calculateFuzzyScore(str1: string, str2: string): number {
    const matrix: number[][] = [];
    const len1 = str1.length;
    const len2 = str2.length;

    // 初始化矩阵
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    // 计算编辑距离
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,     // 删除
          matrix[i][j - 1] + 1,     // 插入
          matrix[i - 1][j - 1] + cost // 替换
        );
      }
    }

    const distance = matrix[len1][len2];
    const maxLen = Math.max(len1, len2);
    
    // 转换为相似度得分
    return maxLen === 0 ? 1 : 1 - (distance / maxLen);
  }

  /**
   * 转换代币为搜索符号
   */
  private tokenToSearchSymbol(token: TokenInfo, exchange: string): SearchSymbol {
    // 默认与USDC配对
    const quoteSymbol = this.getDefaultQuoteToken(token.chainId);
    const symbolName = `${token.symbol}/${quoteSymbol}`;
    
    return {
      symbol: symbolName,
      full_name: `${exchange}:${symbolName}`,
      description: `${token.name} / ${this.getQuoteTokenName(token.chainId)}`,
      exchange,
      ticker: symbolName,
      type: 'crypto',
    };
  }

  /**
   * 获取默认交易所
   */
  private getDefaultExchange(chainId: number): string {
    const chainToExchange: Record<number, string> = {
      1: 'ETHEREUM',
      56: 'BSC',
      137: 'POLYGON',
      42161: 'ARBITRUM',
      10: 'OPTIMISM',
      43114: 'AVALANCHE',
    };
    return chainToExchange[chainId] || 'ETHEREUM';
  }

  /**
   * 获取默认报价代币
   */
  private getDefaultQuoteToken(chainId: number): string {
    // 大多数链使用USDC作为报价代币
    return 'USDC';
  }

  /**
   * 获取报价代币名称
   */
  private getQuoteTokenName(chainId: number): string {
    return 'USD Coin';
  }

  /**
   * 加载最近搜索
   */
  private loadRecentSearches(): void {
    try {
      const stored = localStorage.getItem('tradingview-recent-searches');
      if (stored) {
        this.recentSearches = JSON.parse(stored);
      }
    } catch (error) {
      console.warn('Failed to load recent searches:', error);
      this.recentSearches = [];
    }
  }

  /**
   * 保存最近搜索
   */
  private saveRecentSearches(): void {
    try {
      localStorage.setItem('tradingview-recent-searches', JSON.stringify(this.recentSearches));
    } catch (error) {
      console.warn('Failed to save recent searches:', error);
    }
  }

  /**
   * 清理缓存
   */
  public cleanup(): void {
    const now = Date.now();
    for (const [key, cached] of this.searchCache) {
      if (now - cached.timestamp > this.CACHE_TTL) {
        this.searchCache.delete(key);
      }
    }
  }

  /**
   * 获取统计信息
   */
  public getStats() {
    return {
      cacheSize: this.searchCache.size,
      recentSearches: this.recentSearches.length,
      config: this.config,
    };
  }

  /**
   * 更新配置
   */
  public updateConfig(newConfig: Partial<SearchConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }
}

// 导出单例实例
export const symbolSearchService = new SymbolSearchService();

// 定期清理缓存
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    symbolSearchService.cleanup();
  }, 60 * 1000); // 每分钟清理一次
}