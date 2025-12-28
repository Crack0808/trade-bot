/**
 * Market Data API Routes
 * 
 * Price and K-line data endpoints
 * Requirements: 2.1-2.6
 */

import { Router, Request, Response } from 'express';
import type { Address, KlineParams, Timeframe } from '../types/index.js';
import { getMarketDataService, getKlineAggregator, getGeckoTerminalProvider } from '../services/index.js';

// Chain ID to DexScreener chain name mapping (moved to top for use in fetchTokenPrice)
const CHAIN_ID_TO_DEXSCREENER: Record<number, string> = {
  1: 'ethereum',
  56: 'bsc',
  137: 'polygon',
  8453: 'base',
  42161: 'arbitrum',
  10: 'optimism',
  59144: 'linea',
  534352: 'scroll',
  1101: 'polygon-zkevm',
  324: 'zksync',
  81457: 'blast',
  169: 'manta',
  43114: 'avalanche',
  250: 'fantom',
  25: 'cronos',
  100: 'gnosis',
  42220: 'celo',
  1284: 'moonbeam',
  1285: 'moonriver',
  8217: 'klaytn',
  1313161554: 'aurora',
  1088: 'metis',
  288: 'boba',
  122: 'fuse',
  9001: 'evmos',
  2222: 'kava',
  5000: 'mantle',
};

// Helper function to fetch token price and additional data from DexScreener
interface DexScreenerPairData {
  priceUsd: number;
  priceChange24h: number;
  volume24h: number;
  liquidity: number;
  pairAddress: string;
}

async function fetchTokenPairData(tokenAddress: string, chainId: number): Promise<DexScreenerPairData | null> {
  try {
    const chainName = CHAIN_ID_TO_DEXSCREENER[chainId];
    
    console.log(`[fetchTokenPairData] Fetching data for token ${tokenAddress} on chain ${chainId} (${chainName || 'unknown'})`);
    
    const response = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`
    );
    
    if (response.ok) {
      const data = await response.json() as { pairs?: Array<{ 
        chainId: string; 
        priceUsd?: string; 
        priceChange?: { h24?: number };
        volume?: { h24?: number };
        liquidity?: { usd?: number };
        pairAddress?: string;
      }> };
      
      if (data.pairs && data.pairs.length > 0) {
        // Find pair on the correct chain
        const pair = chainName 
          ? data.pairs.find((p) => p.chainId === chainName)
          : data.pairs[0];
        
        if (pair && pair.priceUsd) {
          return {
            priceUsd: parseFloat(pair.priceUsd),
            priceChange24h: pair.priceChange?.h24 || 0,
            volume24h: pair.volume?.h24 || 0,
            liquidity: pair.liquidity?.usd || 0,
            pairAddress: pair.pairAddress || '',
          };
        }
      }
    }
  } catch (error) {
    console.error('[fetchTokenPairData] Error:', error);
  }
  return null;
}

// Improved mock K-line generator that uses real price data and 24h change
function generateRealisticKlines(
  limit: number, 
  timeframe: string, 
  pairData: DexScreenerPairData | null,
  tokenAddress?: string
): any[] {
  const now = Date.now();
  const timeframeMs = {
    '1m': 60 * 1000,
    '5m': 5 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '4h': 4 * 60 * 60 * 1000,
    '1d': 24 * 60 * 60 * 1000,
  }[timeframe] || 60 * 60 * 1000;

  const basePrice = pairData?.priceUsd || 100;
  const priceChange24h = pairData?.priceChange24h || 0;
  const volume24h = pairData?.volume24h || basePrice * 100000;
  
  // Calculate how many candles fit in 24 hours
  const candlesIn24h = Math.floor((24 * 60 * 60 * 1000) / timeframeMs);
  
  // Calculate per-candle trend based on 24h change
  const trendPerCandle = priceChange24h / 100 / Math.max(candlesIn24h, 1);
  
  // Use token address as seed for consistent data
  const addressSeed = tokenAddress 
    ? tokenAddress.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    : Math.floor(now / (timeframeMs * 10));

  const klines = [];
  
  // Work backwards from current price
  let currentPrice = basePrice;
  const priceHistory: number[] = [];
  
  // Generate price history backwards with realistic volatility
  for (let i = 0; i < limit; i++) {
    priceHistory.unshift(currentPrice);
    
    // Base volatility depends on timeframe
    const baseVolatility = {
      '1m': 0.002,
      '5m': 0.005,
      '15m': 0.008,
      '1h': 0.015,
      '4h': 0.025,
      '1d': 0.04,
    }[timeframe] || 0.015;
    
    // Add some randomness but maintain overall trend
    const randomFactor = (Math.sin(addressSeed * 0.1 + i * 0.3) + 1) / 2; // 0-1
    const volatility = baseVolatility * (0.5 + randomFactor);
    
    // Reverse the trend to go backwards in time
    const change = (Math.random() - 0.5) * volatility - trendPerCandle;
    currentPrice = currentPrice / (1 + change);
  }

  // Generate candles
  for (let i = 0; i < limit; i++) {
    const timestamp = Math.floor((now - (limit - 1 - i) * timeframeMs) / 1000);
    const price = priceHistory[i];
    const nextPrice = priceHistory[i + 1] || price;
    
    const open = price;
    const close = nextPrice;
    
    // Generate realistic wicks
    const bodySize = Math.abs(close - open);
    const avgPrice = (open + close) / 2;
    const wickSize = bodySize * (0.3 + Math.random() * 1.2);
    
    const high = Math.max(open, close) + wickSize * Math.random();
    const low = Math.min(open, close) - wickSize * Math.random();
    
    // Volume varies with price movement and time of day
    const hourOfDay = new Date(timestamp * 1000).getUTCHours();
    const timeMultiplier = hourOfDay >= 13 && hourOfDay <= 21 ? 1.5 : 0.7; // Higher volume during US trading hours
    const priceMovement = bodySize / avgPrice;
    const candleVolume = (volume24h / candlesIn24h) * timeMultiplier * (0.5 + priceMovement * 5 + Math.random());

    // Format based on price magnitude
    const decimals = basePrice < 0.0001 ? 10 : basePrice < 0.01 ? 8 : basePrice < 1 ? 6 : basePrice < 100 ? 4 : 2;

    klines.push({
      timestamp,
      open: open.toFixed(decimals),
      high: high.toFixed(decimals),
      low: low.toFixed(decimals),
      close: close.toFixed(decimals),
      volume: candleVolume.toFixed(0),
    });
  }

  return klines;
}

const router = Router();

/**
 * GET /api/market/price - Get current price
 */
router.get('/price', async (req: Request, res: Response): Promise<void> => {
  try {
    const { tokenIn, tokenOut, chainId = '1' } = req.query;

    if (!tokenIn || !tokenOut) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'tokenIn and tokenOut are required',
      });
      return;
    }

    const marketDataService = getMarketDataService();
    const price = await marketDataService.getPrice(
      tokenIn as Address,
      tokenOut as Address,
      parseInt(chainId as string)
    );

    res.json({
      tokenIn,
      tokenOut,
      chainId: parseInt(chainId as string),
      price: price.price.toString(),
      decimals: price.decimals,
      timestamp: price.timestamp,
      source: price.source,
    });
  } catch (error) {
    console.error('Error fetching price:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/market/klines - Get K-line data
 * Priority: GeckoTerminal (real data) → DexScreener mock data
 */
router.get('/klines', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      tokenIn,
      tokenOut,
      chainId = '1',
      timeframe = '1h',
      limit = '100',
      startTime,
      endTime,
    } = req.query;

    if (!tokenIn || !tokenOut) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'tokenIn and tokenOut are required',
      });
      return;
    }

    // Validate timeframe
    const validTimeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
    if (!validTimeframes.includes(timeframe as string)) {
      res.status(400).json({
        error: 'Bad Request',
        message: `Invalid timeframe. Valid values: ${validTimeframes.join(', ')}`,
      });
      return;
    }

    const params: KlineParams = {
      tokenIn: tokenIn as Address,
      tokenOut: tokenOut as Address,
      chainId: parseInt(chainId as string),
      timeframe: timeframe as Timeframe,
      limit: Math.min(parseInt(limit as string), 1000),
      startTime: startTime ? parseInt(startTime as string) : undefined,
      endTime: endTime ? parseInt(endTime as string) : undefined,
    };

    // Response metadata
    let source: 'geckoterminal' | 'mock' = 'mock';
    let poolAddress: string | undefined;
    let poolName: string | undefined;
    let isRealData = false;
    let klines: any[] = [];

    // Try GeckoTerminal first for real historical data
    const geckoProvider = getGeckoTerminalProvider();
    
    if (geckoProvider.isChainSupported(params.chainId)) {
      console.log(`[klines] Trying GeckoTerminal for ${params.tokenIn} on chain ${params.chainId}`);
      
      try {
        const result = await geckoProvider.getTokenOHLCV(
          params.tokenIn,
          params.chainId,
          params.timeframe,
          params.limit
        );
        
        if (result.klines.length > 0) {
          klines = result.klines;
          source = 'geckoterminal';
          poolAddress = result.poolAddress;
          poolName = result.poolName;
          isRealData = true;
          console.log(`[klines] GeckoTerminal returned ${klines.length} real candles from pool ${poolName}`);
        } else {
          console.log(`[klines] GeckoTerminal returned no data, falling back to mock`);
        }
      } catch (geckoError) {
        console.warn(`[klines] GeckoTerminal error, falling back to mock:`, geckoError);
      }
    } else {
      console.log(`[klines] Chain ${params.chainId} not supported by GeckoTerminal`);
    }

    // Fallback to mock data if GeckoTerminal didn't return data
    if (klines.length === 0) {
      // Try KlineAggregator first (may have cached data)
      const klineAggregator = getKlineAggregator();
      klines = await klineAggregator.getKlines(
        params.tokenIn,
        params.tokenOut,
        params.chainId,
        params.timeframe,
        params.limit,
        params.startTime,
        params.endTime
      );

      // If still no data, generate mock data based on real token price
      if (klines.length === 0) {
        console.log(`[klines] No cached data, fetching pair data for mock generation`);
        
        // Fetch comprehensive pair data from DexScreener
        const pairData = await fetchTokenPairData(params.tokenIn, params.chainId);
        
        if (pairData) {
          console.log(`[klines] Using DexScreener data: price=${pairData.priceUsd}, change24h=${pairData.priceChange24h}%`);
        } else {
          console.log(`[klines] No DexScreener data available, using fallback`);
        }
        
        // Generate realistic klines using the pair data
        klines = generateRealisticKlines(params.limit, params.timeframe, pairData, params.tokenIn);
        console.log(`[klines] Generated ${klines.length} mock klines`);
      }
      
      source = 'mock';
      isRealData = false;
    }

    res.json({
      tokenIn,
      tokenOut,
      chainId: params.chainId,
      timeframe,
      count: klines.length,
      klines,
      // New metadata fields
      source,
      poolAddress,
      poolName,
      isRealData,
      lastUpdated: Date.now(),
    });
  } catch (error) {
    console.error('Error fetching klines:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/market/liquidity - Get liquidity depth
 */
router.get('/liquidity', async (req: Request, res: Response): Promise<void> => {
  try {
    const { tokenIn, tokenOut, chainId = '1' } = req.query;

    if (!tokenIn || !tokenOut) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'tokenIn and tokenOut are required',
      });
      return;
    }

    const marketDataService = getMarketDataService();
    const liquidity = await marketDataService.getLiquidity({
      tokenIn: tokenIn as Address,
      tokenOut: tokenOut as Address,
      chainId: parseInt(chainId as string),
    });

    res.json(liquidity);
  } catch (error) {
    console.error('Error fetching liquidity:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/market/pool - Get pool information
 */
router.get('/pool', async (req: Request, res: Response): Promise<void> => {
  try {
    const { tokenIn, tokenOut, chainId = '1' } = req.query;

    if (!tokenIn || !tokenOut) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'tokenIn and tokenOut are required',
      });
      return;
    }

    const marketDataService = getMarketDataService();
    const pool = await marketDataService.getPoolInfo(
      tokenIn as Address,
      tokenOut as Address,
      parseInt(chainId as string)
    );

    if (!pool) {
      res.status(404).json({
        error: 'Not Found',
        message: 'No liquidity pool found for this pair',
      });
      return;
    }

    res.json({
      address: pool.address,
      token0: pool.token0,
      token1: pool.token1,
      reserve0: pool.reserve0.toString(),
      reserve1: pool.reserve1.toString(),
      fee: pool.fee,
    });
  } catch (error) {
    console.error('Error fetching pool info:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/market/supported-chains - Get supported chains
 */
router.get('/supported-chains', (_req: Request, res: Response): void => {
  res.json({
    chains: [
      { chainId: 1, name: 'Ethereum', dex: 'Uniswap V2' },
      { chainId: 56, name: 'BNB Chain', dex: 'PancakeSwap' },
      { chainId: 137, name: 'Polygon', dex: 'QuickSwap' },
      { chainId: 42161, name: 'Arbitrum', dex: 'SushiSwap' },
    ],
  });
});

/**
 * GET /api/market/timeframes - Get supported timeframes
 */
router.get('/timeframes', (_req: Request, res: Response): void => {
  res.json({
    timeframes: [
      { value: '1m', label: '1 Minute', seconds: 60 },
      { value: '5m', label: '5 Minutes', seconds: 300 },
      { value: '15m', label: '15 Minutes', seconds: 900 },
      { value: '1h', label: '1 Hour', seconds: 3600 },
      { value: '4h', label: '4 Hours', seconds: 14400 },
      { value: '1d', label: '1 Day', seconds: 86400 },
    ],
  });
});

// DexScreener API response types
interface DexScreenerToken {
  address: string;
  symbol: string;
  name: string;
}

interface DexScreenerPairInfo {
  imageUrl?: string;
}

interface DexScreenerLiquidity {
  usd?: number;
  base?: number;
  quote?: number;
}

interface DexScreenerVolume {
  h24?: number;
  h6?: number;
  h1?: number;
  m5?: number;
}

interface DexScreenerPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  baseToken: DexScreenerToken;
  quoteToken: DexScreenerToken;
  priceUsd?: string;
  info?: DexScreenerPairInfo;
  liquidity?: DexScreenerLiquidity;
  volume?: DexScreenerVolume;
  priceChange?: {
    h24?: number;
  };
}

interface DexScreenerResponse {
  pairs?: DexScreenerPair[];
}

// Fallback token lists for common tokens on each chain
const FALLBACK_TOKENS: Record<number, Array<{ address: string; symbol: string; name: string; decimals: number }>> = {
  1: [ // Ethereum
    { address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 },
    { address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
    { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
    { address: '0x6B175474E89094C44Da98b954EescdeCB5BE3830', symbol: 'DAI', name: 'Dai Stablecoin', decimals: 18 },
    { address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', symbol: 'UNI', name: 'Uniswap', decimals: 18 },
    { address: '0x514910771AF9Ca656af840dff83E8264EcF986CA', symbol: 'LINK', name: 'ChainLink Token', decimals: 18 },
    { address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', symbol: 'WBTC', name: 'Wrapped BTC', decimals: 8 },
  ],
  56: [ // BSC
    { address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', symbol: 'WBNB', name: 'Wrapped BNB', decimals: 18 },
    { address: '0x55d398326f99059fF775485246999027B3197955', symbol: 'USDT', name: 'Tether USD', decimals: 18 },
    { address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', symbol: 'USDC', name: 'USD Coin', decimals: 18 },
    { address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', symbol: 'CAKE', name: 'PancakeSwap Token', decimals: 18 },
  ],
  137: [ // Polygon
    { address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', symbol: 'WMATIC', name: 'Wrapped Matic', decimals: 18 },
    { address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
    { address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
  ],
  8453: [ // Base
    { address: '0x4200000000000000000000000000000000000006', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 },
    { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
    { address: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', symbol: 'DAI', name: 'Dai Stablecoin', decimals: 18 },
  ],
  42161: [ // Arbitrum
    { address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 },
    { address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
    { address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
    { address: '0x912CE59144191C1204E64559FE8253a0e49E6548', symbol: 'ARB', name: 'Arbitrum', decimals: 18 },
  ],
  10: [ // Optimism
    { address: '0x4200000000000000000000000000000000000006', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 },
    { address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
    { address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
    { address: '0x4200000000000000000000000000000000000042', symbol: 'OP', name: 'Optimism', decimals: 18 },
  ],
  43114: [ // Avalanche
    { address: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7', symbol: 'WAVAX', name: 'Wrapped AVAX', decimals: 18 },
    { address: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
    { address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
  ],
};

/**
 * GET /api/market/search-tokens - Search for tokens using DexScreener API
 */
router.get('/search-tokens', async (req: Request, res: Response): Promise<void> => {
  try {
    const { query, chainId = '1', limit = '20' } = req.query;

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Query must be at least 2 characters long',
      });
      return;
    }

    const searchQuery = query.trim();
    const chainIdNum = parseInt(chainId as string);
    const maxResults = Math.min(parseInt(limit as string), 50);
    const dexScreenerChain = CHAIN_ID_TO_DEXSCREENER[chainIdNum];

    let tokens: Array<{
      address: string;
      symbol: string;
      name: string;
      decimals: number;
      chainId: number;
      priceUsd?: string;
      logoUrl?: string;
      dexId?: string;
      pairAddress?: string;
      quoteToken?: { address: string; symbol: string; name: string };
      liquidity?: { usd?: number };
      volume24h?: number;
      priceChange24h?: number;
    }> = [];

    // Check if it's a contract address search
    const isAddressSearch = searchQuery.startsWith('0x') && searchQuery.length >= 40;

    try {
      if (isAddressSearch) {
        // Search by token address using DexScreener token endpoint
        const tokenResponse = await fetch(
          `https://api.dexscreener.com/latest/dex/tokens/${searchQuery}`
        );
        
        if (tokenResponse.ok) {
          const tokenData = await tokenResponse.json() as DexScreenerResponse;
          if (tokenData.pairs && tokenData.pairs.length > 0) {
            // Filter pairs by chain and extract unique tokens
            const seenAddresses = new Set<string>();
            for (const pair of tokenData.pairs) {
              // Check if this pair is on the requested chain
              if (dexScreenerChain && pair.chainId !== dexScreenerChain) continue;
              
              // Add base token
              if (pair.baseToken && !seenAddresses.has(pair.baseToken.address.toLowerCase())) {
                seenAddresses.add(pair.baseToken.address.toLowerCase());
                tokens.push({
                  address: pair.baseToken.address,
                  symbol: pair.baseToken.symbol,
                  name: pair.baseToken.name,
                  decimals: 18,
                  chainId: chainIdNum,
                  priceUsd: pair.priceUsd,
                  logoUrl: pair.info?.imageUrl,
                  dexId: pair.dexId,
                  pairAddress: pair.pairAddress,
                  quoteToken: pair.quoteToken ? {
                    address: pair.quoteToken.address,
                    symbol: pair.quoteToken.symbol,
                    name: pair.quoteToken.name,
                  } : undefined,
                  liquidity: pair.liquidity ? { usd: pair.liquidity.usd } : undefined,
                  volume24h: pair.volume?.h24,
                  priceChange24h: pair.priceChange?.h24,
                });
              }
            }
          }
        }
      } else {
        // Search by symbol/name using DexScreener search endpoint
        const searchResponse = await fetch(
          `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(searchQuery)}`
        );
        
        if (searchResponse.ok) {
          const searchData = await searchResponse.json() as DexScreenerResponse;
          if (searchData.pairs && searchData.pairs.length > 0) {
            // Filter pairs by chain and extract unique tokens
            const seenAddresses = new Set<string>();
            for (const pair of searchData.pairs) {
              // Check if this pair is on the requested chain
              if (dexScreenerChain && pair.chainId !== dexScreenerChain) continue;
              
              // Add base token if it matches the search query
              if (pair.baseToken) {
                const baseMatches = 
                  pair.baseToken.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  pair.baseToken.name.toLowerCase().includes(searchQuery.toLowerCase());
                
                if (baseMatches && !seenAddresses.has(pair.baseToken.address.toLowerCase())) {
                  seenAddresses.add(pair.baseToken.address.toLowerCase());
                  tokens.push({
                    address: pair.baseToken.address,
                    symbol: pair.baseToken.symbol,
                    name: pair.baseToken.name,
                    decimals: 18,
                    chainId: chainIdNum,
                    priceUsd: pair.priceUsd,
                    logoUrl: pair.info?.imageUrl,
                    dexId: pair.dexId,
                    pairAddress: pair.pairAddress,
                    quoteToken: pair.quoteToken ? {
                      address: pair.quoteToken.address,
                      symbol: pair.quoteToken.symbol,
                      name: pair.quoteToken.name,
                    } : undefined,
                    liquidity: pair.liquidity ? { usd: pair.liquidity.usd } : undefined,
                    volume24h: pair.volume?.h24,
                    priceChange24h: pair.priceChange?.h24,
                  });
                }
              }
              
              // Stop if we have enough results
              if (tokens.length >= maxResults) break;
            }
          }
        }
      }
    } catch (apiError) {
      console.error('DexScreener API error:', apiError);
      // Continue to fallback
    }

    // If no results from DexScreener, use fallback token list
    if (tokens.length === 0) {
      const fallbackList = FALLBACK_TOKENS[chainIdNum] || [];
      const searchLower = searchQuery.toLowerCase();
      
      tokens = fallbackList
        .filter(token => 
          token.symbol.toLowerCase().includes(searchLower) ||
          token.name.toLowerCase().includes(searchLower) ||
          token.address.toLowerCase().includes(searchLower)
        )
        .map(token => ({
          ...token,
          chainId: chainIdNum,
        }));
    }

    res.json({
      query: searchQuery,
      chainId: chainIdNum,
      count: tokens.slice(0, maxResults).length,
      tokens: tokens.slice(0, maxResults),
    });
  } catch (error) {
    console.error('Error searching tokens:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

export default router;
