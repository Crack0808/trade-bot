/**
 * Historical Data Service
 * 
 * OHLCV历史数据聚合和存储服务
 * 支持多时间框架的历史数据查询和缓存
 * Requirements 7.2: 历史数据缓存机制
 */

import type { OHLCV, Timeframe, TokenInfo, HistoricalParams } from '../types/tradingview.js';
import { priceOracle } from './PriceOracle.js';

interface HistoricalDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
  liquidity: number;
}

interface DataRange {
  from: number;
  to: number;
  resolution: Timeframe;
}

interface CacheEntry {
  data: OHLCV[];
  timestamp: number;
  range: DataRange;
  accessCount: number;
  lastAccessed: number;
  size: number; // 数据大小（字节）
}

// K线数据来源信息
export interface KlineDataSource {
  source: 'geckoterminal' | 'mock';
  isRealData: boolean;
  poolAddress?: string;
  poolName?: string;
  lastUpdated: number;
}

// 后端 klines API 响应格式
interface KlinesApiResponse {
  tokenIn: string;
  tokenOut: string;
  chainId: number;
  timeframe: string;
  count: number;
  klines: Array<{
    timestamp: number;
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
  }>;
  source: 'geckoterminal' | 'mock';
  poolAddress?: string;
  poolName?: string;
  isRealData: boolean;
  lastUpdated: number;
}

// 缓存性能配置
interface CacheConfig {
  maxMemorySize: number; // 最大内存使用（字节）
  maxEntries: number; // 最大条目数
  enablePersistence: boolean; // 启用持久化
  compressionEnabled: boolean; // 启用压缩
  evictionStrategy: 'lru' | 'lfu' | 'ttl'; // 淘汰策略
}

export interface IHistoricalDataService {
  // 获取历史OHLCV数据
  getHistoricalData(params: HistoricalParams): Promise<OHLCV[]>;
  
  // 获取最新的价格数据点
  getLatestData(tokenIn: TokenInfo, tokenOut: TokenInfo, timeframe: Timeframe): Promise<OHLCV | null>;
  
  // 预加载热门交易对的历史数据
  preloadPopularPairs(pairs: Array<{ tokenIn: TokenInfo; tokenOut: TokenInfo }>, timeframes: Timeframe[]): Promise<void>;
  
  // 清理过期缓存
  cleanup(): void;
  
  // 获取缓存统计
  getCacheStats(): any;
  
  // 新增：缓存管理方法
  clearCache(): void;
  clearTokenPairCache(tokenIn: string, tokenOut: string, chainId: number): void;
  optimizeCache(): void;
  getCacheHealth(): any;
  
  // 新增：获取当前数据来源信息
  getCurrentDataSource(): KlineDataSource | null;
}

export class HistoricalDataService implements IHistoricalDataService {
  private cache = new Map<string, CacheEntry>();
  private persistentCache: Map<string, CacheEntry> | null = null;
  private currentMemoryUsage = 0; // 当前内存使用量（字节）
  
  // 当前数据来源信息
  private currentDataSource: KlineDataSource | null = null;
  
  // 缓存版本号 - 当数据格式或价格源变化时增加此版本号
  private static readonly CACHE_VERSION = 2;
  private static readonly CACHE_VERSION_KEY = 'historical_data_cache_version';
  
  private readonly CACHE_TTL = {
    '1m': 1 * 60 * 1000,      // 1分钟
    '5m': 5 * 60 * 1000,      // 5分钟
    '15m': 15 * 60 * 1000,    // 15分钟
    '1h': 60 * 60 * 1000,     // 1小时
    '4h': 4 * 60 * 60 * 1000, // 4小时
    '1d': 24 * 60 * 60 * 1000, // 1天
    '1w': 7 * 24 * 60 * 60 * 1000, // 1周
  };

  private readonly cacheConfig: CacheConfig = {
    maxMemorySize: 50 * 1024 * 1024, // 50MB
    maxEntries: 1000,
    enablePersistence: true,
    compressionEnabled: true,
    evictionStrategy: 'lru', // 默认使用LRU
  };

  private readonly MAX_DATA_POINTS = 5000; // 单次查询最大数据点数

  constructor(config?: Partial<CacheConfig>) {
    if (config) {
      Object.assign(this.cacheConfig, config);
    }

    // 检查缓存版本，如果版本不匹配则清除所有缓存
    this.checkCacheVersion();

    // 初始化持久化缓存
    if (this.cacheConfig.enablePersistence && typeof localStorage !== 'undefined') {
      this.initializePersistentCache();
    }

    // 定期优化缓存
    if (typeof setInterval !== 'undefined') {
      setInterval(() => {
        this.optimizeCache();
      }, 5 * 60 * 1000); // 每5分钟优化一次
    }
  }

  /**
   * 检查缓存版本，如果版本不匹配则清除所有缓存
   */
  private checkCacheVersion(): void {
    if (typeof localStorage === 'undefined') return;
    
    const storedVersion = localStorage.getItem(HistoricalDataService.CACHE_VERSION_KEY);
    const currentVersion = HistoricalDataService.CACHE_VERSION.toString();
    
    if (storedVersion !== currentVersion) {
      console.log(`Cache version mismatch (stored: ${storedVersion}, current: ${currentVersion}). Clearing all historical data cache...`);
      
      // 清除所有历史数据缓存
      const keys = Object.keys(localStorage);
      let clearedCount = 0;
      keys.forEach(key => {
        if (key.startsWith('historical_data_')) {
          localStorage.removeItem(key);
          clearedCount++;
        }
      });
      
      // 更新版本号
      localStorage.setItem(HistoricalDataService.CACHE_VERSION_KEY, currentVersion);
      console.log(`Cleared ${clearedCount} cached entries. Cache version updated to ${currentVersion}`);
    }
  }

  /**
   * 获取历史OHLCV数据
   * Requirements 2.5: OHLCV数据聚合和存储
   * Requirements 7.2: 历史数据缓存机制
   */
  async getHistoricalData(params: HistoricalParams): Promise<OHLCV[]> {
    const cacheKey = this.getCacheKey(params);
    
    // 检查内存缓存
    let cached = this.cache.get(cacheKey);
    if (cached && this.isCacheValid(cached, params.timeframe)) {
      // 更新访问统计
      cached.accessCount++;
      cached.lastAccessed = Date.now();
      
      // 过滤缓存数据到请求的时间范围
      return this.filterDataByRange(cached.data, params.from, params.to);
    }

    // 检查持久化缓存
    if (!cached && this.persistentCache) {
      cached = await this.loadFromPersistentCache(cacheKey);
      if (cached && this.isCacheValid(cached, params.timeframe)) {
        // 将数据加载到内存缓存
        this.cache.set(cacheKey, cached);
        this.currentMemoryUsage += cached.size;
        
        return this.filterDataByRange(cached.data, params.from, params.to);
      }
    }

    try {
      // 从数据源获取历史数据
      const data = await this.fetchHistoricalData(params);
      
      // 验证数据完整性
      const validatedData = this.validateOHLCVData(data);
      
      // 缓存数据
      await this.cacheData(cacheKey, validatedData, params);
      
      return this.filterDataByRange(validatedData, params.from, params.to);

    } catch (error) {
      console.error('Failed to fetch historical data:', error);
      
      // 尝试返回缓存的数据，即使过期
      if (cached) {
        console.warn('Returning stale cached data due to fetch failure');
        return this.filterDataByRange(cached.data, params.from, params.to);
      }
      
      throw error;
    }
  }

  /**
   * 获取最新的价格数据点
   */
  async getLatestData(tokenIn: TokenInfo, tokenOut: TokenInfo, timeframe: Timeframe): Promise<OHLCV | null> {
    try {
      // 获取当前价格
      const currentQuote = await priceOracle.getPrice(tokenIn, tokenOut);
      const currentPrice = Number(currentQuote.price) / Math.pow(10, currentQuote.decimals);
      
      // 计算时间框架的开始时间
      const now = Date.now();
      const timeframeMs = this.getTimeframeMs(timeframe);
      const periodStart = Math.floor(now / timeframeMs) * timeframeMs;
      
      // 尝试从缓存获取该时间段的数据
      const params: HistoricalParams = {
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        chainId: tokenIn.chainId,
        timeframe,
        from: periodStart,
        to: now,
        limit: 1,
      };
      
      const existingData = await this.getHistoricalData(params);
      
      if (existingData.length > 0) {
        const latest = existingData[existingData.length - 1];
        
        // 更新最新价格作为收盘价
        return {
          ...latest,
          close: currentPrice,
          high: Math.max(latest.high, currentPrice),
          low: Math.min(latest.low, currentPrice),
          timestamp: now,
        };
      }
      
      // 如果没有历史数据，创建新的数据点
      return {
        timestamp: periodStart,
        open: currentPrice,
        high: currentPrice,
        low: currentPrice,
        close: currentPrice,
        volume: 0, // 需要从DEX获取实际成交量
      };

    } catch (error) {
      console.error('Failed to get latest data:', error);
      return null;
    }
  }

  /**
   * 预加载热门交易对的历史数据
   */
  async preloadPopularPairs(
    pairs: Array<{ tokenIn: TokenInfo; tokenOut: TokenInfo }>,
    timeframes: Timeframe[]
  ): Promise<void> {
    const preloadPromises: Promise<void>[] = [];
    
    for (const pair of pairs) {
      for (const timeframe of timeframes) {
        const promise = this.preloadPairData(pair.tokenIn, pair.tokenOut, timeframe);
        preloadPromises.push(promise);
      }
    }
    
    // 并行预加载，但不等待全部完成
    Promise.allSettled(preloadPromises).then(results => {
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;
      console.log(`Preloaded ${successful} datasets, ${failed} failed`);
    });
  }

  /**
   * 清理过期缓存
   * Requirements 7.2: 历史数据缓存机制
   */
  cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];
    
    for (const [key, entry] of this.cache) {
      const timeframe = this.extractTimeframeFromKey(key);
      const ttl = this.CACHE_TTL[timeframe] || this.CACHE_TTL['1h'];
      
      if (now - entry.timestamp > ttl) {
        keysToDelete.push(key);
        this.currentMemoryUsage -= entry.size;
      }
    }
    
    keysToDelete.forEach(key => this.cache.delete(key));
    
    // 如果缓存仍然太大，使用配置的淘汰策略
    if (this.cache.size > this.cacheConfig.maxEntries || 
        this.currentMemoryUsage > this.cacheConfig.maxMemorySize) {
      this.evictEntries();
    }
  }

  /**
   * 清空所有缓存
   */
  clearCache(): void {
    this.cache.clear();
    this.currentMemoryUsage = 0;
    
    // 清空持久化缓存
    if (this.persistentCache) {
      this.persistentCache.clear();
      if (typeof localStorage !== 'undefined') {
        const keys = Object.keys(localStorage);
        keys.forEach(key => {
          if (key.startsWith('historical_data_')) {
            localStorage.removeItem(key);
          }
        });
      }
    }
  }

  /**
   * 清除特定代币对的缓存
   * 用于在代币变化时强制刷新数据
   */
  clearTokenPairCache(tokenIn: string, tokenOut: string, chainId: number): void {
    const keysToDelete: string[] = [];
    const prefix = `${chainId}:${tokenIn.toLowerCase()}:${tokenOut.toLowerCase()}`;
    
    for (const key of this.cache.keys()) {
      if (key.toLowerCase().startsWith(prefix.toLowerCase())) {
        const entry = this.cache.get(key);
        if (entry) {
          this.currentMemoryUsage -= entry.size;
        }
        keysToDelete.push(key);
      }
    }
    
    keysToDelete.forEach(key => this.cache.delete(key));
    
    // 清除持久化缓存 - 使用更宽松的匹配
    if (typeof localStorage !== 'undefined') {
      const storageKeys = Object.keys(localStorage);
      const tokenInLower = tokenIn.toLowerCase();
      const tokenOutLower = tokenOut.toLowerCase();
      
      storageKeys.forEach(key => {
        // 检查是否是历史数据缓存，并且包含该代币对
        if (key.startsWith('historical_data_')) {
          const keyLower = key.toLowerCase();
          if (keyLower.includes(tokenInLower) && keyLower.includes(tokenOutLower) && keyLower.includes(`:${chainId}:`)) {
            localStorage.removeItem(key);
            console.log(`Removed localStorage key: ${key}`);
          }
        }
      });
    }
    
    // 清除 persistentCache Map
    if (this.persistentCache) {
      const persistentKeysToDelete: string[] = [];
      for (const key of this.persistentCache.keys()) {
        if (key.toLowerCase().startsWith(prefix.toLowerCase())) {
          persistentKeysToDelete.push(key);
        }
      }
      persistentKeysToDelete.forEach(key => this.persistentCache!.delete(key));
    }
    
    console.log(`Cleared ${keysToDelete.length} cache entries for ${tokenIn}/${tokenOut} on chain ${chainId}`);
  }

  /**
   * 优化缓存
   * Requirements 7.2: 历史数据缓存机制
   */
  optimizeCache(): void {
    // 清理过期条目
    this.cleanup();
    
    // 压缩数据（如果启用）
    if (this.cacheConfig.compressionEnabled) {
      this.compressCache();
    }
    
    // 将热数据持久化
    if (this.cacheConfig.enablePersistence) {
      this.persistHotData();
    }
    
    console.log(`Cache optimized: ${this.cache.size} entries, ${Math.round(this.currentMemoryUsage / 1024 / 1024)}MB`);
  }

  /**
   * 获取缓存健康状态
   */
  getCacheHealth(): any {
    const totalEntries = this.cache.size;
    const memoryUsageMB = Math.round(this.currentMemoryUsage / 1024 / 1024);
    const maxMemoryMB = Math.round(this.cacheConfig.maxMemorySize / 1024 / 1024);
    
    const health = {
      status: 'healthy' as 'healthy' | 'warning' | 'critical',
      memoryUsage: {
        current: memoryUsageMB,
        max: maxMemoryMB,
        percentage: Math.round((this.currentMemoryUsage / this.cacheConfig.maxMemorySize) * 100),
      },
      entries: {
        current: totalEntries,
        max: this.cacheConfig.maxEntries,
        percentage: Math.round((totalEntries / this.cacheConfig.maxEntries) * 100),
      },
      hitRate: this.calculateHitRate(),
      averageAccessCount: this.calculateAverageAccessCount(),
    };
    
    // 确定健康状态
    if (health.memoryUsage.percentage > 90 || health.entries.percentage > 90) {
      health.status = 'critical';
    } else if (health.memoryUsage.percentage > 75 || health.entries.percentage > 75) {
      health.status = 'warning';
    }
    
    return health;
  }

  /**
   * 获取缓存统计
   */
  getCacheStats() {
    const stats = {
      totalEntries: this.cache.size,
      maxEntries: this.cacheConfig.maxEntries,
      memoryUsage: {
        current: this.currentMemoryUsage,
        max: this.cacheConfig.maxMemorySize,
        percentage: Math.round((this.currentMemoryUsage / this.cacheConfig.maxMemorySize) * 100),
      },
      byTimeframe: {} as Record<string, number>,
      totalDataPoints: 0,
      oldestEntry: 0,
      newestEntry: 0,
      hitRate: this.calculateHitRate(),
      config: this.cacheConfig,
    };
    
    let oldestTimestamp = Date.now();
    let newestTimestamp = 0;
    
    for (const [key, entry] of this.cache) {
      const timeframe = this.extractTimeframeFromKey(key);
      stats.byTimeframe[timeframe] = (stats.byTimeframe[timeframe] || 0) + 1;
      stats.totalDataPoints += entry.data.length;
      
      if (entry.timestamp < oldestTimestamp) {
        oldestTimestamp = entry.timestamp;
      }
      if (entry.timestamp > newestTimestamp) {
        newestTimestamp = entry.timestamp;
      }
    }
    
    stats.oldestEntry = oldestTimestamp;
    stats.newestEntry = newestTimestamp;
    
    return stats;
  }

  /**
   * 获取当前数据来源信息
   * 用于UI显示数据来源指示器
   */
  getCurrentDataSource(): KlineDataSource | null {
    return this.currentDataSource;
  }

  /**
   * 从数据源获取历史数据
   */
  private async fetchHistoricalData(params: HistoricalParams): Promise<OHLCV[]> {
    // 尝试从后端 API 获取真实数据
    try {
      const response = await fetch(
        `http://localhost:3001/api/trading-bot/market/klines?` +
        `tokenIn=${params.tokenIn}&` +
        `tokenOut=${params.tokenOut}&` +
        `chainId=${params.chainId}&` +
        `timeframe=${params.timeframe}&` +
        `limit=${params.limit || 100}`
      );
      
      if (response.ok) {
        const data: KlinesApiResponse = await response.json();
        if (data.klines && data.klines.length > 0) {
          // 更新数据来源信息
          this.currentDataSource = {
            source: data.source,
            isRealData: data.isRealData,
            poolAddress: data.poolAddress,
            poolName: data.poolName,
            lastUpdated: data.lastUpdated,
          };
          
          console.log(`[HistoricalDataService] Data source: ${data.source}, isRealData: ${data.isRealData}, pool: ${data.poolName || 'N/A'}`);
          
          // 转换后端数据格式为 OHLCV
          return data.klines.map((k) => ({
            timestamp: k.timestamp * 1000, // 转换为毫秒
            open: parseFloat(k.open),
            high: parseFloat(k.high),
            low: parseFloat(k.low),
            close: parseFloat(k.close),
            volume: parseFloat(k.volume),
          }));
        }
      }
    } catch (error) {
      console.warn('Failed to fetch from backend API, falling back to mock data:', error);
    }
    
    // 回退到模拟数据
    this.currentDataSource = {
      source: 'mock',
      isRealData: false,
      lastUpdated: Date.now(),
    };
    
    return this.generateMockHistoricalData(params);
  }

  /**
   * 生成模拟历史数据
   */
  private generateMockHistoricalData(params: HistoricalParams): OHLCV[] {
    const timeframeMs = this.getTimeframeMs(params.timeframe);
    const dataPoints: OHLCV[] = [];
    
    // 计算需要生成的数据点数量
    const totalPeriods = Math.min(
      Math.floor((params.to - params.from) / timeframeMs),
      params.limit || this.MAX_DATA_POINTS
    );
    
    // 基础价格（模拟）
    let basePrice = this.getBaseMockPrice(params.tokenIn, params.tokenOut);
    
    for (let i = 0; i < totalPeriods; i++) {
      const timestamp = params.from + i * timeframeMs;
      
      // 模拟价格波动
      const volatility = 0.02; // 2%波动
      const trend = (Math.random() - 0.5) * 0.001; // 轻微趋势
      
      const open = basePrice;
      const priceChange = (Math.random() - 0.5) * volatility;
      const high = open * (1 + Math.abs(priceChange) + Math.random() * 0.01);
      const low = open * (1 - Math.abs(priceChange) - Math.random() * 0.01);
      const close = open * (1 + priceChange + trend);
      
      // 模拟成交量
      const baseVolume = 1000000; // 1M base volume
      const volumeVariation = (Math.random() * 0.5 + 0.5); // 0.5x to 1.5x
      const volume = baseVolume * volumeVariation;
      
      dataPoints.push({
        timestamp,
        open,
        high,
        low,
        close,
        volume,
      });
      
      basePrice = close; // 下一个周期的开盘价
    }
    
    return dataPoints;
  }

  /**
   * 获取基础模拟价格
   */
  private getBaseMockPrice(tokenInAddress: string, tokenOutAddress: string): number {
    // 简化的价格映射 - 支持地址和符号
    const priceMap: Record<string, number> = {
      // 地址映射 (小写)
      '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': 2500, // WETH (Ethereum)
      '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 1,    // USDC (Ethereum)
      '0xdac17f958d2ee523a2206206994597c13d831ec7': 1,    // USDT
      '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599': 45000, // WBTC
      '0x6b175474e89094c44da98b954eescdecb5be3830': 1,    // DAI
      '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984': 8,    // UNI
      // 符号映射 (大写)
      'WETH': 2500,
      'ETH': 2500,
      'USDC': 1,
      'USDT': 1,
      'DAI': 1,
      'WBTC': 45000,
      'BTC': 45000,
      'UNI': 8,
      'WBNB': 300,
      'BNB': 300,
      'WMATIC': 0.8,
      'MATIC': 0.8,
      'LINK': 15,
      'AAVE': 100,
    };
    
    // 尝试匹配地址（小写）或符号（大写）
    const inKey = tokenInAddress.toLowerCase().startsWith('0x') 
      ? tokenInAddress.toLowerCase() 
      : tokenInAddress.toUpperCase();
    const outKey = tokenOutAddress.toLowerCase().startsWith('0x') 
      ? tokenOutAddress.toLowerCase() 
      : tokenOutAddress.toUpperCase();
    
    const inPrice = priceMap[inKey] || 100;
    const outPrice = priceMap[outKey] || 1;
    
    console.log('getBaseMockPrice:', { tokenIn: tokenInAddress, tokenOut: tokenOutAddress, inKey, outKey, inPrice, outPrice, result: inPrice / outPrice });
    
    return inPrice / outPrice;
  }

  /**
   * 验证OHLCV数据完整性
   * Requirements 1.3: 数据完整性验证
   */
  private validateOHLCVData(data: OHLCV[]): OHLCV[] {
    return data.filter(candle => {
      // 基本数据验证
      if (!candle || typeof candle.timestamp !== 'number') {
        return false;
      }
      
      // 价格数据验证
      if (candle.open <= 0 || candle.high <= 0 || candle.low <= 0 || candle.close <= 0) {
        return false;
      }
      
      // OHLC关系验证
      if (candle.high < Math.max(candle.open, candle.close) ||
          candle.low > Math.min(candle.open, candle.close)) {
        return false;
      }
      
      // 成交量验证
      if (candle.volume < 0) {
        return false;
      }
      
      return true;
    }).sort((a, b) => a.timestamp - b.timestamp); // 确保时间顺序
  }

  /**
   * 预加载单个交易对数据
   */
  private async preloadPairData(tokenIn: TokenInfo, tokenOut: TokenInfo, timeframe: Timeframe): Promise<void> {
    try {
      const now = Date.now();
      const timeframeMs = this.getTimeframeMs(timeframe);
      const periodsToLoad = this.getPreloadPeriods(timeframe);
      
      const params: HistoricalParams = {
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        chainId: tokenIn.chainId,
        timeframe,
        from: now - periodsToLoad * timeframeMs,
        to: now,
        limit: periodsToLoad,
      };
      
      await this.getHistoricalData(params);
    } catch (error) {
      console.warn(`Failed to preload data for ${tokenIn.symbol}/${tokenOut.symbol} ${timeframe}:`, error);
    }
  }

  /**
   * 获取预加载周期数
   */
  private getPreloadPeriods(timeframe: Timeframe): number {
    const preloadPeriods = {
      '1m': 1440,  // 24小时
      '5m': 288,   // 24小时
      '15m': 96,   // 24小时
      '1h': 168,   // 7天
      '4h': 180,   // 30天
      '1d': 365,   // 1年
      '1w': 104,   // 2年
    };
    
    return preloadPeriods[timeframe] || 100;
  }

  /**
   * 获取时间框架的毫秒数
   */
  private getTimeframeMs(timeframe: Timeframe): number {
    const timeframes = {
      '1m': 60 * 1000,
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '4h': 4 * 60 * 60 * 1000,
      '1d': 24 * 60 * 60 * 1000,
      '1w': 7 * 24 * 60 * 60 * 1000,
    };
    
    return timeframes[timeframe] || timeframes['1h'];
  }

  /**
   * 生成缓存键
   */
  private getCacheKey(params: HistoricalParams): string {
    return `${params.chainId}:${params.tokenIn}:${params.tokenOut}:${params.timeframe}`;
  }

  /**
   * 从缓存键提取时间框架
   */
  private extractTimeframeFromKey(key: string): Timeframe {
    const parts = key.split(':');
    return (parts[parts.length - 1] as Timeframe) || '1h';
  }

  /**
   * 检查缓存是否有效
   */
  private isCacheValid(cached: CacheEntry, timeframe: Timeframe): boolean {
    const now = Date.now();
    const ttl = this.CACHE_TTL[timeframe] || this.CACHE_TTL['1h'];
    
    return now - cached.timestamp < ttl;
  }

  /**
   * 缓存数据
   * Requirements 7.2: 历史数据缓存机制
   */
  private async cacheData(key: string, data: OHLCV[], params: HistoricalParams): Promise<void> {
    const now = Date.now();
    const dataSize = this.calculateDataSize(data);
    
    const entry: CacheEntry = {
      data: data.slice(), // 复制数组
      timestamp: now,
      range: {
        from: params.from,
        to: params.to,
        resolution: params.timeframe,
      },
      accessCount: 1,
      lastAccessed: now,
      size: dataSize,
    };

    // 检查是否需要淘汰条目
    if (this.currentMemoryUsage + dataSize > this.cacheConfig.maxMemorySize ||
        this.cache.size >= this.cacheConfig.maxEntries) {
      this.evictEntries();
    }

    // 添加到内存缓存
    this.cache.set(key, entry);
    this.currentMemoryUsage += dataSize;
    
    // 异步持久化热数据
    if (this.cacheConfig.enablePersistence && this.shouldPersist(entry)) {
      this.persistToCacheAsync(key, entry).catch(error => {
        console.warn('Failed to persist cache entry:', error);
      });
    }
  }

  /**
   * 计算数据大小（字节）
   */
  private calculateDataSize(data: OHLCV[]): number {
    // 估算：每个OHLCV条目约80字节（6个数字 + 对象开销）
    return data.length * 80;
  }

  /**
   * 淘汰缓存条目
   */
  private evictEntries(): void {
    const entries = Array.from(this.cache.entries());
    
    // 根据配置的策略排序
    let sortedEntries: Array<[string, CacheEntry]>;
    
    switch (this.cacheConfig.evictionStrategy) {
      case 'lfu': // Least Frequently Used
        sortedEntries = entries.sort((a, b) => a[1].accessCount - b[1].accessCount);
        break;
      case 'ttl': // Time To Live
        sortedEntries = entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        break;
      case 'lru': // Least Recently Used (默认)
      default:
        sortedEntries = entries.sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);
        break;
    }
    
    // 删除最不重要的条目，直到满足限制
    const targetEntries = Math.floor(this.cacheConfig.maxEntries * 0.8); // 删除到80%
    const targetMemory = Math.floor(this.cacheConfig.maxMemorySize * 0.8);
    
    let deletedCount = 0;
    for (const [key, entry] of sortedEntries) {
      if (this.cache.size <= targetEntries && this.currentMemoryUsage <= targetMemory) {
        break;
      }
      
      this.cache.delete(key);
      this.currentMemoryUsage -= entry.size;
      deletedCount++;
    }
    
    if (deletedCount > 0) {
      console.log(`Evicted ${deletedCount} cache entries`);
    }
  }

  /**
   * 初始化持久化缓存
   */
  private initializePersistentCache(): void {
    if (typeof localStorage === 'undefined') return;
    
    this.persistentCache = new Map();
    
    // 加载现有的持久化数据
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
      if (key.startsWith('historical_data_')) {
        try {
          const data = localStorage.getItem(key);
          if (data) {
            const entry = JSON.parse(data) as CacheEntry;
            const cacheKey = key.replace('historical_data_', '');
            this.persistentCache!.set(cacheKey, entry);
          }
        } catch (error) {
          console.warn(`Failed to load persistent cache entry ${key}:`, error);
          localStorage.removeItem(key);
        }
      }
    });
    
    console.log(`Loaded ${this.persistentCache.size} entries from persistent cache`);
  }

  /**
   * 从持久化缓存加载数据
   */
  private async loadFromPersistentCache(key: string): Promise<CacheEntry | null> {
    if (!this.persistentCache || typeof localStorage === 'undefined') {
      return null;
    }

    try {
      const storageKey = `historical_data_${key}`;
      const data = localStorage.getItem(storageKey);
      
      if (data) {
        const entry = JSON.parse(data) as CacheEntry;
        // 更新访问统计
        entry.accessCount++;
        entry.lastAccessed = Date.now();
        
        return entry;
      }
    } catch (error) {
      console.warn(`Failed to load from persistent cache: ${key}`, error);
    }
    
    return null;
  }

  /**
   * 异步持久化缓存条目
   */
  private async persistToCacheAsync(key: string, entry: CacheEntry): Promise<void> {
    if (!this.cacheConfig.enablePersistence || typeof localStorage === 'undefined') {
      return;
    }

    try {
      const storageKey = `historical_data_${key}`;
      const data = JSON.stringify(entry);
      
      // 检查localStorage空间
      const estimatedSize = data.length * 2; // UTF-16编码
      if (this.getLocalStorageUsage() + estimatedSize > 5 * 1024 * 1024) { // 5MB限制
        this.cleanupPersistentCache();
      }
      
      localStorage.setItem(storageKey, data);
    } catch (error) {
      console.warn(`Failed to persist cache entry: ${key}`, error);
    }
  }

  /**
   * 持久化热数据
   */
  private persistHotData(): void {
    if (!this.cacheConfig.enablePersistence) return;

    const hotEntries = Array.from(this.cache.entries())
      .filter(([_, entry]) => entry.accessCount > 2) // 访问超过2次的数据
      .sort((a, b) => b[1].accessCount - a[1].accessCount)
      .slice(0, 50); // 最多持久化50个热数据

    hotEntries.forEach(([key, entry]) => {
      this.persistToCacheAsync(key, entry).catch(error => {
        console.warn('Failed to persist hot data:', error);
      });
    });
  }

  /**
   * 压缩缓存数据
   */
  private compressCache(): void {
    // 简单的压缩策略：合并相邻的时间段数据
    const entries = Array.from(this.cache.entries());
    
    entries.forEach(([key, entry]) => {
      if (entry.data.length > 1000) { // 只压缩大数据集
        const compressed = this.compressOHLCVData(entry.data);
        if (compressed.length < entry.data.length) {
          entry.data = compressed;
          const newSize = this.calculateDataSize(compressed);
          this.currentMemoryUsage -= (entry.size - newSize);
          entry.size = newSize;
        }
      }
    });
  }

  /**
   * 压缩OHLCV数据
   */
  private compressOHLCVData(data: OHLCV[]): OHLCV[] {
    // 简单的压缩：移除重复的价格点
    const compressed: OHLCV[] = [];
    let lastCandle: OHLCV | null = null;
    
    for (const candle of data) {
      if (!lastCandle || 
          Math.abs(candle.close - lastCandle.close) / lastCandle.close > 0.001 || // 0.1%变化
          candle.volume > 0) { // 有成交量
        compressed.push(candle);
        lastCandle = candle;
      }
    }
    
    return compressed;
  }

  /**
   * 判断是否应该持久化条目
   */
  private shouldPersist(entry: CacheEntry): boolean {
    // 持久化策略：
    // 1. 访问次数超过1次
    // 2. 数据量较大（超过100个数据点）
    // 3. 时间框架为小时级别或以上
    return entry.accessCount > 1 || 
           entry.data.length > 100 ||
           ['1h', '4h', '1d', '1w'].includes(entry.range.resolution);
  }

  /**
   * 计算缓存命中率
   */
  private calculateHitRate(): number {
    let totalAccess = 0;
    let totalHits = 0;
    
    for (const entry of this.cache.values()) {
      totalAccess += entry.accessCount;
      if (entry.accessCount > 1) {
        totalHits += entry.accessCount - 1; // 第一次访问不算命中
      }
    }
    
    return totalAccess > 0 ? Math.round((totalHits / totalAccess) * 100) : 0;
  }

  /**
   * 计算平均访问次数
   */
  private calculateAverageAccessCount(): number {
    if (this.cache.size === 0) return 0;
    
    const totalAccess = Array.from(this.cache.values())
      .reduce((sum, entry) => sum + entry.accessCount, 0);
    
    return Math.round(totalAccess / this.cache.size * 100) / 100;
  }

  /**
   * 获取localStorage使用量
   */
  private getLocalStorageUsage(): number {
    if (typeof localStorage === 'undefined') return 0;
    
    let total = 0;
    for (const key in localStorage) {
      if (localStorage.hasOwnProperty(key)) {
        total += localStorage[key].length + key.length;
      }
    }
    
    return total * 2; // UTF-16编码
  }

  /**
   * 清理持久化缓存
   */
  private cleanupPersistentCache(): void {
    if (typeof localStorage === 'undefined') return;
    
    const keys = Object.keys(localStorage);
    const cacheKeys = keys.filter(key => key.startsWith('historical_data_'));
    
    // 删除最旧的条目
    cacheKeys.sort().slice(0, Math.floor(cacheKeys.length * 0.3)).forEach(key => {
      localStorage.removeItem(key);
    });
  }

  /**
   * 按时间范围过滤数据
   */
  private filterDataByRange(data: OHLCV[], from: number, to: number): OHLCV[] {
    return data.filter(candle => candle.timestamp >= from && candle.timestamp <= to);
  }
}

// 导出单例实例
export const historicalDataService = new HistoricalDataService();

// 定期清理缓存
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    historicalDataService.cleanup();
  }, 5 * 60 * 1000); // 每5分钟清理一次
}