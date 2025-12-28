/**
 * TradingView Chart Loader
 * 
 * 异步加载TradingView图表库，避免阻塞主UI线程
 * Requirements 7.1: 异步库加载
 * Requirements 7.6: 热门交易对预加载
 */

import type { ChartConfig, ITradingViewChart, TokenInfo, Timeframe } from '../types/tradingview.js';

// 全局状态管理
let isLoading = false;
let isLoaded = false;
let loadPromise: Promise<void> | null = null;

// 存储系列构造函数
let CandlestickSeriesConstructor: any = null;
let HistogramSeriesConstructor: any = null;
let LineSeriesConstructor: any = null;
let AreaSeriesConstructor: any = null;

// 性能优化配置
interface PerformanceConfig {
  enablePreloading: boolean;
  preloadTimeout: number;
  chunkLoadTimeout: number;
  maxConcurrentPreloads: number;
  enableResourceHints: boolean;
}

const performanceConfig: PerformanceConfig = {
  enablePreloading: true,
  preloadTimeout: 30000, // 30秒预加载超时
  chunkLoadTimeout: 15000, // 15秒块加载超时
  maxConcurrentPreloads: 3, // 最大并发预加载数
  enableResourceHints: true, // 启用资源提示
};

// 预加载状态管理
const preloadQueue = new Set<string>();
const preloadingPairs = new Map<string, Promise<void>>();
let preloadController: AbortController | null = null;

/**
 * 异步加载TradingView图表库
 * Requirements 7.1: 异步库加载，避免阻塞主UI线程
 * 
 * @returns Promise that resolves when the library is loaded
 */
export async function loadTradingViewLibrary(): Promise<void> {
  // 检查是否在服务器端环境
  if (typeof window === 'undefined') {
    // 在Node.js环境中，我们模拟加载成功
    isLoaded = true;
    isLoading = false;
    return Promise.resolve();
  }

  // 如果已经加载完成，直接返回
  if (isLoaded) {
    return Promise.resolve();
  }

  // 如果正在加载，返回现有的Promise
  if (isLoading && loadPromise) {
    return loadPromise;
  }

  // 开始加载
  isLoading = true;
  loadPromise = new Promise<void>((resolve, reject) => {
    // 设置加载超时
    const timeout = setTimeout(() => {
      isLoading = false;
      reject(new TradingViewLoadError('Library loading timeout', new Error('Timeout after 15 seconds')));
    }, performanceConfig.chunkLoadTimeout);

    try {
      // 添加资源提示以优化加载性能
      if (performanceConfig.enableResourceHints) {
        addResourceHints();
      }

      // 使用动态导入来异步加载lightweight-charts
      import('lightweight-charts')
        .then((module) => {
          clearTimeout(timeout);
          
          // lightweight-charts v5 使用命名导出
          // 存储所有需要的导出
          const LightweightCharts = module;
          
          // 存储系列构造函数 (v5 API)
          CandlestickSeriesConstructor = (module as any).CandlestickSeries;
          HistogramSeriesConstructor = (module as any).HistogramSeries;
          LineSeriesConstructor = (module as any).LineSeries;
          AreaSeriesConstructor = (module as any).AreaSeries;
          
          // 将库挂载到全局对象上，供其他组件使用
          (window as any).LightweightCharts = LightweightCharts;
          isLoaded = true;
          isLoading = false;
          
          console.log('LightweightCharts loaded successfully');
          console.log('Available exports:', Object.keys(LightweightCharts || {}));
          console.log('CandlestickSeries available:', !!CandlestickSeriesConstructor);
          console.log('HistogramSeries available:', !!HistogramSeriesConstructor);
          
          // 库加载完成后，开始预加载热门交易对
          if (performanceConfig.enablePreloading) {
            startPopularPairPreloading().catch(error => {
              console.warn('Popular pair preloading failed:', error);
            });
          }
          
          resolve();
        })
        .catch((error) => {
          clearTimeout(timeout);
          isLoading = false;
          console.error('Failed to load TradingView library:', error);
          reject(new TradingViewLoadError(`TradingView library loading failed: ${error.message}`, error));
        });
    } catch (error) {
      clearTimeout(timeout);
      isLoading = false;
      reject(new TradingViewLoadError('Unexpected error during library loading', error as Error));
    }
  });

  return loadPromise;
}

/**
 * 检查TradingView库是否已加载
 * 
 * @returns boolean indicating if the library is loaded
 */
export function isTradingViewLoaded(): boolean {
  if (typeof window === 'undefined') {
    return false; // Server-side environment
  }
  return isLoaded && !!(window as any).LightweightCharts;
}

/**
 * 获取TradingView库实例
 * 
 * @returns TradingView library instance or null if not loaded
 */
export function getTradingViewLibrary(): any {
  if (typeof window === 'undefined') {
    return null; // Server-side environment
  }
  if (!isTradingViewLoaded()) {
    return null;
  }
  return (window as any).LightweightCharts;
}

/**
 * 获取系列构造函数 (v5 API)
 * 
 * @returns Object containing series constructors
 */
export function getSeriesConstructors(): {
  CandlestickSeries: any;
  HistogramSeries: any;
  LineSeries: any;
  AreaSeries: any;
} {
  return {
    CandlestickSeries: CandlestickSeriesConstructor,
    HistogramSeries: HistogramSeriesConstructor,
    LineSeries: LineSeriesConstructor,
    AreaSeries: AreaSeriesConstructor,
  };
}

/**
 * 预加载TradingView库
 * Requirements 7.1: 异步库加载
 * 
 * 在应用启动时调用，提前加载图表库
 */
export function preloadTradingViewLibrary(): void {
  // 检查是否在浏览器环境
  if (typeof window === 'undefined') {
    return; // 服务器端不需要预加载
  }

  // 使用requestIdleCallback在浏览器空闲时加载
  if ('requestIdleCallback' in window) {
    requestIdleCallback(() => {
      loadTradingViewLibrary().catch((error) => {
        console.warn('TradingView preload failed:', error);
      });
    }, { timeout: 5000 }); // 5秒超时
  } else {
    // 降级到setTimeout
    setTimeout(() => {
      loadTradingViewLibrary().catch((error) => {
        console.warn('TradingView preload failed:', error);
      });
    }, 100);
  }
}

/**
 * 添加资源提示以优化加载性能
 * Requirements 7.1: 异步库加载优化
 */
function addResourceHints(): void {
  if (typeof document === 'undefined') return;

  // 添加DNS预解析
  const dnsHints = [
    'https://unpkg.com',
    'https://cdn.jsdelivr.net',
  ];

  dnsHints.forEach(domain => {
    const link = document.createElement('link');
    link.rel = 'dns-prefetch';
    link.href = domain;
    document.head.appendChild(link);
  });

  // 添加预连接提示
  const preconnectHints = [
    'https://unpkg.com',
  ];

  preconnectHints.forEach(domain => {
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = domain;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
  });
}

/**
 * 开始预加载热门交易对数据
 * Requirements 7.6: 热门交易对预加载
 */
async function startPopularPairPreloading(): Promise<void> {
  if (!performanceConfig.enablePreloading) return;

  try {
    // 获取热门交易对列表
    const popularPairs = getPopularTradingPairs();
    const timeframes: Timeframe[] = ['1h', '4h', '1d']; // 预加载常用时间框架

    // 创建预加载控制器
    preloadController = new AbortController();

    // 分批预加载，避免同时发起太多请求
    const batches = chunkArray(popularPairs, performanceConfig.maxConcurrentPreloads);
    
    for (const batch of batches) {
      if (preloadController.signal.aborted) break;
      
      const batchPromises = batch.map(pair => 
        preloadPairData(pair.tokenIn, pair.tokenOut, timeframes)
      );
      
      // 等待当前批次完成再继续下一批
      await Promise.allSettled(batchPromises);
      
      // 添加小延迟避免过度占用资源
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log('Popular pair preloading completed');
  } catch (error) {
    console.warn('Popular pair preloading failed:', error);
  }
}

/**
 * 获取热门交易对列表
 * Requirements 7.6: 热门交易对预加载
 */
function getPopularTradingPairs(): Array<{ tokenIn: TokenInfo; tokenOut: TokenInfo }> {
  // 定义热门交易对
  const popularPairs = [
    // 以太坊主网热门对
    {
      tokenIn: {
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
      },
      tokenOut: {
        address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
      },
    },
    {
      tokenIn: {
        address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
        symbol: 'WBTC',
        name: 'Wrapped BTC',
        decimals: 8,
        chainId: 1,
      },
      tokenOut: {
        address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
      },
    },
    {
      tokenIn: {
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
      },
      tokenOut: {
        address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        symbol: 'USDT',
        name: 'Tether USD',
        decimals: 6,
        chainId: 1,
      },
    },
  ];

  return popularPairs;
}

/**
 * 预加载单个交易对的数据
 */
async function preloadPairData(
  tokenIn: TokenInfo, 
  tokenOut: TokenInfo, 
  timeframes: Timeframe[]
): Promise<void> {
  const pairKey = `${tokenIn.address}/${tokenOut.address}`;
  
  // 避免重复预加载
  if (preloadingPairs.has(pairKey)) {
    return preloadingPairs.get(pairKey);
  }

  const preloadPromise = (async () => {
    try {
      // 动态导入历史数据服务
      const { historicalDataService } = await import('../services/HistoricalDataService.js');
      
      // 预加载多个时间框架的数据
      const preloadPromises = timeframes.map(async timeframe => {
        const now = Date.now();
        const timeframeMs = getTimeframeMs(timeframe);
        const periodsToLoad = getPreloadPeriods(timeframe);
        
        const params = {
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          chainId: tokenIn.chainId,
          timeframe,
          from: now - periodsToLoad * timeframeMs,
          to: now,
          limit: periodsToLoad,
        };
        
        return historicalDataService.getHistoricalData(params);
      });
      
      await Promise.allSettled(preloadPromises);
      console.log(`Preloaded data for ${tokenIn.symbol}/${tokenOut.symbol}`);
    } catch (error) {
      console.warn(`Failed to preload ${tokenIn.symbol}/${tokenOut.symbol}:`, error);
    } finally {
      preloadingPairs.delete(pairKey);
    }
  })();

  preloadingPairs.set(pairKey, preloadPromise);
  return preloadPromise;
}

/**
 * 工具函数：将数组分块
 */
function chunkArray<T>(array: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * 工具函数：获取时间框架的毫秒数
 */
function getTimeframeMs(timeframe: Timeframe): number {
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
 * 工具函数：获取预加载周期数
 */
function getPreloadPeriods(timeframe: Timeframe): number {
  const preloadPeriods = {
    '1m': 60,    // 1小时
    '5m': 72,    // 6小时
    '15m': 96,   // 24小时
    '1h': 168,   // 7天
    '4h': 180,   // 30天
    '1d': 90,    // 3个月
    '1w': 52,    // 1年
  };
  
  return preloadPeriods[timeframe] || 100;
}

/**
 * 创建图表实例的工厂函数
 * 
 * @param container HTML element to mount the chart
 * @param config Chart configuration
 * @returns Promise resolving to chart instance
 */
export async function createTradingViewChart(
  container: HTMLElement,
  config: ChartConfig
): Promise<ITradingViewChart> {
  // 确保库已加载
  await loadTradingViewLibrary();
  
  const LightweightCharts = getTradingViewLibrary();
  if (!LightweightCharts) {
    throw new Error('TradingView library not available');
  }

  // 动态导入图表容器组件
  const { TradingViewChartInstance } = await import('../components/TradingViewChartContainer.js');
  
  // 创建图表实例
  const chartInstance = new TradingViewChartInstance();
  await chartInstance.initialize(container, config);
  
  return chartInstance;
}

/**
 * 清理TradingView相关资源
 */
export function cleanupTradingView(): void {
  // 停止预加载
  if (preloadController) {
    preloadController.abort();
    preloadController = null;
  }

  // 清理预加载状态
  preloadQueue.clear();
  preloadingPairs.clear();

  // 检查是否在浏览器环境
  if (typeof window !== 'undefined') {
    // 清理全局引用
    if ((window as any).LightweightCharts) {
      delete (window as any).LightweightCharts;
    }
  }
  
  // 重置状态
  isLoaded = false;
  isLoading = false;
  loadPromise = null;
  
  // 重置系列构造函数
  CandlestickSeriesConstructor = null;
  HistogramSeriesConstructor = null;
  LineSeriesConstructor = null;
  AreaSeriesConstructor = null;
}

// 错误处理
export class TradingViewLoadError extends Error {
  constructor(message: string, public originalError?: Error) {
    super(message);
    this.name = 'TradingViewLoadError';
  }
}

/**
 * 获取性能统计信息
 */
export function getPerformanceStats() {
  return {
    isLoaded,
    isLoading,
    preloadQueueSize: preloadQueue.size,
    activePreloads: preloadingPairs.size,
    config: performanceConfig,
  };
}

/**
 * 更新性能配置
 */
export function updatePerformanceConfig(updates: Partial<PerformanceConfig>): void {
  Object.assign(performanceConfig, updates);
}

/**
 * 手动触发热门交易对预加载
 * Requirements 7.6: 热门交易对预加载
 */
export async function triggerPopularPairPreloading(): Promise<void> {
  if (!isLoaded) {
    await loadTradingViewLibrary();
  }
  
  return startPopularPairPreloading();
}

/**
 * 预加载特定交易对
 */
export async function preloadSpecificPair(
  tokenIn: TokenInfo,
  tokenOut: TokenInfo,
  timeframes: Timeframe[] = ['1h', '4h', '1d']
): Promise<void> {
  if (!isLoaded) {
    await loadTradingViewLibrary();
  }
  
  return preloadPairData(tokenIn, tokenOut, timeframes);
}

// 导出加载状态检查函数
export const TradingViewLoader = {
  load: loadTradingViewLibrary,
  isLoaded: isTradingViewLoaded,
  getLibrary: getTradingViewLibrary,
  getSeriesConstructors: getSeriesConstructors,
  preload: preloadTradingViewLibrary,
  createChart: createTradingViewChart,
  cleanup: cleanupTradingView,
  // 新增性能优化相关方法
  getStats: getPerformanceStats,
  updateConfig: updatePerformanceConfig,
  triggerPreloading: triggerPopularPairPreloading,
  preloadPair: preloadSpecificPair,
} as const;