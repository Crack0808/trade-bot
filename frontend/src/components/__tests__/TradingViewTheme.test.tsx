/**
 * TradingView Theme Configuration Tests
 * 
 * 测试专业DEX主题配置和品牌元素隐藏
 * Validates: Requirements 6.1, 6.2, 6.3
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ChartConfig } from '../../types/tradingview';

// Mock lightweight-charts
vi.mock('lightweight-charts', () => {
  const mockSeries = {
    setData: vi.fn(),
    applyOptions: vi.fn(),
  };

  const mockChartInstance = {
    addCandlestickSeries: vi.fn().mockReturnValue(mockSeries),
    addHistogramSeries: vi.fn().mockReturnValue(mockSeries),
    applyOptions: vi.fn(),
    timeScale: vi.fn(() => ({
      fitContent: vi.fn(),
    })),
    remove: vi.fn(),
  };

  const mockChart = {
    createChart: vi.fn().mockReturnValue(mockChartInstance),
    ColorType: { Solid: 'solid' },
    CrosshairMode: { Normal: 0 },
  };

  return {
    default: mockChart,
    ...mockChart,
  };
});

// Mock tradingViewLoader
vi.mock('../../utils/tradingViewLoader', () => ({
  loadTradingViewLibrary: vi.fn().mockResolvedValue(undefined),
  getTradingViewLibrary: vi.fn(),
  isTradingViewLoaded: vi.fn().mockReturnValue(true),
  cleanupTradingView: vi.fn(),
}));

// Mock ResizeObserver
class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

global.ResizeObserver = MockResizeObserver as any;

// Import components after mocking
import { TradingViewChartInstance } from '../TradingViewChartContainer';
import { getTradingViewLibrary } from '../../utils/tradingViewLoader';

describe('TradingView Theme Configuration', () => {
  const defaultConfig: ChartConfig = {
    symbol: 'WETH/USDC',
    timeframe: '1h',
    theme: 'dark',
    features: {
      indicators: true,
      drawingTools: true,
      orderBook: false,
      tradeHistory: false,
      alerts: false,
      publishing: false,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup default mock returns
    const mockChart = {
      createChart: vi.fn().mockReturnValue({
        addCandlestickSeries: vi.fn().mockReturnValue({ setData: vi.fn(), applyOptions: vi.fn() }),
        addHistogramSeries: vi.fn().mockReturnValue({ setData: vi.fn(), applyOptions: vi.fn() }),
        applyOptions: vi.fn(),
        timeScale: vi.fn(() => ({ fitContent: vi.fn() })),
        remove: vi.fn(),
      }),
      ColorType: { Solid: 'solid' },
      CrosshairMode: { Normal: 0 },
    };
    
    vi.mocked(getTradingViewLibrary).mockReturnValue(mockChart);
    (window as any).LightweightCharts = mockChart;
  });

  describe('DEX Theme Application', () => {
    it('should apply professional dark theme matching DEX interface', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();
      const mockChartInstance = mockChart?.createChart.mock.results[0]?.value;

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 验证图表创建时使用了专业DEX配置
      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          width: 800,
          height: 600,
          layout: expect.objectContaining({
            background: expect.objectContaining({
              color: '#1f2937', // gray-800 - DEX背景色
            }),
            textColor: '#d1d5db', // gray-300 - DEX文本色
            fontFamily: expect.stringContaining('Inter'),
          }),
          grid: expect.objectContaining({
            vertLines: expect.objectContaining({
              color: '#374151', // gray-700 - DEX边框色
            }),
            horzLines: expect.objectContaining({
              color: '#374151',
            }),
          }),
          watermark: expect.objectContaining({
            visible: false, // 隐藏水印
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should apply professional light theme', async () => {
      const lightConfig = { ...defaultConfig, theme: 'light' as const };
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();

      await chartInstance.initialize(mockContainer, lightConfig);

      // 验证浅色主题配置
      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          layout: expect.objectContaining({
            background: expect.objectContaining({
              color: '#ffffff', // 白色背景
            }),
            textColor: '#374151', // 深色文本
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should configure candlestick series with DEX colors', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();
      const mockChartInstance = mockChart?.createChart.mock.results[0]?.value;

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 验证K线系列配置
      expect(mockChartInstance?.addCandlestickSeries).toHaveBeenCalledWith(
        expect.objectContaining({
          upColor: '#4ade80', // green-400 - DEX涨幅色
          downColor: '#f87171', // red-400 - DEX跌幅色
          borderUpColor: '#4ade80',
          borderDownColor: '#f87171',
          wickUpColor: '#4ade80',
          wickDownColor: '#f87171',
          borderVisible: true,
          wickVisible: true,
          priceFormat: expect.objectContaining({
            type: 'price',
            precision: 6,
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should configure volume series with professional styling', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();
      const mockChartInstance = mockChart?.createChart.mock.results[0]?.value;

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 验证成交量系列配置
      expect(mockChartInstance?.addHistogramSeries).toHaveBeenCalledWith(
        expect.objectContaining({
          color: '#4ade80', // DEX成交量颜色
          priceFormat: expect.objectContaining({
            type: 'volume',
          }),
          scaleMargins: expect.objectContaining({
            top: 0.7, // 成交量占下方30%
            bottom: 0,
          }),
          base: 0,
          overlay: true,
        })
      );

      chartInstance.destroy();
    });

    it('should hide TradingView branding elements', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 验证品牌元素被隐藏
      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          watermark: expect.objectContaining({
            visible: false, // 水印隐藏
          }),
          handleScroll: expect.objectContaining({
            mouseWheel: true,
            pressedMouseMove: true,
            horzTouchDrag: true,
            vertTouchDrag: true,
          }),
          handleScale: expect.objectContaining({
            axisPressedMouseMove: true,
            mouseWheel: true,
            pinch: true,
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should apply theme changes dynamically', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();
      const mockChartInstance = mockChart?.createChart.mock.results[0]?.value;

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 应用自定义主题
      const customTheme = {
        backgroundColor: '#000000',
        gridColor: '#333333',
        textColor: '#ffffff',
        candleUpColor: '#00ff00',
        candleDownColor: '#ff0000',
        volumeUpColor: '#00ff00',
        volumeDownColor: '#ff0000',
      };

      chartInstance.applyTheme(customTheme);

      // 验证主题应用
      expect(mockChartInstance?.applyOptions).toHaveBeenCalledWith(
        expect.objectContaining({
          layout: expect.objectContaining({
            background: expect.objectContaining({
              color: '#000000',
            }),
            textColor: '#ffffff',
          }),
          grid: expect.objectContaining({
            vertLines: expect.objectContaining({
              color: '#333333',
            }),
            horzLines: expect.objectContaining({
              color: '#333333',
            }),
          }),
        })
      );

      chartInstance.destroy();
    });
  });

  describe('Professional Styling Features', () => {
    it('should use Inter font family for professional appearance', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();

      await chartInstance.initialize(mockContainer, defaultConfig);

      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          layout: expect.objectContaining({
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            fontSize: 12,
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should configure crosshair with professional styling', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();

      await chartInstance.initialize(mockContainer, defaultConfig);

      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          crosshair: expect.objectContaining({
            mode: 0, // Normal mode
            vertLine: expect.objectContaining({
              style: 3, // 虚线
              visible: true,
              labelVisible: true,
            }),
            horzLine: expect.objectContaining({
              style: 3, // 虚线
              visible: true,
              labelVisible: true,
            }),
          }),
        })
      );

      chartInstance.destroy();
    });

    it('should configure price and time scales with DEX styling', async () => {
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');
      Object.defineProperty(mockContainer, 'clientWidth', {
        value: 800,
        writable: true,
        configurable: true,
      });
      Object.defineProperty(mockContainer, 'clientHeight', {
        value: 600,
        writable: true,
        configurable: true,
      });

      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();

      await chartInstance.initialize(mockContainer, defaultConfig);

      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          rightPriceScale: expect.objectContaining({
            borderColor: '#374151',
            textColor: '#d1d5db',
            visible: true,
            borderVisible: true,
            scaleMargins: expect.objectContaining({
              top: 0.1,
              bottom: 0.1,
            }),
          }),
          timeScale: expect.objectContaining({
            borderColor: '#374151',
            textColor: '#d1d5db',
            timeVisible: true,
            secondsVisible: false,
            borderVisible: true,
          }),
        })
      );

      chartInstance.destroy();
    });
  });
});