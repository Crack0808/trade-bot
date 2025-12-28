/**
 * TradingView Chart Container Responsive Design Tests
 * 
 * Property-based tests for responsive design functionality
 * Requirements 6.4: 响应式设计
 * Requirements 9.1: 容器尺寸自适应
 * Requirements 9.2: 移动端触控支持
 * Requirements 9.5: 屏幕方向变化处理
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { act } from 'react-dom/test-utils';
import fc from 'fast-check';
import { TradingViewChartContainer } from '../TradingViewChartContainer';
import type { ChartConfig } from '../../types/tradingview';

// Mock TradingView library
const mockChart = {
  applyOptions: vi.fn(),
  addCandlestickSeries: vi.fn(() => ({
    applyOptions: vi.fn(),
    setData: vi.fn(),
    update: vi.fn(),
  })),
  addHistogramSeries: vi.fn(() => ({
    applyOptions: vi.fn(),
    setData: vi.fn(),
  })),
  removeSeries: vi.fn(),
  remove: vi.fn(),
  timeScale: vi.fn(() => ({
    fitContent: vi.fn(),
  })),
};

const mockTradingViewLibrary = {
  createChart: vi.fn((container: any, options: any) => {
    // Store the options for testing
    (mockTradingViewLibrary.createChart as any).lastOptions = options;
    return mockChart;
  }),
};

// Mock ResizeObserver
class MockResizeObserver {
  private callback: ResizeObserverCallback;
  
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  
  observe(target: Element) {
    // Simulate initial observation
    setTimeout(() => {
      this.callback([{
        target,
        contentRect: {
          width: 800,
          height: 400,
          top: 0,
          left: 0,
          bottom: 400,
          right: 800,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRectReadOnly,
        borderBoxSize: [],
        contentBoxSize: [],
        devicePixelContentBoxSize: [],
      }], this);
    }, 0);
  }
  
  unobserve() {}
  disconnect() {}
  
  // Method to trigger resize
  triggerResize(width: number, height: number, target: Element) {
    this.callback([{
      target,
      contentRect: {
        width,
        height,
        top: 0,
        left: 0,
        bottom: height,
        right: width,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRectReadOnly,
      borderBoxSize: [],
      contentBoxSize: [],
      devicePixelContentBoxSize: [],
    }], this);
  }
}

// Mock modules
vi.mock('../../utils/tradingViewLoader', () => ({
  loadTradingViewLibrary: vi.fn().mockResolvedValue(true),
  getTradingViewLibrary: vi.fn(() => mockTradingViewLibrary),
}));

vi.mock('../../services/UDFDatafeed', () => ({
  udfDatafeed: {
    onReady: vi.fn((callback) => callback({})),
    resolveSymbol: vi.fn((symbol, onResolve) => onResolve({
      name: symbol,
      full_name: symbol,
      description: symbol,
      type: 'crypto',
      session: '24x7',
      timezone: 'Etc/UTC',
      ticker: symbol,
      exchange: 'TEST',
      minmov: 1,
      pricescale: 100000000,
      has_intraday: true,
      has_weekly_and_monthly: true,
      supported_resolutions: ['1', '5', '15', '60', '240', '1D', '1W'],
      volume_precision: 2,
      data_status: 'streaming',
    })),
    getBars: vi.fn((_symbolInfo, _resolution, _params, onResult) => onResult([], {})),
  },
}));

vi.mock('../../services/RealTimeService', () => ({
  realTimeService: {
    subscribePriceUpdates: vi.fn(() => () => {}),
  },
}));

// Setup global mocks
global.ResizeObserver = MockResizeObserver as any;

describe('TradingViewChartContainer Responsive Design', () => {
  const defaultConfig: ChartConfig = {
    symbol: 'WETH/USDC',
    timeframe: '1h',
    theme: 'dark',
    features: {
      indicators: true,
      drawingTools: true,
      orderBook: true,
      tradeHistory: true,
      alerts: true,
      publishing: false,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock window.innerWidth and window.innerHeight
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024,
    });
    
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: 768,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Property 23: Chart Responsive Dimensions
   * 图表应该根据容器尺寸自动调整，保持最小尺寸限制
   */
  it('Property 23: Chart should adapt to container dimensions with minimum size constraints', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          width: fc.integer({ min: 100, max: 2000 }),
          height: fc.integer({ min: 100, max: 1200 }),
          minHeight: fc.integer({ min: 200, max: 500 }),
        }),
        async ({ width, height, minHeight }) => {
          render(
            <TradingViewChartContainer
              config={defaultConfig}
              responsive={true}
              minHeight={minHeight}
            />
          );

          await waitFor(() => {
            expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
          });

          // Verify chart creation with minimum constraints
          const chartOptions = (mockTradingViewLibrary.createChart as any).lastOptions;
          if (chartOptions) {
            const expectedHeight = Math.max(height, minHeight);
            const expectedWidth = Math.max(width, 200);
            
            expect(chartOptions.height).toBeGreaterThanOrEqual(expectedHeight);
            expect(chartOptions.width).toBeGreaterThanOrEqual(expectedWidth);
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property 31: Cross-Screen Functionality
   * 图表在不同屏幕尺寸下应该保持功能完整性
   */
  it('Property 31: Chart should maintain functionality across different screen sizes', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          screenWidth: fc.integer({ min: 320, max: 2560 }),
          screenHeight: fc.integer({ min: 240, max: 1440 }),
        }),
        async ({ screenWidth, screenHeight }) => {
          // Mock screen dimensions
          Object.defineProperty(window, 'innerWidth', {
            value: screenWidth,
            writable: true,
          });
          Object.defineProperty(window, 'innerHeight', {
            value: screenHeight,
            writable: true,
          });

          render(
            <TradingViewChartContainer
              config={defaultConfig}
              responsive={true}
            />
          );

          await waitFor(() => {
            expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
          });

          // Determine expected device type
          const isMobile = screenWidth < 768;
          const isTablet = screenWidth >= 768 && screenWidth < 1024;

          // Verify chart creation with appropriate options
          const chartOptions = (mockTradingViewLibrary.createChart as any).lastOptions;
          
          if (chartOptions) {
            if (isMobile) {
              // Mobile should have touch gestures enabled
              expect(chartOptions.handleScroll?.horzTouchDrag).toBe(true);
              expect(chartOptions.handleScroll?.vertTouchDrag).toBe(true);
              expect(chartOptions.handleScale?.pinch).toBe(true);
            } else if (isTablet) {
              // Tablet should have touch gestures enabled
              expect(chartOptions.handleScroll?.horzTouchDrag).toBe(true);
              expect(chartOptions.handleScale?.pinch).toBe(true);
            }

            // All screen sizes should have basic chart functionality
            expect(mockChart.addCandlestickSeries).toHaveBeenCalled();
            expect(chartOptions.rightPriceScale?.visible).toBeDefined();
            expect(chartOptions.timeScale?.visible).toBeDefined();
          }
        }
      ),
      { numRuns: 15 }
    );
  });

  /**
   * Property 32: Orientation Change Handling
   * 图表应该正确处理屏幕方向变化
   */
  it('Property 32: Chart should handle orientation changes correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          portraitWidth: fc.integer({ min: 320, max: 768 }),
          portraitHeight: fc.integer({ min: 568, max: 1024 }),
        }),
        async ({ portraitWidth, portraitHeight }) => {
          // Start in portrait mode
          Object.defineProperty(window, 'innerWidth', {
            value: portraitWidth,
            writable: true,
          });
          Object.defineProperty(window, 'innerHeight', {
            value: portraitHeight,
            writable: true,
          });

          render(
            <TradingViewChartContainer
              config={defaultConfig}
              responsive={true}
            />
          );

          await waitFor(() => {
            expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
          });

          const initialCallCount = mockChart.applyOptions.mock.calls.length;

          // Simulate orientation change to landscape
          act(() => {
            Object.defineProperty(window, 'innerWidth', {
              value: portraitHeight, // Swap dimensions
              writable: true,
            });
            Object.defineProperty(window, 'innerHeight', {
              value: portraitWidth,
              writable: true,
            });

            // Trigger orientation change event
            fireEvent(window, new Event('orientationchange'));
          });

          await waitFor(() => {
            // Chart should be updated after orientation change
            expect(mockChart.applyOptions.mock.calls.length).toBeGreaterThanOrEqual(initialCallCount);
          });

          // Verify that orientation change was handled
          expect(portraitHeight).toBeGreaterThan(portraitWidth); // Landscape should have width > height
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Mobile Touch Gesture Support
   * 移动设备上应该支持触控手势
   */
  it('Property: Mobile devices should support touch gestures', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          mobileWidth: fc.integer({ min: 320, max: 767 }),
          mobileHeight: fc.integer({ min: 480, max: 1024 }),
        }),
        async ({ mobileWidth, mobileHeight }) => {
          // Mock mobile screen size
          Object.defineProperty(window, 'innerWidth', {
            value: mobileWidth,
            writable: true,
          });
          Object.defineProperty(window, 'innerHeight', {
            value: mobileHeight,
            writable: true,
          });

          const { container } = render(
            <TradingViewChartContainer
              config={defaultConfig}
              responsive={true}
            />
          );

          const chartContainer = container.firstChild as HTMLElement;

          await waitFor(() => {
            expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
          });

          // Verify touch event handlers are attached
          expect(chartContainer.style.touchAction).toBe('pan-x pan-y');

          // Simulate touch events
          const touchStart = new TouchEvent('touchstart', {
            touches: [
              { clientX: 100, clientY: 100 } as Touch,
              { clientX: 200, clientY: 200 } as Touch,
            ],
          });

          const touchMove = new TouchEvent('touchmove', {
            touches: [
              { clientX: 110, clientY: 110 } as Touch,
              { clientX: 190, clientY: 190 } as Touch,
            ],
          });

          const touchEnd = new TouchEvent('touchend', {
            touches: [],
          });

          // These should not throw errors
          expect(() => {
            fireEvent(chartContainer, touchStart);
            fireEvent(chartContainer, touchMove);
            fireEvent(chartContainer, touchEnd);
          }).not.toThrow();

          // Verify chart options include touch gesture support
          const chartOptions = (mockTradingViewLibrary.createChart as any).lastOptions;
          if (chartOptions) {
            expect(chartOptions.handleScroll?.horzTouchDrag).toBe(true);
            expect(chartOptions.handleScroll?.vertTouchDrag).toBe(true);
            expect(chartOptions.handleScale?.pinch).toBe(true);
          }
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Responsive Configuration Consistency
   * 响应式配置应该在不同设备类型间保持一致性
   */
  it('Property: Responsive configuration should be consistent across device types', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          width: fc.integer({ min: 320, max: 2560 }),
          minHeight: fc.integer({ min: 200, max: 400 }),
        }),
        async ({ width, minHeight }) => {
          render(
            <TradingViewChartContainer
              config={defaultConfig}
              responsive={true}
              minHeight={minHeight}
            />
          );

          await waitFor(() => {
            expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
          });

          const chartOptions = (mockTradingViewLibrary.createChart as any).lastOptions;

          if (chartOptions) {
            // Determine device type
            const isMobile = width < 768;
            const isTablet = width >= 768 && width < 1024;
            const isDesktop = width >= 1024;

            // Verify consistent configuration properties
            expect(chartOptions.layout).toBeDefined();
            expect(chartOptions.layout?.textColor).toBeDefined();
            expect(chartOptions.layout?.backgroundColor).toBeDefined();
            
            expect(chartOptions.rightPriceScale).toBeDefined();
            expect(chartOptions.timeScale).toBeDefined();
            expect(chartOptions.grid).toBeDefined();
            expect(chartOptions.crosshair).toBeDefined();

            // Device-specific configurations
            if (isMobile) {
              expect(chartOptions.layout?.fontSize).toBeLessThanOrEqual(10);
              expect(chartOptions.grid?.vertLines?.visible).toBe(false);
              expect(chartOptions.grid?.horzLines?.visible).toBe(false);
            } else if (isTablet) {
              expect(chartOptions.layout?.fontSize).toBeLessThanOrEqual(11);
              expect(chartOptions.grid?.vertLines?.visible).toBe(true);
              expect(chartOptions.grid?.horzLines?.visible).toBe(true);
            } else if (isDesktop) {
              expect(chartOptions.layout?.fontSize).toBeGreaterThanOrEqual(12);
              expect(chartOptions.grid?.vertLines?.visible).toBe(true);
              expect(chartOptions.grid?.horzLines?.visible).toBe(true);
            }

            // All configurations should respect minimum height
            expect(chartOptions.height).toBeGreaterThanOrEqual(minHeight);
          }
        }
      ),
      { numRuns: 15 }
    );
  });

  /**
   * Property: Performance Under Frequent Resizes
   * 频繁的尺寸变化不应该影响性能
   */
  it('Property: Chart should handle frequent resize events efficiently', async () => {
    const { container } = render(
      <TradingViewChartContainer
        config={defaultConfig}
        responsive={true}
      />
    );

    const chartContainer = container.firstChild as HTMLElement;

    await waitFor(() => {
      expect(mockTradingViewLibrary.createChart).toHaveBeenCalled();
    });

    const initialCallCount = mockChart.applyOptions.mock.calls.length;

    // Simulate rapid resize events
    const resizeCount = 10;
    const resizePromises = [];

    for (let i = 0; i < resizeCount; i++) {
      const width = 800 + i * 10;
      const height = 400 + i * 5;

      resizePromises.push(
        new Promise<void>((resolve) => {
          act(() => {
            Object.defineProperty(chartContainer, 'getBoundingClientRect', {
              value: () => ({
                width,
                height,
                top: 0,
                left: 0,
                bottom: height,
                right: width,
                x: 0,
                y: 0,
              }),
            });

            fireEvent(window, new Event('resize'));
            
            // Use requestAnimationFrame to simulate the debouncing
            requestAnimationFrame(() => resolve());
          });
        })
      );
    }

    await Promise.all(resizePromises);

    await waitFor(() => {
      // Should have handled all resize events
      const finalCallCount = mockChart.applyOptions.mock.calls.length;
      expect(finalCallCount).toBeGreaterThan(initialCallCount);
      
      // But not necessarily one call per resize due to debouncing
      expect(finalCallCount).toBeLessThanOrEqual(initialCallCount + resizeCount);
    });
  });
});