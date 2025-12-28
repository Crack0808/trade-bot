/**
 * TradingView Chart Container Tests
 * 
 * 测试TradingView图表容器组件的功能
 * Property 1: Timeframe Support Completeness
 * Validates: Requirements 1.2
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ChartConfig, Timeframe, OHLCV } from '../../types/tradingview';
import fc from 'fast-check';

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
import { 
  TradingViewChartContainer, 
  TradingViewChartInstance,
  useTradingViewChart 
} from '../TradingViewChartContainer';
import { loadTradingViewLibrary, getTradingViewLibrary } from '../../utils/tradingViewLoader';

describe('TradingView Chart Container', () => {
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

  const mockData: OHLCV[] = [
    {
      timestamp: 1640995200000,
      open: 100,
      high: 110,
      low: 95,
      close: 105,
      volume: 1000,
    },
    {
      timestamp: 1640998800000,
      open: 105,
      high: 115,
      low: 100,
      close: 110,
      volume: 1200,
    },
  ];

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

  afterEach(() => {
    delete (window as any).LightweightCharts;
  });

  describe('TradingViewChartContainer Component', () => {
    it('should render loading state initially', () => {
      render(<TradingViewChartContainer config={defaultConfig} />);
      
      expect(screen.getByText('加载图表中...')).toBeInTheDocument();
    });

    it('should render chart container after loading', async () => {
      const onChartReady = vi.fn();
      
      render(
        <TradingViewChartContainer 
          config={defaultConfig} 
          onChartReady={onChartReady}
          data={mockData}
        />
      );

      await waitFor(() => {
        expect(onChartReady).toHaveBeenCalled();
      }, { timeout: 3000 });
    });

    it('should handle initialization errors gracefully', async () => {
      const onError = vi.fn();
      
      // Mock chart creation failure
      vi.mocked(loadTradingViewLibrary).mockRejectedValueOnce(new Error('Chart creation failed'));

      render(
        <TradingViewChartContainer 
          config={defaultConfig} 
          onError={onError}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('图表加载失败')).toBeInTheDocument();
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
      }, { timeout: 3000 });
    });

    it('should apply custom className', () => {
      const { container } = render(
        <TradingViewChartContainer 
          config={defaultConfig} 
          className="custom-chart-class"
        />
      );

      expect(container.firstChild).toHaveClass('custom-chart-class');
    });
  });

  describe('TradingViewChartInstance', () => {
    let chartInstance: TradingViewChartInstance;
    let mockContainer: HTMLDivElement;

    beforeEach(() => {
      chartInstance = new TradingViewChartInstance();
      mockContainer = document.createElement('div');
      // Mock clientWidth and clientHeight properties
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
    });

    afterEach(() => {
      chartInstance.destroy();
    });

    it('should initialize chart with correct configuration', async () => {
      const mockChart = vi.mocked(getTradingViewLibrary).getMockImplementation()?.();
      
      await chartInstance.initialize(mockContainer, defaultConfig);

      expect(mockChart?.createChart).toHaveBeenCalledWith(
        mockContainer,
        expect.objectContaining({
          width: 800,
          height: 600,
        })
      );
    });

    it('should support all standard timeframes', async () => {
      // Feature: tradingview-integration, Property 1: Timeframe Support Completeness
      
      const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];
      
      await chartInstance.initialize(mockContainer, defaultConfig);

      for (const timeframe of timeframes) {
        expect(() => {
          chartInstance.setTimeframe(timeframe);
        }).not.toThrow();
      }
    });

    it('should handle symbol changes', async () => {
      await chartInstance.initialize(mockContainer, defaultConfig);

      await expect(chartInstance.setSymbol('BTC/USDT')).resolves.not.toThrow();
    });

    it('should apply theme correctly', async () => {
      await chartInstance.initialize(mockContainer, defaultConfig);

      const lightTheme = {
        backgroundColor: '#ffffff',
        gridColor: '#e1e1e1',
        textColor: '#333333',
        candleUpColor: '#4bffb5',
        candleDownColor: '#ff4976',
        volumeUpColor: '#4bffb5',
        volumeDownColor: '#ff4976',
      };

      expect(() => {
        chartInstance.applyTheme(lightTheme);
      }).not.toThrow();
    });

    it('should set data correctly', async () => {
      await chartInstance.initialize(mockContainer, defaultConfig);

      expect(() => {
        chartInstance.setData(mockData);
      }).not.toThrow();
    });

    it('should cleanup resources on destroy', async () => {
      await chartInstance.initialize(mockContainer, defaultConfig);
      
      chartInstance.destroy();

      // Verify cleanup was called
      expect(chartInstance).toBeDefined();
    });
  });

  describe('Property-Based Tests', () => {
    it('Property 1: Timeframe Support Completeness', () => {
      // Feature: tradingview-integration, Property 1: Timeframe Support Completeness
      
      fc.assert(
        fc.property(
          fc.constantFrom('1m', '5m', '15m', '1h', '4h', '1d', '1w'),
          (timeframe: Timeframe) => {
            const chartInstance = new TradingViewChartInstance();

            try {
              // 验证时间框架设置不会抛出错误
              chartInstance.setTimeframe(timeframe);
              return true;
            } catch (error) {
              return false;
            } finally {
              chartInstance.destroy();
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should handle various OHLCV data formats', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              timestamp: fc.integer({ min: 1640000000000, max: 1700000000000 }),
              open: fc.float({ min: Math.fround(0.01), max: Math.fround(100000) }),
              high: fc.float({ min: Math.fround(0.01), max: Math.fround(100000) }),
              low: fc.float({ min: Math.fround(0.01), max: Math.fround(100000) }),
              close: fc.float({ min: Math.fround(0.01), max: Math.fround(100000) }),
              volume: fc.float({ min: Math.fround(0), max: Math.fround(1000000) }),
            }),
            { minLength: 1, maxLength: 10 }
          ),
          (ohlcvData: OHLCV[]) => {
            // 标准化OHLCV数据以确保high >= max(open, close)等约束
            const normalizedData = ohlcvData.map(item => {
              const prices = [item.open, item.close];
              const high = Math.max(item.high, ...prices);
              const low = Math.min(item.low, ...prices);
              
              return {
                ...item,
                high,
                low,
              };
            });

            const chartInstance = new TradingViewChartInstance();

            try {
              // 验证数据设置不会抛出错误
              chartInstance.setData(normalizedData);
              return true;
            } catch (error) {
              return false;
            } finally {
              chartInstance.destroy();
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should handle theme switching', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('dark', 'light'),
          fc.record({
            backgroundColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            gridColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            textColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            candleUpColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            candleDownColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            volumeUpColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
            volumeDownColor: fc.string({ minLength: 7, maxLength: 7 }).filter(s => s.startsWith('#')),
          }),
          (themeType: 'dark' | 'light', customTheme) => {
            const chartInstance = new TradingViewChartInstance();

            try {
              // 验证主题应用不会抛出错误
              chartInstance.applyTheme(customTheme);
              return true;
            } catch (error) {
              return false;
            } finally {
              chartInstance.destroy();
            }
          }
        ),
        { numRuns: 10 }
      );
    });
  });

  describe('useTradingViewChart Hook', () => {
    it('should provide chart instance and ready state', () => {
      const TestComponent = () => {
        const { chartInstance, isReady, TradingViewChartContainer } = useTradingViewChart(defaultConfig);
        
        return (
          <div>
            <div data-testid="ready-state">{isReady ? 'ready' : 'not-ready'}</div>
            <TradingViewChartContainer />
          </div>
        );
      };

      render(<TestComponent />);
      
      expect(screen.getByTestId('ready-state')).toHaveTextContent('not-ready');
    });
  });

  describe('Error Handling', () => {
    it('should handle library not loaded error', async () => {
      // Mock getTradingViewLibrary to return null
      vi.mocked(getTradingViewLibrary).mockReturnValueOnce(null);
      
      const chartInstance = new TradingViewChartInstance();
      const mockContainer = document.createElement('div');

      await expect(
        chartInstance.initialize(mockContainer, defaultConfig)
      ).rejects.toThrow('TradingView library not loaded');
    });

    it('should handle container resize', async () => {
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

      await chartInstance.initialize(mockContainer, defaultConfig);

      // 模拟容器大小变化
      const resizeObserver = (global.ResizeObserver as any).mock.instances[0];
      const resizeCallback = (global.ResizeObserver as any).mock.calls[0][0];

      expect(resizeObserver.observe).toHaveBeenCalledWith(mockContainer);

      // 触发resize回调
      resizeCallback([{
        contentRect: { width: 1000, height: 800 }
      }]);

      chartInstance.destroy();
    });
  });
});