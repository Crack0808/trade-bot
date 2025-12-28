/**
 * Trading Bot Configuration
 */

export * from './database.js';

// Environment configuration
export const config = {
  // Database
  databaseUrl: process.env.DATABASE_URL || 'postgresql://localhost:5432/trading_bot',
  
  // Redis (reuse existing config)
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  
  // Blockchain RPC
  rpc: {
    ethereum: process.env.ETH_RPC_URL || 'https://eth.llamarpc.com',
    bsc: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org',
    polygon: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
    arbitrum: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
  },
  
  // DEX Router addresses
  dex: {
    uniswapV2Router: {
      1: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D' as const, // Ethereum
      56: '0x10ED43C718714eb63d5aA57B78B54704E256024E' as const, // BSC (PancakeSwap)
      137: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff' as const, // Polygon (QuickSwap)
    },
    uniswapV3Router: {
      1: '0xE592427A0AEce92De3Edee1F18E0157C05861564' as const,
      42161: '0xE592427A0AEce92De3Edee1F18E0157C05861564' as const, // Arbitrum
    },
  },
  
  // Risk defaults
  risk: {
    defaultMaxPositionPct: 30,
    defaultMaxSingleTradePct: 5,
    defaultStopLossPct: 2,
    defaultTakeProfitPct: 4,
    defaultDailyLossLimitPct: 5,
    defaultCooldownMinutes: 30,
    maxOrdersPerMinute: 10,
  },
  
  // Paper trading
  paperTrading: {
    minHoursBeforeLive: 24, // Minimum hours in paper mode before live
    defaultInitialBalance: 10000, // USDC
  },
  
  // Backtest
  backtest: {
    defaultFeeRate: 30, // 0.3% in basis points
    defaultSlippage: 10, // 0.1% in basis points
  },
  
  // Notifications
  notifications: {
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramEnabled: !!process.env.TELEGRAM_BOT_TOKEN,
  },
};

export type Config = typeof config;
