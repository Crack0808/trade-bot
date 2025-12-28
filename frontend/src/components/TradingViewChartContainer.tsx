/**
 * TradingView Chart Container
 * 
 * 专业的TradingView图表容器组件，集成UDF Datafeed和实时数据
 * 实现ITradingViewChart接口，提供完整的图表功能
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { 
  ChartConfig, 
  ITradingViewChart, 
  ChartTheme, 
  Timeframe, 
  OHLCV,
  TokenInfo,
  TickData,
  Bar,
  SymbolInfo
} from '../types/tradingview.js';
import { loadTradingViewLibrary, getTradingViewLibrary, TradingViewLoader, getSeriesConstructors } from '../utils/tradingViewLoader.js';
import { udfDatafeed } from '../services/UDFDatafeed.js';
import { realTimeService } from '../services/RealTimeService.js';

// 响应式断点定义
const BREAKPOINTS = {
  mobile: 768,
  tablet: 1024,
  desktop: 1440,
} as const;

// 设备类型
type DeviceType = 'mobile' | 'tablet' | 'desktop';

// 响应式配置
interface ResponsiveConfig {
  minHeight: number;
  showToolbar: boolean;
  showVolumePane: boolean;
  showRightPriceScale: boolean;
  showTimeScale: boolean;
  enableTouchGestures: boolean;
  fontSize: number;
  gridVisible: boolean;
}

// 定义错误类
class TradingViewError extends Error {
  public code: string;
  
  constructor(message: string, code: string) {
    super(message);
    this.name = 'TradingViewError';
    this.code = code;
  }
}

interface TradingViewChartContainerProps {
  config: ChartConfig;
  className?: string;
  onChartReady?: () => void;
  onError?: (error: Error) => void;
  onInstanceReady?: (instance: TradingViewChartInstance) => void;
  data?: OHLCV[];
  // 新增：代币信息用于实时数据订阅
  tokenIn?: TokenInfo;
  tokenOut?: TokenInfo;
  // 新增：符号信息
  symbol?: string;
  // 新增：响应式配置
  responsive?: boolean;
  minHeight?: number;
  maxHeight?: number;
}

/**
 * TradingView Chart Container React组件
 * Requirements 6.4: 响应式设计
 * Requirements 9.1: 容器尺寸自适应
 * Requirements 9.2: 移动端触控支持
 * Requirements 9.5: 屏幕方向变化处理
 */
export function TradingViewChartContainer({
  config,
  className = '',
  onChartReady,
  onError,
  onInstanceReady,
  data = [],
  tokenIn,
  tokenOut,
  symbol,
  responsive = true,
  minHeight = 300,
  maxHeight,
}: TradingViewChartContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<TradingViewChartInstance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentSymbol, setCurrentSymbol] = useState<string>(symbol || config.symbol || 'WETH/USDC');
  const realTimeUnsubscribeRef = useRef<(() => void) | null>(null);
  
  // 响应式状态
  const [deviceType, setDeviceType] = useState<DeviceType>('desktop');
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  // 检测设备类型
  const detectDeviceType = useCallback((width: number): DeviceType => {
    if (width < BREAKPOINTS.mobile) return 'mobile';
    if (width < BREAKPOINTS.tablet) return 'tablet';
    return 'desktop';
  }, []);

  // 检测屏幕方向
  const detectOrientation = useCallback((width: number, height: number): 'portrait' | 'landscape' => {
    return width > height ? 'landscape' : 'portrait';
  }, []);

  // 获取响应式配置
  const getResponsiveConfig = useCallback((deviceType: DeviceType, orientation: 'portrait' | 'landscape'): ResponsiveConfig => {
    const baseConfig: ResponsiveConfig = {
      minHeight: minHeight,
      showToolbar: true,
      showVolumePane: true,
      showRightPriceScale: true,
      showTimeScale: true,
      enableTouchGestures: false,
      fontSize: 12,
      gridVisible: true,
    };

    switch (deviceType) {
      case 'mobile':
        return {
          ...baseConfig,
          minHeight: Math.max(minHeight, orientation === 'portrait' ? 250 : 200),
          showToolbar: false,
          showVolumePane: orientation === 'landscape',
          showRightPriceScale: true,
          showTimeScale: orientation === 'landscape',
          enableTouchGestures: true,
          fontSize: 10,
          gridVisible: false,
        };
      
      case 'tablet':
        return {
          ...baseConfig,
          minHeight: Math.max(minHeight, 300),
          showToolbar: true,
          showVolumePane: true,
          showRightPriceScale: true,
          showTimeScale: true,
          enableTouchGestures: true,
          fontSize: 11,
          gridVisible: true,
        };
      
      default: // desktop
        return baseConfig;
    }
  }, [minHeight]);

  // 处理窗口大小变化
  const handleResize = useCallback(() => {
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const newWidth = rect.width;
    const newHeight = rect.height;
    
    const newDeviceType = detectDeviceType(newWidth);
    const newOrientation = detectOrientation(newWidth, newHeight);
    
    // 更新状态
    setContainerSize({ width: newWidth, height: newHeight });
    
    if (newDeviceType !== deviceType) {
      setDeviceType(newDeviceType);
    }
    
    if (newOrientation !== orientation) {
      setOrientation(newOrientation);
    }

    // 更新图表尺寸
    if (chartInstanceRef.current) {
      chartInstanceRef.current.resize(newWidth, newHeight);
      
      // 如果设备类型或方向改变，重新应用响应式配置
      if (newDeviceType !== deviceType || newOrientation !== orientation) {
        const responsiveConfig = getResponsiveConfig(newDeviceType, newOrientation);
        chartInstanceRef.current.applyResponsiveConfig(responsiveConfig);
      }
    }
  }, [deviceType, orientation, detectDeviceType, detectOrientation, getResponsiveConfig]);

  // 设置ResizeObserver
  useEffect(() => {
    if (!responsive || !containerRef.current) return;

    // 创建ResizeObserver
    resizeObserverRef.current = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // 使用requestAnimationFrame优化性能
        requestAnimationFrame(() => {
          handleResize();
        });
      }
    });

    // 开始观察
    resizeObserverRef.current.observe(containerRef.current);

    // 初始化尺寸
    handleResize();

    return () => {
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = null;
      }
    };
  }, [responsive, handleResize]);

  // 监听屏幕方向变化 (Requirements 9.5: 屏幕方向变化处理)
  useEffect(() => {
    if (!responsive) return;

    const handleOrientationChange = () => {
      // 延迟处理，等待浏览器完成方向变化
      setTimeout(() => {
        handleResize();
      }, 100);
    };

    // 监听方向变化事件
    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.removeEventListener('resize', handleResize);
    };
  }, [responsive, handleResize]);

  // 初始化图表
  const initializeChart = useCallback(async () => {
    // 获取容器引用的快照，避免在异步操作中引用变化
    const container = containerRef.current;
    
    if (!container) {
      console.warn('Chart container ref is not available');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      console.log('Initializing chart...', { 
        containerSize: { 
          width: container.clientWidth, 
          height: container.clientHeight 
        },
        symbol: currentSymbol,
        config 
      });

      // 确保容器有尺寸
      if (container.clientWidth === 0 || container.clientHeight === 0) {
        console.warn('Container has zero dimensions, waiting for resize...');
        // 等待容器获得尺寸
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // 重新检查容器是否仍然存在（可能在等待期间被卸载）
        if (!containerRef.current) {
          console.warn('Container was unmounted during initialization');
          return;
        }
        
        if (containerRef.current.clientWidth === 0 || containerRef.current.clientHeight === 0) {
          throw new Error('Chart container has no dimensions');
        }
      }

      // 确保TradingView库已加载
      console.log('Loading TradingView library...');
      await loadTradingViewLibrary();
      console.log('TradingView library loaded');
      
      // 再次检查容器是否仍然存在（库加载可能需要时间）
      if (!containerRef.current) {
        console.warn('Container was unmounted after library load');
        return;
      }
      
      // 获取当前响应式配置
      const responsiveConfig = getResponsiveConfig(deviceType, orientation);
      
      // 创建图表实例
      console.log('Creating chart instance...');
      const chartInstance = new TradingViewChartInstance();
      
      // 最终检查容器是否存在
      if (!containerRef.current) {
        console.warn('Container was unmounted before chart initialization');
        return;
      }
      
      await chartInstance.initialize(containerRef.current, config, responsiveConfig);
      console.log('Chart instance initialized');
      
      // 连接UDF Datafeed
      console.log('Connecting datafeed...');
      await chartInstance.connectDatafeed(udfDatafeed);
      console.log('Datafeed connected');
      
      chartInstanceRef.current = chartInstance;
      
      // 通知父组件图表实例已准备就绪
      onInstanceReady?.(chartInstance);
      
      // 设置符号
      if (currentSymbol) {
        console.log('Setting symbol:', currentSymbol);
        await chartInstance.setSymbol(currentSymbol);
      }
      
      // 如果有静态数据，设置数据
      if (data.length > 0) {
        console.log('Setting static data:', data.length, 'bars');
        chartInstance.setData(data);
      } else {
        // 从UDF获取历史数据
        console.log('Loading historical data...');
        try {
          await chartInstance.loadHistoricalData(currentSymbol, config.timeframe);
          console.log('Historical data loaded successfully');
        } catch (historyError) {
          console.warn('Failed to load historical data, chart will display with test data:', historyError);
          // Don't throw - let the chart display with test data
        }
      }

      console.log('Chart initialization completed successfully');
      setIsLoading(false);
      onChartReady?.();
    } catch (err) {
      console.error('Chart initialization error:', err);
      const error = err instanceof Error ? err : new Error('Chart initialization failed');
      setError(error.message);
      setIsLoading(false);
      onError?.(error);
    }
  // 使用稳定的依赖项，避免不必要的重新初始化
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSymbol, config.timeframe, config.theme]);

  // 设置实时数据订阅
  const setupRealTimeSubscription = useCallback(() => {
    // 清理现有订阅
    if (realTimeUnsubscribeRef.current) {
      realTimeUnsubscribeRef.current();
      realTimeUnsubscribeRef.current = null;
    }

    // 如果有代币信息，订阅实时价格更新
    if (tokenIn && tokenOut && chartInstanceRef.current) {
      realTimeUnsubscribeRef.current = realTimeService.subscribePriceUpdates(
        tokenIn,
        tokenOut,
        (quote) => {
          // 将价格更新转换为图表数据
          const tickData: TickData = {
            symbol: currentSymbol,
            price: Number(quote.price) / Math.pow(10, quote.decimals),
            volume: 0, // 实时价格更新通常不包含成交量
            timestamp: quote.timestamp,
            change24h: 0,
            high24h: 0,
            low24h: 0,
          };
          
          chartInstanceRef.current?.updateRealTimeData(tickData);
        }
      );
    }
  }, [tokenIn, tokenOut, currentSymbol]);

  // 防止重复初始化的标志 - 使用模块级别的 WeakMap 来跟踪已初始化的容器
  const isInitializingRef = useRef(false);
  const mountedRef = useRef(true);

  // 组件挂载时初始化图表
  useEffect(() => {
    // 标记组件已挂载
    mountedRef.current = true;
    
    // 等待容器元素渲染完成并确保有尺寸
    const checkAndInit = () => {
      // 检查组件是否仍然挂载
      if (!mountedRef.current) {
        return;
      }
      
      // 如果正在初始化，跳过
      if (isInitializingRef.current) {
        return;
      }
      
      // 如果已经有图表实例，跳过
      if (chartInstanceRef.current) {
        return;
      }
      
      // 检查容器是否已经有 canvas 元素（说明图表已经创建）
      if (containerRef.current && containerRef.current.querySelector('canvas')) {
        console.log('Container already has canvas, skipping initialization');
        return;
      }
      
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          isInitializingRef.current = true;
          initializeChart().then(() => {
            isInitializingRef.current = false;
          }).catch((err) => {
            console.error('Chart initialization failed:', err);
            isInitializingRef.current = false;
          });
        } else {
          // 如果容器还没有尺寸，等待一段时间后重试
          setTimeout(checkAndInit, 100);
        }
      } else {
        // 如果容器还没有挂载，稍后重试
        setTimeout(checkAndInit, 50);
      }
    };

    // 立即检查，如果失败则稍后重试
    checkAndInit();

    // 清理函数
    return () => {
      // 标记组件已卸载
      mountedRef.current = false;
      
      if (realTimeUnsubscribeRef.current) {
        realTimeUnsubscribeRef.current();
        realTimeUnsubscribeRef.current = null;
      }
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
      // 重置初始化标志
      isInitializingRef.current = false;
    };
  }, [initializeChart]);

  // 设置实时订阅
  useEffect(() => {
    if (!isLoading && chartInstanceRef.current) {
      setupRealTimeSubscription();
    }
  }, [setupRealTimeSubscription, isLoading]);

  // 当配置变化时重新初始化
  useEffect(() => {
    if (chartInstanceRef.current && !isLoading) {
      chartInstanceRef.current.applyTheme(getChartTheme(config.theme));
    }
  }, [config.theme, isLoading]);

  // 当数据变化时更新图表
  useEffect(() => {
    if (chartInstanceRef.current && data.length > 0) {
      chartInstanceRef.current.setData(data);
    }
  }, [data]);

  // 性能优化：预加载当前交易对数据
  useEffect(() => {
    if (tokenIn && tokenOut && responsive) {
      // 异步预加载，不阻塞UI
      TradingViewLoader.preloadPair(tokenIn, tokenOut, ['1h', '4h', '1d']).catch(error => {
        console.warn('Failed to preload pair data:', error);
      });
    }
  }, [tokenIn, tokenOut, responsive]);

  // 暴露图表实例方法
  const setSymbol = useCallback(async (newSymbol: string) => {
    if (chartInstanceRef.current && newSymbol !== currentSymbol) {
      setCurrentSymbol(newSymbol);
      await chartInstanceRef.current.setSymbol(newSymbol);
      // 重新加载历史数据
      await chartInstanceRef.current.loadHistoricalData(newSymbol, config.timeframe);
    }
  }, [currentSymbol, config.timeframe]);

  const setTimeframe = useCallback(async (timeframe: Timeframe) => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.setTimeframe(timeframe);
      // 重新加载历史数据
      await chartInstanceRef.current.loadHistoricalData(currentSymbol, timeframe);
    }
  }, [currentSymbol]);

  const applyTheme = useCallback((theme: ChartTheme) => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.applyTheme(theme);
    }
  }, []);

  // 监听符号变化
  useEffect(() => {
    if (symbol && symbol !== currentSymbol) {
      setSymbol(symbol);
    }
  }, [symbol, currentSymbol, setSymbol]);

  // 移动端触控事件处理函数 (Requirements 9.2: 移动端触控支持)
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    // 阻止默认的滚动行为，让图表处理触控
    if (e.touches.length === 2) {
      e.preventDefault(); // 双指缩放
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    // 双指操作时阻止页面滚动
    if (e.touches.length === 2) {
      e.preventDefault();
    }
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    // 清理触控状态
    if (e.touches.length === 0) {
      // 触控结束
    }
  }, []);

  // 渲染图表容器（始终渲染容器，以便 ref 可以设置）
  return (
    <div 
      ref={containerRef} 
      className={`${className}`}
      style={{ 
        minHeight: responsive ? getResponsiveConfig(deviceType, orientation).minHeight : minHeight,
        maxHeight: maxHeight,
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: 'hidden', // 防止内容溢出
        // 移动端触控优化
        touchAction: responsive && deviceType === 'mobile' ? 'pan-x pan-y' : 'auto',
        // 防止选择文本
        userSelect: 'none',
        // 优化渲染性能
        willChange: 'transform',
      }}
      // 移动端触控事件处理 (Requirements 9.2: 移动端触控支持)
      onTouchStart={responsive && deviceType === 'mobile' ? handleTouchStart : undefined}
      onTouchMove={responsive && deviceType === 'mobile' ? handleTouchMove : undefined}
      onTouchEnd={responsive && deviceType === 'mobile' ? handleTouchEnd : undefined}
    >
      {/* 成交量标签 - 类似 DEXScreener 样式 */}
      {!isLoading && !error && (
        <div className="absolute left-2 bottom-16 z-20 pointer-events-none">
          <span className="text-xs text-gray-400">Volume</span>
        </div>
      )}

      {/* 加载状态覆盖层 */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-800 rounded-lg z-10">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-2"></div>
            <p className="text-gray-400 text-sm">加载图表中...</p>
          </div>
        </div>
      )}

      {/* 错误状态覆盖层 */}
      {error && !isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-800 rounded-lg z-10">
          <div className="text-center">
            <div className="text-red-500 text-2xl mb-2">⚠️</div>
            <p className="text-red-400 text-sm mb-2">图表加载失败</p>
            <p className="text-gray-500 text-xs mb-4">{error}</p>
            <button
              onClick={initializeChart}
              className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
            >
              重试
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * TradingView Chart Instance类
 * 实现ITradingViewChart接口，集成UDF Datafeed和响应式设计
 * Requirements 6.4: 响应式设计
 * Requirements 9.1: 容器尺寸自适应
 */
export class TradingViewChartInstance implements ITradingViewChart {
  private chart: any = null;
  private candlestickSeries: any = null;
  private volumeSeries: any = null;
  private container: HTMLElement | null = null;
  private currentConfig: ChartConfig | null = null;
  private responsiveConfig: ResponsiveConfig | null = null;
  private datafeed: any = null;
  private currentSymbolInfo: SymbolInfo | null = null;
  private realTimeSubscription: string | null = null;

  async initialize(container: HTMLElement, config: ChartConfig, responsiveConfig?: ResponsiveConfig): Promise<void> {
    // 防御性检查：确保容器存在
    if (!container) {
      throw new TradingViewError('Chart container is null or undefined', 'CONTAINER_NULL');
    }

    const LightweightCharts = getTradingViewLibrary();
    if (!LightweightCharts) {
      throw new TradingViewError('TradingView library not loaded', 'LIBRARY_NOT_LOADED');
    }

    // 如果已经有图表实例，先销毁
    if (this.chart) {
      console.log('Destroying existing chart instance before creating new one');
      try {
        this.chart.remove();
      } catch (err) {
        console.warn('Error removing existing chart:', err);
      }
      this.chart = null;
      this.candlestickSeries = null;
      this.volumeSeries = null;
    }

    this.container = container;
    this.currentConfig = config;
    this.responsiveConfig = responsiveConfig || null;

    // 确保容器有尺寸，使用默认值作为后备
    const width = container.clientWidth || container.offsetWidth || 800;
    const height = container.clientHeight || container.offsetHeight || 400;

    if (width === 0 || height === 0) {
      console.warn(`Container has zero dimensions, using defaults: ${width}x${height}`);
    }

    console.log('Creating chart with dimensions:', { width, height });

    // lightweight-charts v5 使用命名导出
    const createChartFn = (LightweightCharts as any).createChart;
    if (!createChartFn || typeof createChartFn !== 'function') {
      console.error('Available keys:', Object.keys(LightweightCharts || {}));
      throw new Error('createChart function not found in lightweight-charts module');
    }

    // 获取系列构造函数 (v5 API)
    const { CandlestickSeries, HistogramSeries } = getSeriesConstructors();
    if (!CandlestickSeries) {
      throw new Error('CandlestickSeries not found in lightweight-charts module');
    }

    // 获取专业DEX主题
    const theme = getChartTheme(config.theme);
    const chartOptions = getDEXChartOptions(theme, responsiveConfig);

    // 创建图表
    this.chart = createChartFn(container, {
      width,
      height,
      ...chartOptions,
    });

    console.log('Chart created successfully');
    console.log('Chart object:', this.chart);
    console.log('Container children after chart creation:', container.children.length);
    
    // 检查容器中是否有 canvas 元素
    const canvasElements = container.querySelectorAll('canvas');
    console.log('Canvas elements in container:', canvasElements.length);
    if (canvasElements.length > 0) {
      canvasElements.forEach((canvas, index) => {
        console.log(`Canvas ${index} dimensions:`, {
          width: canvas.width,
          height: canvas.height,
          clientWidth: canvas.clientWidth,
          clientHeight: canvas.clientHeight,
          style: canvas.style.cssText
        });
      });
    } else {
      console.error('NO CANVAS ELEMENTS FOUND - Chart may not have rendered correctly');
    }

    if (!this.chart) {
      throw new Error('Chart object is null or undefined');
    }

    // 验证图表方法存在
    if (typeof this.chart.addSeries !== 'function') {
      console.error('Chart addSeries method not found. Available methods:', Object.keys(this.chart));
      throw new Error('Chart addSeries method not available');
    }

    // 创建K线系列 - 使用 lightweight-charts v5 API: chart.addSeries(SeriesType, options)
    try {
      console.log('Creating candlestick series with v5 API...');
      
      this.candlestickSeries = this.chart.addSeries(CandlestickSeries, {
        upColor: theme.candleUpColor,
        downColor: theme.candleDownColor,
        borderUpColor: theme.candleUpColor,
        borderDownColor: theme.candleDownColor,
        wickUpColor: theme.candleUpColor,
        wickDownColor: theme.candleDownColor,
        borderVisible: true,
        wickVisible: true,
        priceFormat: {
          type: 'price',
          precision: 6,
          minMove: 0.000001,
        },
      });
      
      console.log('Candlestick series created successfully');
    } catch (err: any) {
      console.error('Failed to create candlestick series:', err);
      throw err;
    }

    // 创建成交量系列 - 使用 lightweight-charts v5 API
    // 成交量显示在主图表底部，类似 DEXScreener 样式
    if ((!responsiveConfig || responsiveConfig.showVolumePane) && HistogramSeries) {
      try {
        this.volumeSeries = this.chart.addSeries(HistogramSeries, {
          color: theme.volumeUpColor,
          priceFormat: {
            type: 'volume',
          },
          priceScaleId: 'volume', // 使用独立的价格刻度ID
          lastValueVisible: false, // 不显示最后值标签
          priceLineVisible: false, // 不显示价格线
        });
        
        // 设置成交量价格刻度 - 显示在底部15%区域，不显示Y轴（类似DEXScreener）
        this.volumeSeries.priceScale().applyOptions({
          scaleMargins: {
            top: 0.85, // 顶部留85%给K线
            bottom: 0,
          },
          visible: false, // 不显示成交量的Y轴刻度
          borderVisible: false,
        });
        
        console.log('Volume series created successfully');
      } catch (err) {
        console.warn('Failed to create volume series:', err);
        // 成交量系列创建失败不应该阻止图表显示
      }
    }

    // 应用主题和响应式配置
    this.applyTheme(getChartTheme(config.theme));
    
    // 处理容器大小变化
    this.setupResizeObserver();
  }

  /**
   * 连接UDF Datafeed
   */
  async connectDatafeed(datafeed: any): Promise<void> {
    this.datafeed = datafeed;
    
    // 初始化datafeed配置
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Datafeed initialization timeout'));
      }, 10000);

      this.datafeed.onReady((config: any) => {
        clearTimeout(timeout);
        console.log('UDF Datafeed connected:', config);
        resolve();
      });
    });
  }

  /**
   * 加载历史数据
   */
  async loadHistoricalData(symbol: string, timeframe: Timeframe): Promise<void> {
    if (!this.datafeed) {
      throw new Error('Datafeed not connected');
    }

    console.log('loadHistoricalData called with:', { symbol, timeframe });

    // 首先解析符号
    await this.resolveSymbol(symbol);

    if (!this.currentSymbolInfo) {
      throw new Error('Failed to resolve symbol');
    }

    console.log('Symbol resolved:', this.currentSymbolInfo);

    // 获取历史数据
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Historical data loading timeout'));
      }, 15000);

      const now = Math.floor(Date.now() / 1000);
      const from = now - (30 * 24 * 60 * 60); // 30天前

      console.log('Requesting bars:', { from, to: now, resolution: this.timeframeToResolution(timeframe) });

      this.datafeed.getBars(
        this.currentSymbolInfo,
        this.timeframeToResolution(timeframe),
        {
          from,
          to: now,
          firstDataRequest: true,
        },
        (bars: Bar[], _meta: any) => {
          clearTimeout(timeout);
          
          console.log('getBars callback received:', bars.length, 'bars');
          if (bars.length > 0) {
            console.log('First bar:', bars[0]);
            console.log('Last bar:', bars[bars.length - 1]);
            this.setHistoricalData(bars);
          } else {
            console.warn('No bars received from datafeed');
          }
          
          resolve();
        },
        (error: string) => {
          clearTimeout(timeout);
          console.warn('Historical data loading failed:', error);
          // 不抛出错误，允许图表继续工作
          resolve();
        }
      );
    });
  }

  /**
   * 解析符号信息
   */
  private async resolveSymbol(symbol: string): Promise<void> {
    if (!this.datafeed) return;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Symbol resolution timeout'));
      }, 10000);

      this.datafeed.resolveSymbol(
        symbol,
        (symbolInfo: SymbolInfo) => {
          clearTimeout(timeout);
          this.currentSymbolInfo = symbolInfo;
          resolve();
        },
        (error: string) => {
          clearTimeout(timeout);
          reject(new Error(`Symbol resolution failed: ${error}`));
        }
      );
    });
  }

  async setSymbol(symbol: string): Promise<void> {
    if (!this.currentConfig) return;
    
    this.currentConfig.symbol = symbol;
    
    // 解析新符号
    await this.resolveSymbol(symbol);
    
    console.log('Symbol changed to:', symbol);
  }

  setTimeframe(timeframe: Timeframe): void {
    if (!this.currentConfig) return;
    
    this.currentConfig.timeframe = timeframe;
    console.log('Timeframe changed to:', timeframe);
  }

  /**
   * 设置历史数据
   */
  private setHistoricalData(bars: Bar[]): void {
    if (!this.candlestickSeries) {
      console.warn('Candlestick series not available, cannot set historical data');
      return;
    }

    console.log('Setting historical data:', bars.length, 'bars');
    
    // 如果没有数据，使用测试数据
    if (bars.length === 0) {
      console.log('No bars received, using test data');
      bars = this.generateTestData();
    }
    
    if (bars.length > 0) {
      console.log('First bar:', bars[0]);
      console.log('Last bar:', bars[bars.length - 1]);
    }

    // 转换数据格式 - 确保时间是秒级Unix时间戳
    const candleData = bars.map(bar => ({
      time: bar.time as any, // lightweight-charts expects UTCTimestamp (seconds)
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
    }));

    // 获取当前主题
    const theme = getChartTheme(this.currentConfig?.theme || 'dark');

    // 设置K线数据
    console.log('Setting candlestick data, first item:', candleData[0]);
    try {
      this.candlestickSeries.setData(candleData);
      console.log('Candlestick data set successfully');
    } catch (err) {
      console.error('Error setting candlestick data:', err);
    }

    // 如果有成交量系列，设置成交量数据
    if (this.volumeSeries) {
      const volumeData = bars.map(bar => ({
        time: bar.time as any,
        value: bar.volume,
        // 根据涨跌动态设置成交量颜色
        color: bar.close >= bar.open ? theme.volumeUpColor : theme.volumeDownColor,
      }));
      console.log('Setting volume data...');
      try {
        this.volumeSeries.setData(volumeData);
        console.log('Volume data set successfully');
      } catch (err) {
        console.error('Error setting volume data:', err);
      }
    }

    // 自动调整视图到最佳显示范围
    if (this.chart) {
      console.log('Fitting content to view...');
      try {
        this.chart.timeScale().fitContent();
        console.log('Content fitted successfully');
      } catch (err) {
        console.error('Error fitting content:', err);
      }
    }
  }

  /**
   * 生成测试数据用于调试
   * 根据当前符号生成合理的价格范围
   */
  private generateTestData(): Bar[] {
    const bars: Bar[] = [];
    const now = Math.floor(Date.now() / 1000);
    const hourInSeconds = 3600;
    
    // 根据符号确定基础价格
    const symbol = this.currentConfig?.symbol || 'WETH/USDC';
    const baseSymbol = symbol.split('/')[0].toUpperCase();
    
    // 常见代币的基础价格映射
    const basePriceMap: Record<string, number> = {
      'WETH': 2500,
      'ETH': 2500,
      'WBTC': 45000,
      'BTC': 45000,
      'WBNB': 300,
      'BNB': 300,
      'WMATIC': 0.8,
      'MATIC': 0.8,
      'UNI': 8,
      'LINK': 15,
      'AAVE': 100,
    };
    
    let price = basePriceMap[baseSymbol] || 100;
    const volatility = price * 0.02; // 2% 波动

    for (let i = 100; i >= 0; i--) {
      const time = now - i * hourInSeconds;
      const change = (Math.random() - 0.5) * volatility;
      const open = price;
      const close = price + change;
      const high = Math.max(open, close) + Math.random() * (volatility * 0.4);
      const low = Math.min(open, close) - Math.random() * (volatility * 0.4);
      const volume = Math.random() * 1000000;

      bars.push({
        time,
        open,
        high,
        low,
        close,
        volume,
      });

      price = close;
    }

    console.log('Generated test data:', bars.length, 'bars, base price:', basePriceMap[baseSymbol] || 100);
    return bars;
  }

  /**
   * 更新实时数据
   */
  updateRealTimeData(tickData: TickData): void {
    if (!this.candlestickSeries) return;

    // 获取当前时间（分钟级别）
    const currentTime = Math.floor(tickData.timestamp / 60000) * 60;
    
    // 创建或更新当前K线
    const candleUpdate = {
      time: currentTime,
      open: tickData.price,
      high: tickData.price,
      low: tickData.price,
      close: tickData.price,
    };

    // 更新K线数据
    this.candlestickSeries.update(candleUpdate);
  }

  /**
   * 调整图表尺寸
   * Requirements 9.1: 容器尺寸自适应
   */
  resize(width: number, height: number): void {
    if (!this.chart) return;

    // 应用最小高度限制
    const minHeight = this.responsiveConfig?.minHeight || 300;
    const adjustedHeight = Math.max(height, minHeight);

    this.chart.applyOptions({ 
      width: Math.max(width, 200), // 最小宽度200px
      height: adjustedHeight 
    });
  }

  /**
   * 应用响应式配置
   * Requirements 6.4: 响应式设计
   */
  applyResponsiveConfig(responsiveConfig: ResponsiveConfig): void {
    if (!this.chart) return;

    this.responsiveConfig = responsiveConfig;

    // 获取当前主题
    const theme = getChartTheme(this.currentConfig?.theme || 'dark');
    
    // 应用响应式图表选项
    const chartOptions = getDEXChartOptions(theme, responsiveConfig);
    this.chart.applyOptions(chartOptions);

    // 处理成交量系列的显示/隐藏
    if (responsiveConfig.showVolumePane) {
      // 如果需要显示成交量但系列不存在，创建它
      if (!this.volumeSeries) {
        const { HistogramSeries } = getSeriesConstructors();
        if (HistogramSeries) {
          this.volumeSeries = this.chart.addSeries(HistogramSeries, {
            color: theme.volumeUpColor,
            priceFormat: {
              type: 'volume',
            },
            priceScaleId: 'volume',
            lastValueVisible: false,
            priceLineVisible: false,
          });
          
          this.volumeSeries.priceScale().applyOptions({
            scaleMargins: {
              top: 0.85,
              bottom: 0,
            },
            visible: false,
            borderVisible: false,
          });
        }
      }
    } else {
      // 如果不需要显示成交量且系列存在，移除它
      if (this.volumeSeries) {
        this.chart.removeSeries(this.volumeSeries);
        this.volumeSeries = null;
      }
    }

    // 应用触控手势配置
    if (responsiveConfig.enableTouchGestures) {
      this.enableTouchGestures();
    } else {
      this.disableTouchGestures();
    }
  }

  /**
   * 启用触控手势
   * Requirements 9.2: 移动端触控支持
   */
  private enableTouchGestures(): void {
    if (!this.chart) return;

    this.chart.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true, // 启用双指缩放
      },
    });
  }

  /**
   * 禁用触控手势
   */
  private disableTouchGestures(): void {
    if (!this.chart) return;

    this.chart.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: false,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: false,
      },
    });
  }

  setData(data: OHLCV[]): void {
    if (!this.candlestickSeries) {
      console.warn('Candlestick series not available, cannot set data');
      return;
    }

    // 转换数据格式
    const candleData = data.map(item => ({
      time: Math.floor(item.timestamp / 1000), // 转换为秒级时间戳
      open: item.open,
      high: item.high,
      low: item.low,
      close: item.close,
    }));

    // 设置K线数据
    this.candlestickSeries.setData(candleData);

    // 如果有成交量系列，设置成交量数据
    if (this.volumeSeries) {
      // 获取当前主题
      const theme = getChartTheme(this.currentConfig?.theme || 'dark');

      const volumeData = data.map(item => ({
        time: Math.floor(item.timestamp / 1000),
        value: item.volume,
        // 根据涨跌动态设置成交量颜色
        color: item.close >= item.open ? theme.volumeUpColor : theme.volumeDownColor,
      }));

      this.volumeSeries.setData(volumeData);
    }

    // 自动调整视图到最佳显示范围
    if (this.chart) {
      this.chart.timeScale().fitContent();
    }
  }

  destroy(): void {
    // 清理实时订阅
    if (this.realTimeSubscription) {
      this.realTimeSubscription = null;
    }

    // 清理图表
    if (this.chart) {
      try {
        this.chart.remove();
      } catch (err) {
        console.warn('Error removing chart:', err);
      }
      this.chart = null;
    }
    
    this.candlestickSeries = null;
    this.volumeSeries = null;
    this.container = null;
    this.currentConfig = null;
    this.datafeed = null;
    this.currentSymbolInfo = null;
  }

  /**
   * 时间框架转换为分辨率
   */
  private timeframeToResolution(timeframe: Timeframe): string {
    const resolutionMap: Record<Timeframe, string> = {
      '1m': '1',
      '5m': '5',
      '15m': '15',
      '1h': '60',
      '4h': '240',
      '1d': '1D',
      '1w': '1W',
    };
    return resolutionMap[timeframe] || '60';
  }

  applyTheme(theme: ChartTheme): void {
    if (!this.chart) return;

    // 应用专业DEX主题配置
    const chartOptions = getDEXChartOptions(theme, this.responsiveConfig || undefined);
    this.chart.applyOptions(chartOptions);

    // 更新K线颜色
    if (this.candlestickSeries) {
      this.candlestickSeries.applyOptions({
        upColor: theme.candleUpColor,
        downColor: theme.candleDownColor,
        borderDownColor: theme.candleDownColor,
        borderUpColor: theme.candleUpColor,
        wickDownColor: theme.candleDownColor,
        wickUpColor: theme.candleUpColor,
      });
    }

    // 更新成交量颜色
    if (this.volumeSeries) {
      this.volumeSeries.applyOptions({
        color: theme.volumeUpColor,
      });
    }
  }

  private setupResizeObserver(): void {
    if (!this.container || !this.chart) return;

    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        this.resize(width, height);
      }
    });

    resizeObserver.observe(this.container);
  }
}

/**
 * 获取图表主题配置
 * 专业DEX风格主题，匹配DEXTradingLayout的设计
 */
function getChartTheme(theme: 'dark' | 'light'): ChartTheme {
  if (theme === 'light') {
    return {
      backgroundColor: '#ffffff',
      gridColor: '#e5e7eb',
      textColor: '#374151',
      candleUpColor: '#10b981', // green-500
      candleDownColor: '#ef4444', // red-500
      volumeUpColor: '#10b981',
      volumeDownColor: '#ef4444',
    };
  }

  // 专业深色主题 - 匹配DEX界面
  return {
    backgroundColor: '#1f2937', // gray-800 - 匹配DEX背景
    gridColor: '#374151', // gray-700 - 匹配边框颜色
    textColor: '#d1d5db', // gray-300 - 匹配文本颜色
    candleUpColor: '#4ade80', // green-400 - 匹配涨幅颜色
    candleDownColor: '#f87171', // red-400 - 匹配跌幅颜色
    volumeUpColor: '#4ade80',
    volumeDownColor: '#f87171',
  };
}

/**
 * 获取专业DEX图表配置
 * 隐藏TradingView品牌元素，应用专业样式和响应式配置
 * Requirements 6.4: 响应式设计
 */
function getDEXChartOptions(theme: ChartTheme, responsiveConfig?: ResponsiveConfig) {
  const baseOptions = {
    layout: {
      background: { 
        type: 'solid' as const, 
        color: theme.backgroundColor 
      },
      textColor: theme.textColor,
      fontSize: responsiveConfig?.fontSize || 12,
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    grid: {
      vertLines: { 
        color: theme.gridColor,
        style: 1, // 实线
        visible: responsiveConfig?.gridVisible !== false,
      },
      horzLines: { 
        color: theme.gridColor,
        style: 1,
        visible: responsiveConfig?.gridVisible !== false,
      },
    },
    crosshair: {
      mode: 1, // CrosshairMode.Normal in v5
      vertLine: {
        color: theme.textColor,
        width: 1,
        style: 2, // LineStyle.Dashed
        visible: true,
        labelVisible: true,
      },
      horzLine: {
        color: theme.textColor,
        width: 1,
        style: 2, // LineStyle.Dashed
        visible: true,
        labelVisible: true,
      },
    },
    rightPriceScale: {
      borderColor: theme.gridColor,
      textColor: theme.textColor,
      entireTextOnly: false,
      visible: responsiveConfig?.showRightPriceScale !== false,
      borderVisible: true,
      scaleMargins: {
        top: 0.1,
        bottom: 0.1,
      },
    },
    timeScale: {
      borderColor: theme.gridColor,
      textColor: theme.textColor,
      timeVisible: true,
      secondsVisible: false,
      borderVisible: true,
      fixLeftEdge: false,
      fixRightEdge: false,
      visible: responsiveConfig?.showTimeScale !== false,
    },
    // 隐藏水印和品牌元素
    watermark: {
      visible: false,
    },
    // 响应式触控配置
    handleScroll: {
      mouseWheel: true,
      pressedMouseMove: true,
      horzTouchDrag: responsiveConfig?.enableTouchGestures || false,
      vertTouchDrag: responsiveConfig?.enableTouchGestures || false,
    },
    handleScale: {
      axisPressedMouseMove: true,
      mouseWheel: true,
      pinch: responsiveConfig?.enableTouchGestures || false,
    },
  };

  return baseOptions;
}

// 导出React Hook用于使用图表实例
export function useTradingViewChart(config: ChartConfig) {
  const [chartInstance, setChartInstance] = useState<TradingViewChartInstance | null>(null);
  const [isReady, setIsReady] = useState(false);

  const handleChartReady = useCallback(() => {
    setIsReady(true);
  }, []);

  const handleChartInstanceReady = useCallback((instance: TradingViewChartInstance) => {
    setChartInstance(instance);
  }, []);

  return {
    chartInstance,
    isReady,
    handleChartReady,
    setSymbol: async (symbol: string) => {
      if (chartInstance) {
        await chartInstance.setSymbol(symbol);
      }
    },
    setTimeframe: (timeframe: Timeframe) => {
      if (chartInstance) {
        chartInstance.setTimeframe(timeframe);
      }
    },
    TradingViewChartContainer: (props: Omit<TradingViewChartContainerProps, 'config'>) => (
      <TradingViewChartContainer
        {...props}
        config={config}
        onChartReady={() => {
          handleChartReady();
          if (props.onChartReady) {
            props.onChartReady();
          }
        }}
      />
    ),
  };
}