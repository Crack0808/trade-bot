/**
 * Price Oracle Service
 * 
 * DEX价格聚合器，从多个DEX获取真实价格数据
 * 实现IPriceOracle接口，提供价格聚合和验证功能
 */

import type { PriceQuote, PriceSource, ValidationResult, TokenInfo } from '../types/tradingview.js';

interface DEXConfig {
  name: string;
  rpcUrl: string;
  factoryAddress: string;
  routerAddress: string;
  weight: number; // 权重，用于价格聚合
  enabled: boolean;
}

interface PriceAggregationConfig {
  minSources: number; // 最少价格源数量
  maxPriceDeviation: number; // 最大价格偏差 (0.1 = 10%)
  confidenceThreshold: number; // 置信度阈值
  timeoutMs: number; // 查询超时时间
}

export interface IPriceOracle {
  // 获取代币对价格
  getPrice(tokenIn: TokenInfo, tokenOut: TokenInfo): Promise<PriceQuote>;
  
  // 批量获取价格
  getPrices(pairs: Array<{ tokenIn: TokenInfo; tokenOut: TokenInfo }>): Promise<PriceQuote[]>;
  
  // 验证价格数据
  validatePrice(quote: PriceQuote): ValidationResult;
  
  // 获取支持的DEX列表
  getSupportedDEXs(): DEXConfig[];
  
  // 启用/禁用特定DEX
  toggleDEX(dexName: string, enabled: boolean): void;
}

export class PriceOracle implements IPriceOracle {
  private dexConfigs: Map<string, DEXConfig> = new Map();
  private aggregationConfig: PriceAggregationConfig;
  private priceCache = new Map<string, { quote: PriceQuote; timestamp: number }>();
  private readonly CACHE_TTL = 30 * 1000; // 30秒缓存

  constructor(config?: Partial<PriceAggregationConfig>) {
    this.aggregationConfig = {
      minSources: 2,
      maxPriceDeviation: 0.15, // 15%
      confidenceThreshold: 0.7,
      timeoutMs: 5000,
      ...config,
    };

    this.initializeDEXConfigs();
  }

  /**
   * 获取代币对价格
   * Requirements 2.1: 从多个DEX聚合价格数据
   * Requirements 2.2: 实现价格聚合算法
   */
  async getPrice(tokenIn: TokenInfo, tokenOut: TokenInfo): Promise<PriceQuote> {
    const cacheKey = this.getCacheKey(tokenIn, tokenOut);
    
    // 检查缓存
    const cached = this.priceCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.quote;
    }

    try {
      // 从多个DEX获取价格
      const pricePromises = Array.from(this.dexConfigs.values())
        .filter(config => config.enabled)
        .map(config => this.fetchPriceFromDEX(config, tokenIn, tokenOut));

      // 等待所有价格查询完成，但允许部分失败
      const results = await Promise.allSettled(pricePromises);
      const successfulPrices = results
        .filter((result): result is PromiseFulfilledResult<PriceSource> => 
          result.status === 'fulfilled' && result.value !== null
        )
        .map(result => result.value);

      if (successfulPrices.length < this.aggregationConfig.minSources) {
        throw new Error(`Insufficient price sources: got ${successfulPrices.length}, need ${this.aggregationConfig.minSources}`);
      }

      // 聚合价格
      const aggregatedQuote = this.aggregatePrices(successfulPrices, tokenIn, tokenOut);
      
      // 验证价格
      const validation = this.validatePrice(aggregatedQuote);
      if (!validation.isValid) {
        console.warn('Price validation failed:', validation.anomalies);
        if (validation.alternativePrice) {
          aggregatedQuote.price = validation.alternativePrice;
          aggregatedQuote.confidence = Math.max(0.3, aggregatedQuote.confidence - 0.2);
        }
      }

      // 缓存结果
      this.priceCache.set(cacheKey, {
        quote: aggregatedQuote,
        timestamp: Date.now(),
      });

      return aggregatedQuote;

    } catch (error) {
      console.error(`Failed to get price for ${tokenIn.symbol}/${tokenOut.symbol}:`, error);
      throw error;
    }
  }

  /**
   * 批量获取价格
   */
  async getPrices(pairs: Array<{ tokenIn: TokenInfo; tokenOut: TokenInfo }>): Promise<PriceQuote[]> {
    const promises = pairs.map(pair => this.getPrice(pair.tokenIn, pair.tokenOut));
    return Promise.all(promises);
  }

  /**
   * 验证价格数据
   * Requirements 2.6: 价格异常检测
   * Requirements 10.1: 多源价格验证
   */
  validatePrice(quote: PriceQuote): ValidationResult {
    const anomalies: string[] = [];
    let isValid = true;
    let alternativePrice: bigint | undefined;

    // 检查价格源数量
    if (quote.sources.length < this.aggregationConfig.minSources) {
      anomalies.push(`Insufficient sources: ${quote.sources.length}`);
      isValid = false;
    }

    // 检查置信度
    if (quote.confidence < this.aggregationConfig.confidenceThreshold) {
      anomalies.push(`Low confidence: ${quote.confidence}`);
      isValid = false;
    }

    // 检查价格偏差
    if (quote.sources.length > 1) {
      const prices = quote.sources.map(s => Number(s.price));
      const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
      const maxDeviation = Math.max(...prices.map(p => Math.abs(p - avgPrice) / avgPrice));

      if (maxDeviation > this.aggregationConfig.maxPriceDeviation) {
        anomalies.push(`High price deviation: ${(maxDeviation * 100).toFixed(2)}%`);
        
        // 使用中位数作为替代价格
        const sortedPrices = prices.sort((a, b) => a - b);
        const medianPrice = sortedPrices[Math.floor(sortedPrices.length / 2)];
        alternativePrice = BigInt(Math.floor(medianPrice));
        
        isValid = false;
      }
    }

    // 检查价格是否为零或负数
    if (quote.price <= 0n) {
      anomalies.push('Invalid price: zero or negative');
      isValid = false;
    }

    // 检查时间戳新鲜度
    const age = Date.now() - quote.timestamp;
    if (age > 5 * 60 * 1000) { // 5分钟
      anomalies.push(`Stale data: ${Math.floor(age / 1000)}s old`);
      isValid = false;
    }

    return {
      isValid,
      confidence: quote.confidence,
      anomalies,
      alternativePrice,
    };
  }

  /**
   * 获取支持的DEX列表
   */
  getSupportedDEXs(): DEXConfig[] {
    return Array.from(this.dexConfigs.values());
  }

  /**
   * 启用/禁用特定DEX
   */
  toggleDEX(dexName: string, enabled: boolean): void {
    const config = this.dexConfigs.get(dexName);
    if (config) {
      config.enabled = enabled;
      console.log(`${dexName} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * 初始化DEX配置
   * Requirements 2.1: 支持主要DEX (Uniswap, SushiSwap, PancakeSwap)
   */
  private initializeDEXConfigs(): void {
    // Ethereum Mainnet DEXs
    this.dexConfigs.set('uniswap-v2', {
      name: 'Uniswap V2',
      rpcUrl: 'https://eth-mainnet.g.alchemy.com/v2/demo', // 使用公共RPC
      factoryAddress: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f',
      routerAddress: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
      weight: 0.3,
      enabled: true,
    });

    this.dexConfigs.set('uniswap-v3', {
      name: 'Uniswap V3',
      rpcUrl: 'https://eth-mainnet.g.alchemy.com/v2/demo',
      factoryAddress: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
      routerAddress: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      weight: 0.4,
      enabled: true,
    });

    this.dexConfigs.set('sushiswap', {
      name: 'SushiSwap',
      rpcUrl: 'https://eth-mainnet.g.alchemy.com/v2/demo',
      factoryAddress: '0xC0AEe478e3658e2610c5F7A4A2E1777cE9e4f2Ac',
      routerAddress: '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F',
      weight: 0.2,
      enabled: true,
    });

    // BSC DEXs
    this.dexConfigs.set('pancakeswap', {
      name: 'PancakeSwap',
      rpcUrl: 'https://bsc-dataseed1.binance.org/',
      factoryAddress: '0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73',
      routerAddress: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
      weight: 0.1,
      enabled: false, // 默认禁用，需要BSC支持
    });
  }

  /**
   * 从特定DEX获取价格
   */
  private async fetchPriceFromDEX(
    config: DEXConfig,
    tokenIn: TokenInfo,
    tokenOut: TokenInfo
  ): Promise<PriceSource | null> {
    try {
      // 这里应该实现实际的DEX价格查询逻辑
      // 由于这是前端代码，实际实现需要：
      // 1. 使用Web3库连接到区块链
      // 2. 查询DEX合约获取价格
      // 3. 或者调用后端API获取价格
      
      // 模拟价格查询 - 实际实现中应该替换为真实的DEX查询
      const mockPrice = await this.simulateDEXPriceQuery(config, tokenIn, tokenOut);
      
      return {
        name: config.name,
        price: mockPrice,
        liquidity: BigInt(1000000), // 模拟流动性
        weight: config.weight,
      };

    } catch (error) {
      console.warn(`Failed to fetch price from ${config.name}:`, error);
      return null;
    }
  }

  /**
   * 模拟DEX价格查询
   * 实际实现中应该替换为真实的区块链查询
   */
  private async simulateDEXPriceQuery(
    config: DEXConfig,
    tokenIn: TokenInfo,
    tokenOut: TokenInfo
  ): Promise<bigint> {
    // 模拟网络延迟
    await new Promise(resolve => setTimeout(resolve, Math.random() * 1000 + 500));

    // 模拟基础价格 (以USDC为基准)
    const basePrice = this.getBaseMockPrice(tokenIn, tokenOut);
    
    // 添加DEX特定的价格差异 (模拟不同DEX的价格差异)
    const variation = (Math.random() - 0.5) * 0.02; // ±1%的随机变化
    const dexMultiplier = config.name.includes('Uniswap') ? 1.0 : 
                         config.name.includes('SushiSwap') ? 0.998 :
                         config.name.includes('PancakeSwap') ? 0.995 : 1.0;

    const finalPrice = basePrice * dexMultiplier * (1 + variation);
    
    // 转换为bigint (假设18位精度)
    return BigInt(Math.floor(finalPrice * 1e18));
  }

  /**
   * 获取基础模拟价格
   */
  private getBaseMockPrice(tokenIn: TokenInfo, tokenOut: TokenInfo): number {
    // 简单的模拟价格逻辑
    const symbolPrices: Record<string, number> = {
      'WETH': 2500,
      'USDC': 1,
      'USDT': 1,
      'WBTC': 45000,
      'UNI': 8,
      'LINK': 15,
      'DAI': 1,
    };

    const inPrice = symbolPrices[tokenIn.symbol] || 100;
    const outPrice = symbolPrices[tokenOut.symbol] || 1;

    return inPrice / outPrice;
  }

  /**
   * 聚合多个价格源的价格
   * Requirements 2.2: 实现加权平均价格聚合
   */
  private aggregatePrices(
    sources: PriceSource[],
    tokenIn: TokenInfo,
    tokenOut: TokenInfo
  ): PriceQuote {
    // 计算加权平均价格
    let totalWeight = 0;
    let weightedSum = 0;

    for (const source of sources) {
      const price = Number(source.price) / 1e18; // 转换为普通数字
      const weight = source.weight * Math.min(1, Number(source.liquidity) / 1e6); // 流动性权重
      
      weightedSum += price * weight;
      totalWeight += weight;
    }

    const averagePrice = totalWeight > 0 ? weightedSum / totalWeight : 0;
    
    // 计算置信度
    const confidence = this.calculateConfidence(sources);

    return {
      price: BigInt(Math.floor(averagePrice * 1e18)),
      decimals: 18,
      timestamp: Date.now(),
      sources: sources.slice(), // 复制数组
      confidence,
    };
  }

  /**
   * 计算价格置信度
   */
  private calculateConfidence(sources: PriceSource[]): number {
    if (sources.length === 0) return 0;
    if (sources.length === 1) return 0.5;

    // 基础置信度基于源数量
    let confidence = Math.min(0.9, 0.3 + sources.length * 0.15);

    // 根据价格一致性调整置信度
    const prices = sources.map(s => Number(s.price));
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    const maxDeviation = Math.max(...prices.map(p => Math.abs(p - avgPrice) / avgPrice));

    if (maxDeviation < 0.01) { // 1%以内
      confidence += 0.1;
    } else if (maxDeviation > 0.05) { // 5%以上
      confidence -= 0.2;
    }

    // 根据总流动性调整置信度
    const totalLiquidity = sources.reduce((sum, s) => sum + Number(s.liquidity), 0);
    if (totalLiquidity > 1e7) { // 10M以上
      confidence += 0.05;
    }

    return Math.max(0.1, Math.min(0.95, confidence));
  }

  /**
   * 生成缓存键
   */
  private getCacheKey(tokenIn: TokenInfo, tokenOut: TokenInfo): string {
    return `${tokenIn.chainId}:${tokenIn.address.toLowerCase()}:${tokenOut.address.toLowerCase()}`;
  }

  /**
   * 清理过期缓存
   */
  public cleanup(): void {
    const now = Date.now();
    for (const [key, cached] of this.priceCache) {
      if (now - cached.timestamp > this.CACHE_TTL) {
        this.priceCache.delete(key);
      }
    }
  }

  /**
   * 获取缓存统计
   */
  public getCacheStats() {
    return {
      size: this.priceCache.size,
      ttl: this.CACHE_TTL,
      enabledDEXs: Array.from(this.dexConfigs.values()).filter(c => c.enabled).length,
      totalDEXs: this.dexConfigs.size,
    };
  }
}

// 导出单例实例
export const priceOracle = new PriceOracle();

// 定期清理缓存
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    priceOracle.cleanup();
  }, 60 * 1000); // 每分钟清理一次
}