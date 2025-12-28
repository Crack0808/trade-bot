/**
 * GeckoTerminal Provider Service
 * 
 * Fetches real historical OHLCV data from GeckoTerminal API
 * Implements rate limiting, caching, and fallback mechanisms
 */

import {
  CHAIN_ID_TO_GECKO_NETWORK,
  TIMEFRAME_TO_GECKO_AGGREGATE,
  DEFAULT_GECKO_CONFIG,
  GeckoTerminalError,
  GeckoErrorCode,
  type GeckoTerminalConfig,
  type GeckoPoolInfo,
  type GeckoPoolSearchResponse,
  type GeckoOHLCVResponse,
  type NormalizedOHLCV,
  type OHLCVResult,
  type GeckoNetwork,
} from '../types/geckoterminal.js';

/**
 * Simple rate limiter implementation
 */
class RateLimiter {
  private timestamps: number[] = [];
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequestsPerMinute: number) {
    this.maxRequests = maxRequestsPerMinute;
    this.windowMs = 60 * 1000; // 1 minute
  }

  async waitForSlot(): Promise<void> {
    const now = Date.now();
    
    // Remove timestamps outside the window
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);
    
    if (this.timestamps.length >= this.maxRequests) {
      // Calculate wait time
      const oldestTimestamp = this.timestamps[0];
      const waitTime = this.windowMs - (now - oldestTimestamp) + 100; // Add 100ms buffer
      
      console.log(`[GeckoTerminal] Rate limit reached, waiting ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      
      // Recursively check again
      return this.waitForSlot();
    }
    
    this.timestamps.push(now);
  }
}

/**
 * Cache entry with TTL
 */
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

/**
 * GeckoTerminal Provider
 * 
 * Provides methods to fetch pool information and OHLCV data
 */
export class GeckoTerminalProvider {
  private config: GeckoTerminalConfig;
  private rateLimiter: RateLimiter;
  private poolCache: Map<string, CacheEntry<GeckoPoolInfo>> = new Map();
  private ohlcvCache: Map<string, CacheEntry<NormalizedOHLCV[]>> = new Map();

  constructor(config?: Partial<GeckoTerminalConfig>) {
    this.config = { ...DEFAULT_GECKO_CONFIG, ...config };
    this.rateLimiter = new RateLimiter(this.config.rateLimitPerMinute);
  }

  /**
   * Check if a chain is supported
   */
  isChainSupported(chainId: number): boolean {
    return chainId in CHAIN_ID_TO_GECKO_NETWORK;
  }

  /**
   * Get GeckoTerminal network name from chain ID
   */
  getNetworkName(chainId: number): GeckoNetwork | null {
    return (CHAIN_ID_TO_GECKO_NETWORK[chainId] as GeckoNetwork) || null;
  }

  /**
   * Find the best pool for a token
   */
  async findPool(tokenAddress: string, chainId: number): Promise<GeckoPoolInfo | null> {
    const network = this.getNetworkName(chainId);
    if (!network) {
      console.log(`[GeckoTerminal] Chain ${chainId} not supported`);
      return null;
    }

    // Check cache first
    const cacheKey = `pool:${network}:${tokenAddress.toLowerCase()}`;
    const cached = this.poolCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      console.log(`[GeckoTerminal] Pool cache hit for ${tokenAddress}`);
      return cached.data;
    }

    try {
      await this.rateLimiter.waitForSlot();

      // Search for pools containing this token
      const url = `${this.config.baseUrl}/search/pools?query=${tokenAddress}&network=${network}`;
      console.log(`[GeckoTerminal] Searching pools: ${url}`);

      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new GeckoTerminalError('Rate limited', GeckoErrorCode.RATE_LIMITED);
        }
        throw new GeckoTerminalError(
          `API error: ${response.status}`,
          GeckoErrorCode.API_ERROR,
          { status: response.status }
        );
      }

      const data = await response.json() as GeckoPoolSearchResponse;

      if (!data.data || data.data.length === 0) {
        console.log(`[GeckoTerminal] No pools found for ${tokenAddress} on ${network}`);
        return null;
      }

      // Find the pool with highest liquidity
      let bestPool = data.data[0];
      let bestLiquidity = parseFloat(bestPool.attributes.reserve_in_usd || '0');

      for (const pool of data.data) {
        const liquidity = parseFloat(pool.attributes.reserve_in_usd || '0');
        if (liquidity > bestLiquidity) {
          bestPool = pool;
          bestLiquidity = liquidity;
        }
      }

      // Parse pool info
      const poolInfo: GeckoPoolInfo = {
        address: bestPool.attributes.address,
        name: bestPool.attributes.name,
        network,
        dex: bestPool.relationships?.dex?.data?.id?.split('_')[1] || 'unknown',
        baseToken: {
          address: '',
          symbol: bestPool.attributes.name.split(' / ')[0] || '',
          name: '',
        },
        quoteToken: {
          address: '',
          symbol: bestPool.attributes.name.split(' / ')[1] || '',
          name: '',
        },
        priceUsd: parseFloat(bestPool.attributes.base_token_price_usd || '0'),
        reserveUsd: bestLiquidity,
        volume24h: parseFloat(bestPool.attributes.volume_usd?.h24 || '0'),
        priceChange24h: parseFloat(bestPool.attributes.price_change_percentage?.h24 || '0'),
      };

      // Cache the result
      this.poolCache.set(cacheKey, {
        data: poolInfo,
        timestamp: Date.now(),
        ttl: this.config.cachePoolsTTL,
      });

      console.log(`[GeckoTerminal] Found pool: ${poolInfo.name} (${poolInfo.address}) with $${bestLiquidity.toLocaleString()} liquidity`);
      return poolInfo;

    } catch (error) {
      if (error instanceof GeckoTerminalError) {
        throw error;
      }
      console.error(`[GeckoTerminal] Error finding pool:`, error);
      return null;
    }
  }

  /**
   * Get OHLCV data for a pool
   */
  async getOHLCV(
    poolAddress: string,
    chainId: number,
    timeframe: string,
    limit: number = 100
  ): Promise<NormalizedOHLCV[]> {
    const network = this.getNetworkName(chainId);
    if (!network) {
      throw new GeckoTerminalError(
        `Chain ${chainId} not supported`,
        GeckoErrorCode.NETWORK_NOT_SUPPORTED
      );
    }

    const aggregate = TIMEFRAME_TO_GECKO_AGGREGATE[timeframe];
    if (!aggregate) {
      console.warn(`[GeckoTerminal] Unsupported timeframe: ${timeframe}, using 'hour'`);
    }
    const geckoTimeframe = aggregate || 'hour';

    // Check cache
    const cacheKey = `ohlcv:${network}:${poolAddress}:${geckoTimeframe}:${limit}`;
    const cached = this.ohlcvCache.get(cacheKey);
    const cacheTTL = this.config.cacheOHLCVTTL[timeframe] || this.config.cacheOHLCVTTL['1h'];
    
    if (cached && Date.now() - cached.timestamp < cacheTTL) {
      console.log(`[GeckoTerminal] OHLCV cache hit for ${poolAddress} ${timeframe}`);
      return cached.data;
    }

    try {
      await this.rateLimiter.waitForSlot();

      // Build URL - GeckoTerminal uses aggregate parameter
      const url = `${this.config.baseUrl}/networks/${network}/pools/${poolAddress}/ohlcv/${geckoTimeframe}?limit=${limit}`;
      console.log(`[GeckoTerminal] Fetching OHLCV: ${url}`);

      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new GeckoTerminalError('Rate limited', GeckoErrorCode.RATE_LIMITED);
        }
        if (response.status === 404) {
          throw new GeckoTerminalError('Pool not found', GeckoErrorCode.POOL_NOT_FOUND);
        }
        throw new GeckoTerminalError(
          `API error: ${response.status}`,
          GeckoErrorCode.API_ERROR,
          { status: response.status }
        );
      }

      const data = await response.json() as GeckoOHLCVResponse;

      if (!data.data?.attributes?.ohlcv_list) {
        console.warn(`[GeckoTerminal] No OHLCV data in response`);
        return [];
      }

      // Normalize the data
      // GeckoTerminal format: [timestamp, open, high, low, close, volume]
      const klines: NormalizedOHLCV[] = data.data.attributes.ohlcv_list.map(candle => ({
        timestamp: candle[0],
        open: candle[1],
        high: candle[2],
        low: candle[3],
        close: candle[4],
        volume: candle[5],
      }));

      // Sort by timestamp ascending
      klines.sort((a, b) => a.timestamp - b.timestamp);

      console.log(`[GeckoTerminal] Fetched ${klines.length} candles for ${poolAddress}`);

      // Cache the result
      this.ohlcvCache.set(cacheKey, {
        data: klines,
        timestamp: Date.now(),
        ttl: cacheTTL,
      });

      return klines;

    } catch (error) {
      if (error instanceof GeckoTerminalError) {
        throw error;
      }
      console.error(`[GeckoTerminal] Error fetching OHLCV:`, error);
      throw new GeckoTerminalError(
        `Failed to fetch OHLCV: ${(error as Error).message}`,
        GeckoErrorCode.API_ERROR,
        { originalError: error }
      );
    }
  }

  /**
   * Get OHLCV data for a token (finds pool automatically)
   */
  async getTokenOHLCV(
    tokenAddress: string,
    chainId: number,
    timeframe: string,
    limit: number = 100
  ): Promise<OHLCVResult> {
    try {
      // Find the best pool for this token
      const pool = await this.findPool(tokenAddress, chainId);
      
      if (!pool) {
        return {
          klines: [],
          source: 'mock',
          isRealData: false,
          lastUpdated: Date.now(),
        };
      }

      // Get OHLCV data
      const klines = await this.getOHLCV(pool.address, chainId, timeframe, limit);

      return {
        klines,
        source: 'geckoterminal',
        poolAddress: pool.address,
        poolName: pool.name,
        network: pool.network,
        isRealData: klines.length > 0,
        lastUpdated: Date.now(),
      };

    } catch (error) {
      console.error(`[GeckoTerminal] Error getting token OHLCV:`, error);
      return {
        klines: [],
        source: 'mock',
        isRealData: false,
        lastUpdated: Date.now(),
      };
    }
  }

  /**
   * Clear all caches
   */
  clearCache(): void {
    this.poolCache.clear();
    this.ohlcvCache.clear();
    console.log('[GeckoTerminal] Cache cleared');
  }

  /**
   * Clear cache for a specific token
   */
  clearTokenCache(tokenAddress: string, chainId: number): void {
    const network = this.getNetworkName(chainId);
    if (!network) return;

    const poolKey = `pool:${network}:${tokenAddress.toLowerCase()}`;
    this.poolCache.delete(poolKey);

    // Clear all OHLCV cache entries for this network
    const keysToDelete: string[] = [];
    this.ohlcvCache.forEach((_, key) => {
      if (key.startsWith(`ohlcv:${network}:`)) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => this.ohlcvCache.delete(key));
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { pools: number; ohlcv: number } {
    return {
      pools: this.poolCache.size,
      ohlcv: this.ohlcvCache.size,
    };
  }
}

// Singleton instance
let geckoTerminalProvider: GeckoTerminalProvider | null = null;

/**
 * Get the singleton GeckoTerminalProvider instance
 */
export function getGeckoTerminalProvider(): GeckoTerminalProvider {
  if (!geckoTerminalProvider) {
    geckoTerminalProvider = new GeckoTerminalProvider();
  }
  return geckoTerminalProvider;
}

/**
 * Reset the singleton instance (for testing)
 */
export function resetGeckoTerminalProvider(): void {
  geckoTerminalProvider = null;
}
