/**
 * Token Cache Service
 * 
 * 高效的代币元数据缓存系统
 * 支持多层缓存策略：内存缓存 + LocalStorage持久化
 * Requirements: 5.2, 5.6
 */

import type { TokenInfo } from '../types/tradingview.js';

interface CacheEntry {
  data: TokenInfo;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
  accessCount: number;
  lastAccessed: number;
}

interface CacheStats {
  hits: number;
  misses: number;
  evictions: number;
  totalRequests: number;
  hitRate: number;
}

interface CacheConfig {
  maxMemoryEntries: number;
  defaultTTL: number;
  persistentTTL: number;
  enablePersistence: boolean;
  enableCompression: boolean;
}

export class TokenCache {
  private memoryCache = new Map<string, CacheEntry>();
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    evictions: 0,
    totalRequests: 0,
    hitRate: 0,
  };

  private readonly config: CacheConfig = {
    maxMemoryEntries: 1000, // 最大内存缓存条目数
    defaultTTL: 5 * 60 * 1000, // 5分钟默认TTL
    persistentTTL: 24 * 60 * 60 * 1000, // 24小时持久化TTL
    enablePersistence: true, // 启用LocalStorage持久化
    enableCompression: false, // 暂不启用压缩
  };

  private readonly STORAGE_KEY = 'token_cache_v1';
  private readonly STATS_KEY = 'token_cache_stats_v1';

  constructor(config?: Partial<CacheConfig>) {
    if (config) {
      this.config = { ...this.config, ...config };
    }
    
    this.loadFromPersistentStorage();
    this.loadStats();
    this.startCleanupTimer();
  }

  /**
   * 获取代币信息
   * Requirements 5.6: 缓存代币元数据以减少API调用
   */
  get(key: string): TokenInfo | null {
    this.stats.totalRequests++;
    
    // 首先检查内存缓存
    const memoryEntry = this.memoryCache.get(key);
    if (memoryEntry && this.isEntryValid(memoryEntry)) {
      memoryEntry.accessCount++;
      memoryEntry.lastAccessed = Date.now();
      this.stats.hits++;
      this.updateHitRate();
      return memoryEntry.data;
    }

    // 检查持久化缓存
    if (this.config.enablePersistence) {
      const persistentData = this.getFromPersistentStorage(key);
      if (persistentData) {
        // 将持久化数据加载到内存缓存
        this.setInMemory(key, persistentData, this.config.defaultTTL);
        this.stats.hits++;
        this.updateHitRate();
        return persistentData;
      }
    }

    this.stats.misses++;
    this.updateHitRate();
    return null;
  }

  /**
   * 设置代币信息到缓存
   */
  set(key: string, data: TokenInfo, ttl?: number): void {
    const actualTTL = ttl || this.config.defaultTTL;
    
    // 设置到内存缓存
    this.setInMemory(key, data, actualTTL);
    
    // 设置到持久化缓存
    if (this.config.enablePersistence) {
      this.setToPersistentStorage(key, data, this.config.persistentTTL);
    }
  }

  /**
   * 批量设置
   */
  setMany(entries: Array<{ key: string; data: TokenInfo; ttl?: number }>): void {
    entries.forEach(({ key, data, ttl }) => {
      this.set(key, data, ttl);
    });
  }

  /**
   * 删除缓存条目
   */
  delete(key: string): boolean {
    const memoryDeleted = this.memoryCache.delete(key);
    
    if (this.config.enablePersistence) {
      this.deleteFromPersistentStorage(key);
    }
    
    return memoryDeleted;
  }

  /**
   * 清空所有缓存
   */
  clear(): void {
    this.memoryCache.clear();
    
    if (this.config.enablePersistence && typeof localStorage !== 'undefined' && typeof window !== 'undefined') {
      localStorage.removeItem(this.STORAGE_KEY);
    }
    
    this.resetStats();
  }

  /**
   * 获取缓存统计信息
   */
  getStats(): CacheStats {
    return { ...this.stats };
  }

  /**
   * 获取缓存大小信息
   */
  getSize(): { memory: number; persistent: number } {
    let persistentSize = 0;
    
    if (this.config.enablePersistence && typeof localStorage !== 'undefined' && typeof window !== 'undefined') {
      try {
        const data = localStorage.getItem(this.STORAGE_KEY);
        persistentSize = data ? JSON.parse(data).size || 0 : 0;
      } catch (error) {
        console.warn('Failed to get persistent cache size:', error);
      }
    }
    
    return {
      memory: this.memoryCache.size,
      persistent: persistentSize,
    };
  }

  /**
   * 手动触发缓存清理
   */
  cleanup(): void {
    this.cleanupMemoryCache();
    this.cleanupPersistentCache();
  }

  /**
   * 预热缓存 - 加载热门代币
   */
  async warmup(popularTokens: TokenInfo[]): Promise<void> {
    const entries = popularTokens.map(token => ({
      key: `${token.chainId}:${token.address.toLowerCase()}`,
      data: token,
      ttl: this.config.persistentTTL, // 热门代币使用更长的TTL
    }));
    
    this.setMany(entries);
  }

  /**
   * 私有方法：设置到内存缓存
   */
  private setInMemory(key: string, data: TokenInfo, ttl: number): void {
    // 检查是否需要清理空间
    if (this.memoryCache.size >= this.config.maxMemoryEntries) {
      this.evictLeastRecentlyUsed();
    }

    const entry: CacheEntry = {
      data,
      timestamp: Date.now(),
      ttl,
      accessCount: 1,
      lastAccessed: Date.now(),
    };

    this.memoryCache.set(key, entry);
  }

  /**
   * 私有方法：检查缓存条目是否有效
   */
  private isEntryValid(entry: CacheEntry): boolean {
    return Date.now() - entry.timestamp < entry.ttl;
  }

  /**
   * 私有方法：LRU淘汰策略
   */
  private evictLeastRecentlyUsed(): void {
    let oldestKey = '';
    let oldestTime = Date.now();

    for (const [key, entry] of this.memoryCache) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.memoryCache.delete(oldestKey);
      this.stats.evictions++;
    }
  }

  /**
   * 私有方法：清理过期的内存缓存
   */
  private cleanupMemoryCache(): void {
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.memoryCache) {
      if (!this.isEntryValid(entry)) {
        expiredKeys.push(key);
      }
    }

    expiredKeys.forEach(key => {
      this.memoryCache.delete(key);
      this.stats.evictions++;
    });
  }

  /**
   * 私有方法：从持久化存储获取
   */
  private getFromPersistentStorage(key: string): TokenInfo | null {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined') return null;

    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (!data) return null;

      const cache = JSON.parse(data);
      const entry = cache.entries[key];
      
      if (!entry) return null;
      
      // 检查是否过期
      if (Date.now() - entry.timestamp > this.config.persistentTTL) {
        return null;
      }

      return entry.data;
    } catch (error) {
      console.warn('Failed to read from persistent cache:', error);
      return null;
    }
  }

  /**
   * 私有方法：设置到持久化存储
   */
  private setToPersistentStorage(key: string, data: TokenInfo, ttl: number): void {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      const existingData = localStorage.getItem(this.STORAGE_KEY);
      const cache = existingData ? JSON.parse(existingData) : { entries: {}, size: 0 };

      cache.entries[key] = {
        data,
        timestamp: Date.now(),
        ttl,
      };
      
      cache.size = Object.keys(cache.entries).length;
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cache));
    } catch (error) {
      console.warn('Failed to write to persistent cache:', error);
    }
  }

  /**
   * 私有方法：从持久化存储删除
   */
  private deleteFromPersistentStorage(key: string): void {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (!data) return;

      const cache = JSON.parse(data);
      delete cache.entries[key];
      cache.size = Object.keys(cache.entries).length;
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cache));
    } catch (error) {
      console.warn('Failed to delete from persistent cache:', error);
    }
  }

  /**
   * 私有方法：加载持久化缓存到内存
   */
  private loadFromPersistentStorage(): void {
    if (!this.config.enablePersistence || typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (!data) return;

      const cache = JSON.parse(data);
      const now = Date.now();

      // 只加载未过期的条目
      for (const [key, entry] of Object.entries(cache.entries)) {
        const cacheEntry = entry as any;
        if (now - cacheEntry.timestamp < this.config.persistentTTL) {
          this.setInMemory(key, cacheEntry.data, this.config.defaultTTL);
        }
      }
    } catch (error) {
      console.warn('Failed to load from persistent cache:', error);
    }
  }

  /**
   * 私有方法：清理过期的持久化缓存
   */
  private cleanupPersistentCache(): void {
    if (!this.config.enablePersistence || typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (!data) return;

      const cache = JSON.parse(data);
      const now = Date.now();
      const validEntries: any = {};

      // 只保留未过期的条目
      for (const [key, entry] of Object.entries(cache.entries)) {
        const cacheEntry = entry as any;
        if (now - cacheEntry.timestamp < this.config.persistentTTL) {
          validEntries[key] = entry;
        }
      }

      cache.entries = validEntries;
      cache.size = Object.keys(validEntries).length;
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cache));
    } catch (error) {
      console.warn('Failed to cleanup persistent cache:', error);
    }
  }

  /**
   * 私有方法：加载统计信息
   */
  private loadStats(): void {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      const data = localStorage.getItem(this.STATS_KEY);
      if (data) {
        this.stats = { ...this.stats, ...JSON.parse(data) };
      }
    } catch (error) {
      console.warn('Failed to load cache stats:', error);
    }
  }

  /**
   * 私有方法：保存统计信息
   */
  private saveStats(): void {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined') return;

    try {
      localStorage.setItem(this.STATS_KEY, JSON.stringify(this.stats));
    } catch (error) {
      console.warn('Failed to save cache stats:', error);
    }
  }

  /**
   * 私有方法：重置统计信息
   */
  private resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      evictions: 0,
      totalRequests: 0,
      hitRate: 0,
    };
    this.saveStats();
  }

  /**
   * 私有方法：更新命中率
   */
  private updateHitRate(): void {
    this.stats.hitRate = this.stats.totalRequests > 0 
      ? this.stats.hits / this.stats.totalRequests 
      : 0;
    
    // 定期保存统计信息
    if (this.stats.totalRequests % 100 === 0) {
      this.saveStats();
    }
  }

  /**
   * 私有方法：启动清理定时器
   */
  private startCleanupTimer(): void {
    // 每5分钟清理一次过期缓存
    setInterval(() => {
      this.cleanup();
    }, 5 * 60 * 1000);
  }
}

// 导出单例实例
export const tokenCache = new TokenCache();