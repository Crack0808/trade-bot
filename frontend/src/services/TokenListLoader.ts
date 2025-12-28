/**
 * Token List Loader
 * 
 * 代币列表加载器，从各种来源加载代币信息
 * 支持Uniswap、PancakeSwap等标准代币列表格式
 */

import { TokenInfo, TokenList } from '../types/tradingview';
import { tokenDatabase } from './TokenDatabase';

export interface TokenListSource {
  name: string;
  url: string;
  chainId: number;
  priority: number; // 优先级，数字越大优先级越高
  enabled: boolean;
}

export class TokenListLoader {
  private readonly DEFAULT_SOURCES: TokenListSource[] = [
    // Ethereum
    {
      name: 'Uniswap Default',
      url: 'https://tokens.uniswap.org',
      chainId: 1,
      priority: 100,
      enabled: true,
    },
    {
      name: 'Uniswap Extended',
      url: 'https://tokens.uniswap.org/extended',
      chainId: 1,
      priority: 90,
      enabled: true,
    },
    
    // BSC
    {
      name: 'PancakeSwap Default',
      url: 'https://tokens.pancakeswap.finance/pancakeswap-default.json',
      chainId: 56,
      priority: 100,
      enabled: true,
    },
    {
      name: 'PancakeSwap Extended',
      url: 'https://tokens.pancakeswap.finance/pancakeswap-extended.json',
      chainId: 56,
      priority: 90,
      enabled: true,
    },
    
    // Polygon
    {
      name: 'Polygon Default',
      url: 'https://tokens.uniswap.org',
      chainId: 137,
      priority: 100,
      enabled: true,
    },
    
    // Arbitrum
    {
      name: 'Arbitrum Default',
      url: 'https://tokens.uniswap.org',
      chainId: 42161,
      priority: 100,
      enabled: true,
    },
    
    // Optimism
    {
      name: 'Optimism Default',
      url: 'https://tokens.uniswap.org',
      chainId: 10,
      priority: 100,
      enabled: true,
    },
  ];

  private loadingPromises = new Map<string, Promise<TokenList>>();
  private lastLoadTime = new Map<string, number>();
  private readonly RELOAD_INTERVAL = 30 * 60 * 1000; // 30分钟重新加载间隔

  /**
   * 加载指定链的所有代币列表
   */
  async loadTokenListsForChain(chainId: number): Promise<TokenInfo[]> {
    const sources = this.DEFAULT_SOURCES.filter(
      source => source.chainId === chainId && source.enabled
    );

    const allTokens = new Map<string, TokenInfo>(); // address -> TokenInfo
    const loadPromises: Promise<void>[] = [];

    for (const source of sources) {
      const promise = this.loadTokenListFromSource(source)
        .then(tokens => {
          // 按优先级合并代币，高优先级覆盖低优先级
          for (const token of tokens) {
            const key = token.address.toLowerCase();
            const existing = allTokens.get(key);
            
            if (!existing || source.priority > (existing as any).priority) {
              allTokens.set(key, {
                ...token,
                verified: true, // 来自官方列表的代币标记为已验证
                priority: source.priority,
              } as any);
            }
          }
        })
        .catch(error => {
          console.warn(`Failed to load token list from ${source.name}:`, error);
        });

      loadPromises.push(promise);
    }

    // 等待所有列表加载完成
    await Promise.allSettled(loadPromises);

    // 移除priority字段并返回结果
    const result = Array.from(allTokens.values()).map(token => {
      const { priority, ...cleanToken } = token as any;
      return cleanToken;
    });

    // 保存到数据库
    if (result.length > 0) {
      try {
        await tokenDatabase.saveTokens(result);
        console.log(`Loaded ${result.length} tokens for chain ${chainId}`);
      } catch (error) {
        console.warn('Failed to save tokens to database:', error);
      }
    }

    return result;
  }

  /**
   * 从单个来源加载代币列表
   */
  async loadTokenListFromSource(source: TokenListSource): Promise<TokenInfo[]> {
    const cacheKey = `${source.chainId}:${source.url}`;
    
    // 检查是否需要重新加载
    const lastLoad = this.lastLoadTime.get(cacheKey);
    if (lastLoad && Date.now() - lastLoad < this.RELOAD_INTERVAL) {
      // 如果有正在进行的加载，等待它完成
      const existingPromise = this.loadingPromises.get(cacheKey);
      if (existingPromise) {
        const tokenList = await existingPromise;
        return tokenList.tokens.filter(token => token.chainId === source.chainId);
      }
    }

    // 创建新的加载Promise
    const loadPromise = this.fetchTokenList(source.url);
    this.loadingPromises.set(cacheKey, loadPromise);

    try {
      const tokenList = await loadPromise;
      this.lastLoadTime.set(cacheKey, Date.now());
      
      // 过滤指定链的代币
      const chainTokens = tokenList.tokens.filter(token => token.chainId === source.chainId);
      
      return chainTokens;
      
    } catch (error) {
      console.error(`Failed to load token list from ${source.url}:`, error);
      throw error;
    } finally {
      this.loadingPromises.delete(cacheKey);
    }
  }

  /**
   * 获取代币列表
   */
  private async fetchTokenList(url: string): Promise<TokenList> {
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const tokenList: TokenList = await response.json();
    
    // 验证代币列表格式
    this.validateTokenList(tokenList);
    
    return tokenList;
  }

  /**
   * 验证代币列表格式
   */
  private validateTokenList(tokenList: any): asserts tokenList is TokenList {
    if (!tokenList || typeof tokenList !== 'object') {
      throw new Error('Invalid token list: not an object');
    }

    if (!tokenList.tokens || !Array.isArray(tokenList.tokens)) {
      throw new Error('Invalid token list: missing or invalid tokens array');
    }

    if (!tokenList.version || typeof tokenList.version !== 'object') {
      throw new Error('Invalid token list: missing or invalid version');
    }

    // 验证每个代币的必需字段
    for (let i = 0; i < tokenList.tokens.length; i++) {
      const token = tokenList.tokens[i];
      
      if (!token.address || typeof token.address !== 'string') {
        throw new Error(`Invalid token at index ${i}: missing or invalid address`);
      }
      
      if (!token.symbol || typeof token.symbol !== 'string') {
        throw new Error(`Invalid token at index ${i}: missing or invalid symbol`);
      }
      
      if (!token.name || typeof token.name !== 'string') {
        throw new Error(`Invalid token at index ${i}: missing or invalid name`);
      }
      
      if (typeof token.decimals !== 'number' || token.decimals < 0) {
        throw new Error(`Invalid token at index ${i}: missing or invalid decimals`);
      }
      
      if (typeof token.chainId !== 'number' || token.chainId <= 0) {
        throw new Error(`Invalid token at index ${i}: missing or invalid chainId`);
      }
    }
  }

  /**
   * 添加自定义代币列表源
   */
  addCustomSource(source: TokenListSource): void {
    this.DEFAULT_SOURCES.push(source);
  }

  /**
   * 移除代币列表源
   */
  removeSource(url: string): boolean {
    const index = this.DEFAULT_SOURCES.findIndex(source => source.url === url);
    if (index >= 0) {
      this.DEFAULT_SOURCES.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * 获取所有代币列表源
   */
  getSources(): TokenListSource[] {
    return [...this.DEFAULT_SOURCES];
  }

  /**
   * 启用/禁用代币列表源
   */
  setSourceEnabled(url: string, enabled: boolean): boolean {
    const source = this.DEFAULT_SOURCES.find(s => s.url === url);
    if (source) {
      source.enabled = enabled;
      return true;
    }
    return false;
  }

  /**
   * 强制重新加载所有列表
   */
  async forceReload(chainId?: number): Promise<void> {
    // 清除缓存时间
    if (chainId) {
      for (const [key] of this.lastLoadTime) {
        if (key.startsWith(`${chainId}:`)) {
          this.lastLoadTime.delete(key);
        }
      }
    } else {
      this.lastLoadTime.clear();
    }

    // 重新加载
    if (chainId) {
      await this.loadTokenListsForChain(chainId);
    } else {
      const chainIds = [...new Set(this.DEFAULT_SOURCES.map(s => s.chainId))];
      await Promise.allSettled(
        chainIds.map(id => this.loadTokenListsForChain(id))
      );
    }
  }

  /**
   * 获取加载状态
   */
  getLoadingStatus(): {
    isLoading: boolean;
    loadingCount: number;
    lastLoadTimes: Record<string, number>;
  } {
    return {
      isLoading: this.loadingPromises.size > 0,
      loadingCount: this.loadingPromises.size,
      lastLoadTimes: Object.fromEntries(this.lastLoadTime),
    };
  }
}

// 导出单例实例
export const tokenListLoader = new TokenListLoader();

// 应用启动时预加载主要链的代币列表
if (typeof window !== 'undefined') {
  // 延迟加载，避免阻塞应用启动
  setTimeout(async () => {
    try {
      // 预加载主要链的代币列表
      const mainChains = [1, 56, 137]; // Ethereum, BSC, Polygon
      await Promise.allSettled(
        mainChains.map(chainId => tokenListLoader.loadTokenListsForChain(chainId))
      );
    } catch (error) {
      console.warn('Token list preload failed:', error);
    }
  }, 2000); // 2秒后开始预加载
}