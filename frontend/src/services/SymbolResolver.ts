/**
 * Symbol Resolver Service
 * 
 * 代币符号解析和管理服务
 * 实现ISymbolResolver接口，提供代币元数据管理功能
 */

import type { ISymbolResolver, TokenInfo, TokenList } from '../types/tradingview.js';
import { tokenCache } from './TokenCache.js';

interface TokenListCache {
  tokens: Map<string, TokenInfo>; // address -> TokenInfo
  lastUpdated: number;
  url: string;
}

export class SymbolResolver implements ISymbolResolver {
  private tokenListCache = new Map<string, TokenListCache>(); // url -> cache
  private readonly TOKEN_LIST_TTL = 30 * 60 * 1000; // 30分钟代币列表缓存

  // 默认代币列表URLs
  private readonly DEFAULT_TOKEN_LISTS = {
    1: 'https://tokens.uniswap.org', // Ethereum
    56: 'https://tokens.pancakeswap.finance/pancakeswap-extended.json', // BSC
    137: 'https://tokens.uniswap.org', // Polygon
    42161: 'https://tokens.uniswap.org', // Arbitrum
    10: 'https://tokens.uniswap.org', // Optimism
  };

  // 热门代币地址 (每个链的主要代币)
  private readonly POPULAR_TOKENS: Record<number, string[]> = {
    1: [ // Ethereum
      '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC
      '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT
      '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', // WBTC
      '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', // WETH
      '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', // UNI
    ],
    56: [ // BSC
      '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', // USDC
      '0x55d398326f99059fF775485246999027B3197955', // USDT
      '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', // ETH
      '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', // BTCB
      '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', // WBNB
    ],
    137: [ // Polygon
      '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
      '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', // USDT
      '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
      '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6', // WBTC
      '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
    ],
  };

  /**
   * 解析代币信息
   * 增强版本，支持地址和符号两种输入
   * Requirements 5.2: 从链上数据源获取未缓存的代币信息
   * Requirements 5.6: 缓存代币元数据以减少API调用
   */
  async resolveToken(addressOrSymbol: string, chainId: number): Promise<TokenInfo> {
    // 验证输入参数
    if (!addressOrSymbol) {
      throw new Error('Token address or symbol is required');
    }
    
    // 检查是否是地址格式
    const isAddress = this.validateTokenAddress(addressOrSymbol);
    
    if (isAddress) {
      // 如果是地址，使用原有逻辑
      return this.resolveTokenByAddress(addressOrSymbol, chainId);
    } else {
      // 如果是符号，先尝试查找对应的地址
      return this.resolveTokenBySymbol(addressOrSymbol, chainId);
    }
  }

  /**
   * 通过符号解析代币
   */
  private async resolveTokenBySymbol(symbol: string, chainId: number): Promise<TokenInfo> {
    const symbolUpper = symbol.toUpperCase();
    
    // 首先检查常用代币映射
    const knownToken = this.getKnownTokenBySymbol(symbolUpper, chainId);
    if (knownToken) {
      return knownToken;
    }
    
    // 确保加载了默认代币列表
    await this.ensureDefaultTokenList(chainId);
    
    // 在代币列表中搜索
    for (const [url, cache] of this.tokenListCache) {
      if (Date.now() - cache.lastUpdated > this.TOKEN_LIST_TTL) {
        continue;
      }

      for (const [key, token] of cache.tokens) {
        if (token.chainId === chainId && token.symbol.toUpperCase() === symbolUpper) {
          return token;
        }
      }
    }
    
    // 如果找不到，返回一个基本的代币信息
    return {
      address: `unknown_${symbolUpper.toLowerCase()}`,
      symbol: symbolUpper,
      name: symbolUpper,
      decimals: 18,
      chainId,
      verified: false,
      tags: ['unknown'],
    };
  }

  /**
   * 获取已知代币（常用代币的硬编码映射）
   */
  private getKnownTokenBySymbol(symbol: string, chainId: number): TokenInfo | null {
    const knownTokens: Record<number, Record<string, TokenInfo>> = {
      1: { // Ethereum
        'WETH': {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        'USDC': {
          address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        'USDT': {
          address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 1,
          verified: true,
        },
        'WBTC': {
          address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
          symbol: 'WBTC',
          name: 'Wrapped BTC',
          decimals: 8,
          chainId: 1,
          verified: true,
        },
        'DAI': {
          address: '0x6B175474E89094C44Da98b954EescdeCB5BE3830',
          symbol: 'DAI',
          name: 'Dai Stablecoin',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
        'UNI': {
          address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
          symbol: 'UNI',
          name: 'Uniswap',
          decimals: 18,
          chainId: 1,
          verified: true,
        },
      },
      56: { // BSC
        'WBNB': {
          address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
          symbol: 'WBNB',
          name: 'Wrapped BNB',
          decimals: 18,
          chainId: 56,
          verified: true,
        },
        'ETH': {
          address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
          symbol: 'ETH',
          name: 'Ethereum Token',
          decimals: 18,
          chainId: 56,
          verified: true,
        },
        'USDC': {
          address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 18,
          chainId: 56,
          verified: true,
        },
        'USDT': {
          address: '0x55d398326f99059fF775485246999027B3197955',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 18,
          chainId: 56,
          verified: true,
        },
        'BTCB': {
          address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',
          symbol: 'BTCB',
          name: 'BTCB Token',
          decimals: 18,
          chainId: 56,
          verified: true,
        },
      },
      137: { // Polygon
        'WETH': {
          address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 137,
          verified: true,
        },
        'WMATIC': {
          address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
          symbol: 'WMATIC',
          name: 'Wrapped Matic',
          decimals: 18,
          chainId: 137,
          verified: true,
        },
        'USDC': {
          address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 137,
          verified: true,
        },
        'USDT': {
          address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 137,
          verified: true,
        },
      },
      42161: { // Arbitrum
        'WETH': {
          address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 42161,
          verified: true,
        },
        'USDC': {
          address: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 42161,
          verified: true,
        },
        'USDT': {
          address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 42161,
          verified: true,
        },
      },
    };
    
    return knownTokens[chainId]?.[symbol] || null;
  }

  /**
   * 通过地址解析代币（原有逻辑）
   */
  private async resolveTokenByAddress(address: string, chainId: number): Promise<TokenInfo> {
    const normalizedAddress = address.toLowerCase().startsWith('0x') 
      ? address.toLowerCase() 
      : `0x${address.toLowerCase()}`;
    
    const cacheKey = `${chainId}:${normalizedAddress}`;
    
    // 检查增强缓存系统
    const cached = tokenCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      // 首先尝试从代币列表中查找
      const tokenFromList = await this.findTokenInLists(normalizedAddress, chainId);
      if (tokenFromList) {
        tokenCache.set(cacheKey, tokenFromList);
        return tokenFromList;
      }

      // Requirements 5.2: 如果代币列表中没有，尝试链上查询
      const tokenFromChain = await this.fetchTokenFromChain(normalizedAddress, chainId);
      if (tokenFromChain) {
        tokenCache.set(cacheKey, tokenFromChain);
        return tokenFromChain;
      }

      // 如果都失败了，返回基本信息
      // Requirements 5.5: 优雅处理未知代币
      const fallbackToken: TokenInfo = {
        address: normalizedAddress,
        symbol: this.generateShortSymbol(normalizedAddress),
        name: this.generateShortName(normalizedAddress),
        decimals: 18, // 默认精度
        chainId,
        verified: false,
        tags: ['unknown'],
      };

      // 缓存回退信息，但使用较短的TTL
      tokenCache.set(cacheKey, fallbackToken, 60 * 1000); // 1分钟TTL
      return fallbackToken;

    } catch (error) {
      console.error(`Failed to resolve token ${normalizedAddress} on chain ${chainId}:`, error);
      
      // 返回错误回退信息
      // Requirements 5.5: 优雅处理未知代币
      const errorToken: TokenInfo = {
        address: normalizedAddress,
        symbol: this.generateShortSymbol(normalizedAddress),
        name: this.generateShortName(normalizedAddress),
        decimals: 18,
        chainId,
        verified: false,
        tags: ['error'],
      };

      // 缓存错误信息，使用很短的TTL以便重试
      tokenCache.set(cacheKey, errorToken, 30 * 1000); // 30秒TTL
      return errorToken;
    }
  }

  /**
   * 搜索代币
   */
  async searchTokens(query: string, chainId: number): Promise<TokenInfo[]> {
    const results: TokenInfo[] = [];
    const queryLower = query.toLowerCase();

    // 搜索已缓存的代币列表
    for (const [url, cache] of this.tokenListCache) {
      if (Date.now() - cache.lastUpdated > this.TOKEN_LIST_TTL) {
        continue; // 跳过过期的缓存
      }

      for (const [address, token] of cache.tokens) {
        if (token.chainId !== chainId) continue;

        // 匹配符号、名称或地址
        if (
          token.symbol.toLowerCase().includes(queryLower) ||
          token.name.toLowerCase().includes(queryLower) ||
          token.address.toLowerCase().includes(queryLower)
        ) {
          results.push(token);
        }
      }
    }

    // 按相关性排序
    return this.sortSearchResults(results, query);
  }

  /**
   * 格式化交易对
   * 按照 Requirements 5.4: 格式化为 "TOKEN1/TOKEN2" 格式
   */
  formatTradingPair(tokenIn: TokenInfo, tokenOut: TokenInfo): string {
    // 确保符号格式正确
    const baseSymbol = this.normalizeSymbol(tokenIn.symbol);
    const quoteSymbol = this.normalizeSymbol(tokenOut.symbol);
    
    return `${baseSymbol}/${quoteSymbol}`;
  }

  /**
   * 解析交易对字符串为代币信息
   * 支持 "TOKEN1/TOKEN2" 或 "TOKEN1-TOKEN2" 格式
   */
  parseTradingPair(pairString: string): { base: string; quote: string } | null {
    // 支持多种分隔符
    const separators = ['/', '-', '_'];
    
    for (const separator of separators) {
      if (pairString.includes(separator)) {
        const parts = pairString.split(separator);
        if (parts.length === 2) {
          return {
            base: parts[0].trim().toUpperCase(),
            quote: parts[1].trim().toUpperCase(),
          };
        }
      }
    }
    
    return null;
  }

  /**
   * 根据地址生成缩短的符号
   * Requirements 5.5: 未知代币显示缩短地址
   */
  generateShortSymbol(address: string): string {
    if (!address || address.length < 10) {
      return 'UNKNOWN';
    }
    
    // 移除0x前缀并转换为大写
    const cleanAddress = address.replace(/^0x/i, '').toUpperCase();
    
    // 取前6位作为符号
    return `TOKEN_${cleanAddress.slice(0, 6)}`;
  }

  /**
   * 生成未知代币的显示名称
   * Requirements 5.5: 显示缩短的地址 (前6位 + 后4位)
   */
  generateShortName(address: string): string {
    if (!address || address.length < 10) {
      return 'Unknown Token';
    }
    
    // 确保地址格式正确
    const normalizedAddress = address.toLowerCase().startsWith('0x') 
      ? address 
      : `0x${address}`;
    
    if (normalizedAddress.length < 42) {
      return 'Unknown Token';
    }
    
    // 前6位 + ... + 后4位
    const prefix = normalizedAddress.slice(0, 6);
    const suffix = normalizedAddress.slice(-4);
    
    return `Unknown Token (${prefix}...${suffix})`;
  }

  /**
   * 标准化代币符号
   */
  private normalizeSymbol(symbol: string): string {
    if (!symbol) return 'UNKNOWN';
    
    // 移除特殊字符，只保留字母数字
    const cleaned = symbol.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    
    // 限制长度
    return cleaned.slice(0, 10);
  }

  /**
   * 批量解析代币信息
   * 用于同时解析多个代币地址
   */
  async resolveTokens(addresses: string[], chainId: number): Promise<TokenInfo[]> {
    const promises = addresses.map(address => this.resolveToken(address, chainId));
    return Promise.all(promises);
  }

  /**
   * 根据符号搜索代币地址
   * 返回匹配符号的代币地址列表
   */
  async findTokenBySymbol(symbol: string, chainId: number): Promise<TokenInfo[]> {
    const results: TokenInfo[] = [];
    const symbolUpper = symbol.toUpperCase();

    // 搜索已缓存的代币列表
    for (const [url, cache] of this.tokenListCache) {
      if (Date.now() - cache.lastUpdated > this.TOKEN_LIST_TTL) {
        continue; // 跳过过期的缓存
      }

      for (const [address, token] of cache.tokens) {
        if (token.chainId !== chainId) continue;

        // 精确匹配符号
        if (token.symbol.toUpperCase() === symbolUpper) {
          results.push(token);
        }
      }
    }

    // 按验证状态排序，已验证的在前
    return results.sort((a, b) => {
      if (a.verified && !b.verified) return -1;
      if (!a.verified && b.verified) return 1;
      return 0;
    });
  }

  /**
   * 检查代币是否为稳定币
   */
  isStablecoin(token: TokenInfo): boolean {
    const stablecoinSymbols = ['USDC', 'USDT', 'DAI', 'BUSD', 'FRAX', 'LUSD', 'TUSD'];
    return stablecoinSymbols.includes(token.symbol.toUpperCase());
  }

  /**
   * 获取代币的显示精度
   * 根据代币类型返回合适的显示精度
   */
  getDisplayDecimals(token: TokenInfo): number {
    // 稳定币通常显示2位小数
    if (this.isStablecoin(token)) {
      return 2;
    }
    
    // 其他代币根据价值显示不同精度
    // 这里可以根据实际价格动态调整
    return token.decimals >= 18 ? 6 : Math.min(token.decimals, 8);
  }

  /**
   * 获取缓存统计信息
   * Requirements 5.6: 监控缓存效率
   */
  getCacheStats() {
    return tokenCache.getStats();
  }

  /**
   * 获取缓存大小信息
   */
  getCacheSize() {
    return tokenCache.getSize();
  }

  /**
   * 手动清理缓存
   */
  cleanupCache(): void {
    tokenCache.cleanup();
  }

  /**
   * 清空所有缓存
   */
  clearCache(): void {
    tokenCache.clear();
  }

  /**
   * 预热缓存 - 加载常用代币
   */
  async warmupCache(chainId: number): Promise<void> {
    try {
      const popularTokens = await this.getPopularTokens(chainId, 20);
      await tokenCache.warmup(popularTokens);
      console.log(`Cache warmed up with ${popularTokens.length} popular tokens for chain ${chainId}`);
    } catch (error) {
      console.warn(`Failed to warmup cache for chain ${chainId}:`, error);
    }
  }

  /**
   * 验证代币地址格式
   */
  validateTokenAddress(address: string): boolean {
    if (!address) return false;
    
    // 移除0x前缀
    const cleanAddress = address.replace(/^0x/i, '');
    
    // 检查长度和字符
    return cleanAddress.length === 40 && /^[a-fA-F0-9]{40}$/.test(cleanAddress);
  }

  /**
   * 缓存失效
   * 使用新的缓存系统
   */
  invalidateCache(address: string, chainId: number): void {
    const cacheKey = `${chainId}:${address.toLowerCase()}`;
    tokenCache.delete(cacheKey);
  }

  /**
   * 加载代币列表
   */
  async loadTokenList(url: string): Promise<TokenList> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch token list: ${response.statusText}`);
      }

      const tokenList: TokenList = await response.json();
      
      // 验证代币列表格式
      if (!tokenList.tokens || !Array.isArray(tokenList.tokens)) {
        throw new Error('Invalid token list format');
      }

      // 更新缓存
      const cache: TokenListCache = {
        tokens: new Map(),
        lastUpdated: Date.now(),
        url,
      };

      for (const token of tokenList.tokens) {
        const key = `${token.chainId}:${token.address.toLowerCase()}`;
        cache.tokens.set(key, {
          ...token,
          address: token.address.toLowerCase(),
          verified: true, // 来自官方列表的代币标记为已验证
        });
      }

      this.tokenListCache.set(url, cache);
      return tokenList;

    } catch (error) {
      console.error(`Failed to load token list from ${url}:`, error);
      throw error;
    }
  }

  /**
   * 获取热门代币
   * 使用缓存预热机制
   */
  async getPopularTokens(chainId: number, limit = 10): Promise<TokenInfo[]> {
    const popularAddresses = this.POPULAR_TOKENS[chainId] || [];
    const tokens: TokenInfo[] = [];

    // 确保加载了默认代币列表
    await this.ensureDefaultTokenList(chainId);

    for (const address of popularAddresses.slice(0, limit)) {
      try {
        const token = await this.resolveToken(address, chainId);
        tokens.push(token);
      } catch (error) {
        console.warn(`Failed to resolve popular token ${address}:`, error);
      }
    }

    // 预热缓存
    if (tokens.length > 0) {
      await tokenCache.warmup(tokens);
    }

    return tokens;
  }

  /**
   * 私有方法：从代币列表中查找代币
   */
  private async findTokenInLists(address: string, chainId: number): Promise<TokenInfo | null> {
    // 确保加载了默认代币列表
    await this.ensureDefaultTokenList(chainId);

    const key = `${chainId}:${address.toLowerCase()}`;
    
    for (const [url, cache] of this.tokenListCache) {
      if (Date.now() - cache.lastUpdated > this.TOKEN_LIST_TTL) {
        continue; // 跳过过期的缓存
      }

      const token = cache.tokens.get(key);
      if (token) {
        return token;
      }
    }

    return null;
  }

  /**
   * 私有方法：从链上获取代币信息
   * Requirements 5.2: 从链上数据源获取未缓存的代币信息
   */
  private async fetchTokenFromChain(address: string, chainId: number): Promise<TokenInfo | null> {
    // 这里应该实现链上查询逻辑
    // 由于这是前端代码，实际实现可能需要调用后端API或使用Web3库
    
    try {
      // 模拟链上查询 - 实际实现中应该调用合约方法
      // 可以使用 ethers.js 或 web3.js 来查询 ERC20 合约
      
      // 示例实现（需要实际的Web3提供者）:
      // const contract = new ethers.Contract(address, ERC20_ABI, provider);
      // const [symbol, name, decimals] = await Promise.all([
      //   contract.symbol(),
      //   contract.name(),
      //   contract.decimals(),
      // ]);
      // 
      // return {
      //   address: address.toLowerCase(),
      //   symbol,
      //   name,
      //   decimals,
      //   chainId,
      //   verified: false, // 链上查询的代币标记为未验证
      //   tags: ['onchain'],
      // };

      // 暂时返回null，表示需要后端支持或Web3集成
      return null;

    } catch (error) {
      console.error(`Chain query failed for ${address}:`, error);
      return null;
    }
  }

  /**
   * 私有方法：确保默认代币列表已加载
   */
  private async ensureDefaultTokenList(chainId: number): Promise<void> {
    const defaultUrl = this.DEFAULT_TOKEN_LISTS[chainId as keyof typeof this.DEFAULT_TOKEN_LISTS];
    if (!defaultUrl) return;

    const cache = this.tokenListCache.get(defaultUrl);
    if (cache && Date.now() - cache.lastUpdated < this.TOKEN_LIST_TTL) {
      return; // 缓存仍然有效
    }

    try {
      await this.loadTokenList(defaultUrl);
    } catch (error) {
      console.warn(`Failed to load default token list for chain ${chainId}:`, error);
    }
  }

  /**
   * 私有方法：搜索结果排序
   */
  private sortSearchResults(results: TokenInfo[], query: string): TokenInfo[] {
    const queryLower = query.toLowerCase();

    return results.sort((a, b) => {
      // 优先级：已验证 > 符号完全匹配 > 符号开头匹配 > 名称匹配
      
      // 验证状态权重
      const aVerified = a.verified ? 1000 : 0;
      const bVerified = b.verified ? 1000 : 0;

      // 符号匹配权重
      const aSymbolExact = a.symbol.toLowerCase() === queryLower ? 500 : 0;
      const bSymbolExact = b.symbol.toLowerCase() === queryLower ? 500 : 0;

      const aSymbolStart = a.symbol.toLowerCase().startsWith(queryLower) ? 100 : 0;
      const bSymbolStart = b.symbol.toLowerCase().startsWith(queryLower) ? 100 : 0;

      // 名称匹配权重
      const aNameStart = a.name.toLowerCase().startsWith(queryLower) ? 50 : 0;
      const bNameStart = b.name.toLowerCase().startsWith(queryLower) ? 50 : 0;

      const aScore = aVerified + aSymbolExact + aSymbolStart + aNameStart;
      const bScore = bVerified + bSymbolExact + bSymbolStart + bNameStart;

      return bScore - aScore;
    });
  }

  /**
   * 清理过期缓存
   * 使用新的缓存系统
   */
  public cleanup(): void {
    // 清理代币列表缓存
    const now = Date.now();
    for (const [url, cache] of this.tokenListCache) {
      if (now - cache.lastUpdated > this.TOKEN_LIST_TTL) {
        this.tokenListCache.delete(url);
      }
    }
    
    // 清理主缓存系统
    tokenCache.cleanup();
  }
}

// 导出单例实例
export const symbolResolver = new SymbolResolver();

// 定期清理缓存
if (typeof window !== 'undefined') {
  setInterval(() => {
    symbolResolver.cleanup();
  }, 5 * 60 * 1000); // 每5分钟清理一次
}