/**
 * Market Data Service - Fetches price and K-line data from DEX
 */

import { createPublicClient, http, parseAbi, formatUnits } from 'viem';
import { mainnet, bsc, polygon, arbitrum } from 'viem/chains';
import Redis from 'ioredis';
import type { 
  Address, 
  PriceData, 
  OHLCV, 
  KlineParams, 
  TradingPair,
  LiquidityDepth,
  DEXPool 
} from '../types/index.js';
import { config } from '../config/index.js';
import { timeframeToMs, roundToTimeframe } from '../utils/index.js';

// Uniswap V2 Pair ABI (minimal)
const UNISWAP_V2_PAIR_ABI = parseAbi([
  'function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
  'function token0() external view returns (address)',
  'function token1() external view returns (address)',
]);

// Uniswap V2 Factory ABI
const UNISWAP_V2_FACTORY_ABI = parseAbi([
  'function getPair(address tokenA, address tokenB) external view returns (address pair)',
]);

// ERC20 ABI for decimals
const ERC20_ABI = parseAbi([
  'function decimals() external view returns (uint8)',
  'function symbol() external view returns (string)',
]);

// Chain configurations
const CHAIN_CONFIG: Record<number, { chain: typeof mainnet | typeof bsc | typeof polygon | typeof arbitrum; factory: Address }> = {
  1: { chain: mainnet, factory: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f' }, // Uniswap V2
  56: { chain: bsc, factory: '0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73' }, // PancakeSwap
  137: { chain: polygon, factory: '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32' }, // QuickSwap
  42161: { chain: arbitrum, factory: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4' }, // SushiSwap
};

export interface IMarketDataService {
  getPrice(tokenIn: Address, tokenOut: Address, chainId: number): Promise<PriceData>;
  getKlines(params: KlineParams): Promise<OHLCV[]>;
  getLiquidity(pair: TradingPair): Promise<LiquidityDepth>;
  getPoolInfo(tokenIn: Address, tokenOut: Address, chainId: number): Promise<DEXPool | null>;
}

export class MarketDataService implements IMarketDataService {
  private redis: Redis;
  private clients: Map<number, ReturnType<typeof createPublicClient>>;

  constructor(redisUrl?: string) {
    this.redis = new Redis(redisUrl || config.redisUrl);
    this.clients = new Map();
    this.initializeClients();
  }

  private initializeClients(): void {
    for (const [chainIdStr, chainConfig] of Object.entries(CHAIN_CONFIG)) {
      const chainId = parseInt(chainIdStr);
      const rpcUrl = this.getRpcUrl(chainId);
      
      const client = createPublicClient({
        chain: chainConfig.chain,
        transport: http(rpcUrl),
      });
      
      this.clients.set(chainId, client);
    }
  }

  private getRpcUrl(chainId: number): string {
    const rpcMap: Record<number, string> = {
      1: config.rpc.ethereum,
      56: config.rpc.bsc,
      137: config.rpc.polygon,
      42161: config.rpc.arbitrum,
    };
    return rpcMap[chainId] || config.rpc.ethereum;
  }

  private getClient(chainId: number) {
    const client = this.clients.get(chainId);
    if (!client) {
      throw new Error(`Unsupported chain: ${chainId}`);
    }
    return client;
  }

  /**
   * Get current price from DEX
   */
  async getPrice(tokenIn: Address, tokenOut: Address, chainId: number): Promise<PriceData> {
    // Check cache first
    const cacheKey = `price:${chainId}:${tokenIn}:${tokenOut}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const pool = await this.getPoolInfo(tokenIn, tokenOut, chainId);
    if (!pool) {
      throw new Error(`No liquidity pool found for ${tokenIn}/${tokenOut} on chain ${chainId}`);
    }

    const client = this.getClient(chainId);
    
    // Get token decimals
    const [decimalsIn, decimalsOut] = await Promise.all([
      client.readContract({
        address: tokenIn,
        abi: ERC20_ABI,
        functionName: 'decimals',
      }),
      client.readContract({
        address: tokenOut,
        abi: ERC20_ABI,
        functionName: 'decimals',
      }),
    ]);

    // Calculate price based on reserves
    const isToken0 = tokenIn.toLowerCase() < tokenOut.toLowerCase();
    const reserveIn = isToken0 ? pool.reserve0 : pool.reserve1;
    const reserveOut = isToken0 ? pool.reserve1 : pool.reserve0;

    // Price = reserveOut / reserveIn (adjusted for decimals)
    const decimalAdjustment = 10n ** BigInt(decimalsOut - decimalsIn);
    const price = (reserveOut * decimalAdjustment * 10n ** 18n) / reserveIn;

    const priceData: PriceData = {
      price,
      decimals: 18,
      timestamp: Date.now(),
      source: 'dex',
    };

    // Cache for 10 seconds
    await this.redis.setex(cacheKey, 10, JSON.stringify(priceData));

    return priceData;
  }

  /**
   * Get pool information
   */
  async getPoolInfo(tokenIn: Address, tokenOut: Address, chainId: number): Promise<DEXPool | null> {
    const chainConfig = CHAIN_CONFIG[chainId];
    if (!chainConfig) {
      throw new Error(`Unsupported chain: ${chainId}`);
    }

    const client = this.getClient(chainId);

    try {
      // Get pair address from factory
      const pairAddress = await client.readContract({
        address: chainConfig.factory,
        abi: UNISWAP_V2_FACTORY_ABI,
        functionName: 'getPair',
        args: [tokenIn, tokenOut],
      }) as Address;

      if (pairAddress === '0x0000000000000000000000000000000000000000') {
        return null;
      }

      // Get reserves
      const reserves = await client.readContract({
        address: pairAddress,
        abi: UNISWAP_V2_PAIR_ABI,
        functionName: 'getReserves',
      }) as [bigint, bigint, number];

      // Get token order
      const token0 = await client.readContract({
        address: pairAddress,
        abi: UNISWAP_V2_PAIR_ABI,
        functionName: 'token0',
      }) as Address;

      const token1 = await client.readContract({
        address: pairAddress,
        abi: UNISWAP_V2_PAIR_ABI,
        functionName: 'token1',
      }) as Address;

      return {
        address: pairAddress,
        token0,
        token1,
        reserve0: reserves[0],
        reserve1: reserves[1],
        fee: 30, // 0.3% for Uniswap V2
      };
    } catch (error) {
      console.error('Error fetching pool info:', error);
      return null;
    }
  }

  /**
   * Get K-line (OHLCV) data
   */
  async getKlines(params: KlineParams): Promise<OHLCV[]> {
    const { tokenIn, tokenOut, chainId, timeframe, limit, startTime, endTime } = params;
    
    // For now, return cached/stored K-lines
    // In production, this would aggregate from price history or use a data provider
    const cacheKey = `klines:${chainId}:${tokenIn}:${tokenOut}:${timeframe}`;
    
    const cached = await this.redis.lrange(cacheKey, 0, limit - 1);
    if (cached.length > 0) {
      return cached.map(k => JSON.parse(k) as OHLCV);
    }

    // If no cached data, generate placeholder based on current price
    // In production, this would fetch from a time-series database
    const currentPrice = await this.getPrice(tokenIn, tokenOut, chainId);
    const priceNum = Number(formatUnits(currentPrice.price, currentPrice.decimals));
    
    const klines: OHLCV[] = [];
    const intervalMs = timeframeToMs(timeframe);
    const now = endTime || Date.now();
    const start = startTime || now - (limit * intervalMs);

    for (let i = 0; i < limit; i++) {
      const timestamp = roundToTimeframe(start + (i * intervalMs), timeframe);
      // Generate synthetic data with small variations
      const variation = (Math.random() - 0.5) * 0.02; // ±1%
      const open = priceNum * (1 + variation);
      const close = priceNum * (1 + (Math.random() - 0.5) * 0.02);
      const high = Math.max(open, close) * (1 + Math.random() * 0.01);
      const low = Math.min(open, close) * (1 - Math.random() * 0.01);
      const volume = Math.random() * 1000000;

      klines.push({
        timestamp,
        open,
        high,
        low,
        close,
        volume,
      });
    }

    return klines;
  }

  /**
   * Get liquidity depth for slippage estimation
   */
  async getLiquidity(pair: TradingPair): Promise<LiquidityDepth> {
    const pool = await this.getPoolInfo(pair.tokenIn, pair.tokenOut, pair.chainId);
    
    if (!pool) {
      return {
        pair,
        bids: [],
        asks: [],
        timestamp: Date.now(),
      };
    }

    const client = this.getClient(pair.chainId);
    
    // Get decimals
    const [decimals0, decimals1] = await Promise.all([
      client.readContract({
        address: pool.token0,
        abi: ERC20_ABI,
        functionName: 'decimals',
      }),
      client.readContract({
        address: pool.token1,
        abi: ERC20_ABI,
        functionName: 'decimals',
      }),
    ]);

    const reserve0Num = Number(formatUnits(pool.reserve0, decimals0));
    const reserve1Num = Number(formatUnits(pool.reserve1, decimals1));

    // Simulate order book depth based on AMM curve
    // For AMM, we calculate price impact at different sizes
    const depths = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0]; // % of reserves
    
    const bids: Array<{ price: number; amount: number }> = [];
    const asks: Array<{ price: number; amount: number }> = [];

    for (const depth of depths) {
      const amount0 = reserve0Num * depth;
      
      // Price after buying (price goes up)
      const newReserve0Buy = reserve0Num - amount0;
      const newReserve1Buy = (reserve0Num * reserve1Num) / newReserve0Buy;
      const askPrice = newReserve1Buy / newReserve0Buy;
      
      // Price after selling (price goes down)
      const newReserve0Sell = reserve0Num + amount0;
      const newReserve1Sell = (reserve0Num * reserve1Num) / newReserve0Sell;
      const bidPrice = newReserve1Sell / newReserve0Sell;

      asks.push({ price: askPrice, amount: amount0 });
      bids.push({ price: bidPrice, amount: amount0 });
    }

    return {
      pair,
      bids: bids.reverse(), // Highest bid first
      asks, // Lowest ask first
      timestamp: Date.now(),
    };
  }

  /**
   * Store a new K-line data point
   */
  async storeKline(
    tokenIn: Address, 
    tokenOut: Address, 
    chainId: number, 
    timeframe: string, 
    kline: OHLCV
  ): Promise<void> {
    const cacheKey = `klines:${chainId}:${tokenIn}:${tokenOut}:${timeframe}`;
    
    // Add to the front of the list
    await this.redis.lpush(cacheKey, JSON.stringify(kline));
    
    // Keep only last 1000 K-lines
    await this.redis.ltrim(cacheKey, 0, 999);
  }

  /**
   * Close connections
   */
  async close(): Promise<void> {
    await this.redis.quit();
  }
}

// Singleton instance
let marketDataServiceInstance: MarketDataService | null = null;

export function getMarketDataService(): MarketDataService {
  if (!marketDataServiceInstance) {
    marketDataServiceInstance = new MarketDataService();
  }
  return marketDataServiceInstance;
}
