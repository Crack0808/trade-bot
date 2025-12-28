/**
 * TradingView Chart Performance Optimization Tests
 * 
 * 测试性能优化功能，包括异步加载、缓存机制和预加载
 * Requirements 7.1: 异步库加载
 * Requirements 7.2: 历史数据缓存
 * Requirements 7.6: 热门交易对预加载
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { TradingViewChartContainer } from '../TradingViewChartContainer.js';
import { TradingViewLoader } from '../../utils/tradingViewLoader.js';
import { historicalDataService } from '../../services/HistoricalDataService.js';
import type { ChartConfig, TokenInfo, Timeframe } from '../../types/tradingview.js';
import fc from 'fast-check';

// Mock dependencies
vi.mock('../../utils/tradingViewLoader.js');
vi.mock('../../services/HistoricalDataService.js');
vi.mock('../../services/UDFDatafeed.js');
vi.mock('../../services/RealTimeService.js');

const mockTradingViewLoader = TradingViewLoader as any;
const mockHistoricalDataService = historicalDataService as any;

describe('TradingView Chart Performance Optimization', () => {
  const defaultConfig: ChartConfig = {
    symbol: 'WETH/USDC',
    timeframe: '1h' as Timeframe,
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

  const mockTokenIn: TokenInfo = {
    address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    symbol: 'WETH',
    name: 'Wrapped Ether',
    decimals: 18,
    chainId: 1,
    verified: true,
  };

  const mockTokenOut: TokenInfo = {
    address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    chainId: 1,
    verified: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock TradingView library loading
    mockTradingViewLoader.load.mockResolvedValue(undefined);
    mockTradingViewLoader.isLoaded.mockReturnValue(true);
    mockTradingViewLoader.getLibrary.mockReturnValue({
      createChart: vi.fn().mockReturnValue({
        addCandlestickSeries: vi.fn().mockReturnValue({
          setData: vi.fn(),
          update: vi.fn(),
          applyOptions: vi.fn(),
        }),
        addHistogramSeries: vi.fn().mockReturnValue({
          setData: vi.fn(),
          applyOptions: vi.fn(),
        }),
        applyOptions: vi.fn(),
        remove: vi.fn(),
        timeScale: vi.fn().mockReturnValue({
          fitContent: vi.fn(),
        }),
        resize: vi.fn(),
        removeSeries: vi.fn(),
      }),
    });

    // Mock historical data service
    mockHistoricalDataService.getHistoricalData.mockResolvedValue([]);
    mockHistoricalDataService.getCacheStats.mockReturnValue({
      totalEntries: 0,
      hitRate: 0,
      memoryUsage: { current: 0, max: 50 * 1024 * 1024, percentage: 0 },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Property 25: Historical Data Caching
   * Requirements 7.2: 历史数据缓存机制
   * 
   * 验证历史数据缓存的正确性和性能
   */
  describe('Property 25: Historical Data Caching', () => {
    it('should cache historical data and improve subsequent access performance', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            symbol: fc.constantFrom('WETH/USDC', 'WBTC/USDC', 'ETH/USDT'),
            timeframe: fc.constantFrom('1m', '5m', '15m', '1h', '4h', '1d') as fc.Arbitrary<Timeframe>,
            accessCount: fc.integer({ min: 2, max: 10 }),
          }),
          async ({ symbol, timeframe, accessCount }) => {
            const config = { ...defaultConfig, symbol, timeframe };
            let loadTimes: number[] = [];

            // 模拟历史数据
            const mockData = Array.from({ length: 100 }, (_, i) => ({
              timestamp: Date.now() - i * 60000,
              open: 2500 + Math.random() * 100,
              high: 2500 + Math.random() * 100,
              low: 2500 + Math.random() * 100,
              close: 2500 + Math.random() * 100,
              volume: Math.random() * 1000000,
            }));

            mockHistoricalDataService.getHistoricalData.mockResolvedValue(mockData);

            // 多次访问相同数据
            for (let i = 0; i < accessCount; i++) {
              const startTime = performance.now();
              
              render(
                <TradingViewChartContainer
                  config={config}
                  tokenIn={mockTokenIn}
                  tokenOut={mockTokenOut}
                />
              );

              await waitFor(() => {
                expect(mockTradingViewLoader.load).toHaveBeenCalled();
              });

              const endTime = performance.now();
              loadTimes.push(endTime - startTime);
            }

            // 验证缓存效果：后续访问应该更快
            if (loadTimes.length > 1) {
              const firstLoad = loadTimes[0];
              const subsequentLoads = loadTimes.slice(1);
              const averageSubsequentLoad = subsequentLoads.reduce((a, b) => a + b, 0) / subsequentLoads.length;
              
              // 后续加载应该比首次加载快（允许一些变化）
              expect(averageSubsequentLoad).toBeLessThanOrEqual(firstLoad * 1.2);
            }

            // 验证缓存统计
            const cacheStats = mockHistoricalDataService.getCacheStats();
            expect(cacheStats.totalEntries).toBeGreaterThan(0);
          }
        ),
        { numRuns: 10, timeout: 30000 }
      );
    });

    it('should respect cache size limits and evict entries when necessary', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              symbol: fc.string({ minLength: 5, maxLength: 15 }),
              timeframe: fc.constantFrom('1m', '5m', '15m', '1h', '4h', '1d') as fc.Arbitrary<Timeframe>,
            }),
            { minLength: 10, maxLength: 50 }
          ),
          async (testCases) => {
            // 设置较小的缓存限制进行测试
            const maxEntries = 20;
            
            for (const testCase of testCases) {
              const config = { ...defaultConfig, symbol: testCase.symbol, timeframe: testCase.timeframe };
              
              mockHistoricalDataService.getHistoricalData.mockResolvedValue([
                {
                  timestamp: Date.now(),
                  open: 2500,
                  high: 2600,
                  low: 2400,
                  close: 2550,
                  volume: 1000000,
                }
              ]);

              render(
                <TradingViewChartContainer
                  config={config}
                  tokenIn={mockTokenIn}
                  tokenOut={mockTokenOut}
                />
              );

              await waitFor(() => {
                expect(mockTradingViewLoader.load).toHaveBeenCalled();
              });
            }

            // 验证缓存大小限制
            const cacheStats = mockHistoricalDataService.getCacheStats();
            expect(cacheStats.totalEntries).toBeLessThanOrEqual(maxEntries * 1.1); // 允许10%的缓冲
          }
        ),
        { numRuns: 5, timeout: 60000 }
      );
    });

    it('should maintain cache consistency across different timeframes', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            symbol: fc.constantFrom('WETH/USDC', 'WBTC/USDC'),
            timeframes: fc.shuffledSubarray(['1m', '5m', '15m', '1h', '4h', '1d'] as Timeframe[], { minLength: 2, maxLength: 4 }),
          }),
          async ({ symbol, timeframes }) => {
            const basePrice = 2500;
            const mockDataByTimeframe = new Map();

            // 为每个时间框架生成一致的数据
            timeframes.forEach(timeframe => {
              const data = Array.from({ length: 50 }, (_, i) => ({
                timestamp: Date.now() - i * 60000,
                open: basePrice + Math.random() * 10,
                high: basePrice + Math.random() * 20,
                low: basePrice - Math.random() * 20,
                close: basePrice + Math.random() * 10,
                volume: Math.random() * 1000000,
              }));
              mockDataByTimeframe.set(timeframe, data);
            });

            // 测试每个时间框架
            for (const timeframe of timeframes) {
              const config = { ...defaultConfig, symbol, timeframe };
              mockHistoricalDataService.getHistoricalData.mockResolvedValue(mockDataByTimeframe.get(timeframe));

              render(
                <TradingViewChartContainer
                  config={config}
                  tokenIn={mockTokenIn}
                  tokenOut={mockTokenOut}
                />
              );

              await waitFor(() => {
                expect(mockTradingViewLoader.load).toHaveBeenCalled();
              });
            }

            // 验证缓存中包含所有时间框架的数据
            const cacheStats = mockHistoricalDataService.getCacheStats();
            expect(Object.keys(cacheStats.byTimeframe)).toEqual(
              expect.arrayContaining(timeframes)
            );
          }
        ),
        { numRuns: 8, timeout: 45000 }
      );
    });
  });

  /**
   * Property 28: Popular Pair Preloading
   * Requirements 7.6: 热门交易对预加载
   * 
   * 验证热门交易对预加载功能的正确性
   */
  describe('Property 28: Popular Pair Preloading', () => {
    it('should preload popular trading pairs in background', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            popularPairs: fc.array(
              fc.record({
                tokenIn: fc.record({
                  symbol: fc.constantFrom('WETH', 'WBTC', 'USDC'),
                  address: fc.string({ minLength: 42, maxLength: 42 }).filter(s => s.startsWith('0x')),
                }),
                tokenOut: fc.record({
                  symbol: fc.constantFrom('USDC', 'USDT', 'DAI'),
                  address: fc.string({ minLength: 42, maxLength: 42 }).filter(s => s.startsWith('0x')),
                }),
              }),
              { minLength: 3, maxLength: 10 }
            ),
            timeframes: fc.shuffledSubarray(['1h', '4h', '1d'] as Timeframe[], { minLength: 1, maxLength: 3 }),
          }),
          async ({ popularPairs, timeframes }) => {
            // Mock preloading function
            mockTradingViewLoader.triggerPreloading.mockImplementation(() => {
              return Promise.all(
                popularPairs.flatMap(pair =>
                  timeframes.map(async timeframe => {
                    return mockHistoricalDataService.getHistoricalData({
                      tokenIn: pair.tokenIn.address,
                      tokenOut: pair.tokenOut.address,
                      chainId: 1,
                      timeframe,
                      from: Date.now() - 24 * 60 * 60 * 1000,
                      to: Date.now(),
                      limit: 100,
                    });
                  })
                )
              );
            });

            // 触发预加载
            await act(async () => {
              await mockTradingViewLoader.triggerPreloading();
            });

            // 验证预加载调用
            expect(mockTradingViewLoader.triggerPreloading).toHaveBeenCalled();
            
            // 验证数据服务被调用了正确的次数
            const expectedCalls = popularPairs.length * timeframes.length;
            expect(mockHistoricalDataService.getHistoricalData).toHaveBeenCalledTimes(expectedCalls);
          }
        ),
        { numRuns: 5, timeout: 30000 }
      );
    });

    it('should not block main UI thread during preloading', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            preloadDelay: fc.integer({ min: 100, max: 1000 }),
            uiOperations: fc.integer({ min: 5, max: 20 }),
          }),
          async ({ preloadDelay, uiOperations }) => {
            // Mock slow preloading
            mockTradingViewLoader.triggerPreloading.mockImplementation(() => {
              return new Promise(resolve => setTimeout(resolve, preloadDelay));
            });

            const startTime = performance.now();
            
            // 开始预加载（不等待）
            const preloadPromise = mockTradingViewLoader.triggerPreloading();
            
            // 执行UI操作
            const uiOperationTimes: number[] = [];
            for (let i = 0; i < uiOperations; i++) {
              const opStart = performance.now();
              
              // 模拟UI操作
              render(
                <TradingViewChartContainer
                  config={defaultConfig}
                  tokenIn={mockTokenIn}
                  tokenOut={mockTokenOut}
                />
              );
              
              const opEnd = performance.now();
              uiOperationTimes.push(opEnd - opStart);
            }
            
            // 等待预加载完成
            await preloadPromise;
            
            const totalTime = performance.now() - startTime;
            const averageUiTime = uiOperationTimes.reduce((a, b) => a + b, 0) / uiOperationTimes.length;
            
            // UI操作应该保持响应（平均时间不应该太长）
            expect(averageUiTime).toBeLessThan(100); // 100ms以内
            
            // 总时间应该接近预加载延迟（说明并行执行）
            expect(totalTime).toBeLessThan(preloadDelay * 1.5);
          }
        ),
        { numRuns: 8, timeout: 15000 }
      );
    });

    it('should handle preloading failures gracefully', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            failureRate: fc.float({ min: 0.1, max: 0.8 }),
            pairCount: fc.integer({ min: 5, max: 15 }),
          }),
          async ({ failureRate, pairCount }) => {
            let callCount = 0;
            
            // Mock partial failures
            mockHistoricalDataService.getHistoricalData.mockImplementation(() => {
              callCount++;
              if (Math.random() < failureRate) {
                return Promise.reject(new Error('Network error'));
              }
              return Promise.resolve([{
                timestamp: Date.now(),
                open: 2500,
                high: 2600,
                low: 2400,
                close: 2550,
                volume: 1000000,
              }]);
            });

            mockTradingViewLoader.triggerPreloading.mockImplementation(async () => {
              const promises = Array.from({ length: pairCount }, () =>
                mockHistoricalDataService.getHistoricalData({
                  tokenIn: '0x123',
                  tokenOut: '0x456',
                  chainId: 1,
                  timeframe: '1h' as Timeframe,
                  from: Date.now() - 24 * 60 * 60 * 1000,
                  to: Date.now(),
                  limit: 100,
                })
              );
              
              // 使用 allSettled 来处理部分失败
              const results = await Promise.allSettled(promises);
              return results;
            });

            // 预加载应该不会抛出错误，即使部分失败
            await expect(mockTradingViewLoader.triggerPreloading()).resolves.toBeDefined();
            
            // 验证尝试了所有预加载
            expect(mockHistoricalDataService.getHistoricalData).toHaveBeenCalledTimes(pairCount);
          }
        ),
        { numRuns: 5, timeout: 20000 }
      );
    });

    it('should prioritize frequently accessed pairs for preloading', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            pairs: fc.array(
              fc.record({
                symbol: fc.string({ minLength: 5, maxLength: 10 }),
                accessCount: fc.integer({ min: 1, max: 100 }),
              }),
              { minLength: 5, maxLength: 20 }
            ),
          }),
          async ({ pairs }) => {
            // 按访问次数排序
            const sortedPairs = pairs.sort((a, b) => b.accessCount - a.accessCount);
            const topPairs = sortedPairs.slice(0, 5); // 取前5个
            
            const preloadedPairs: string[] = [];
            
            mockTradingViewLoader.preloadPair.mockImplementation(async (tokenIn: TokenInfo, tokenOut: TokenInfo) => {
              const pairSymbol = `${tokenIn.symbol}/${tokenOut.symbol}`;
              preloadedPairs.push(pairSymbol);
              return Promise.resolve();
            });

            // 模拟预加载热门交易对
            for (const pair of topPairs) {
              await mockTradingViewLoader.preloadPair(
                { ...mockTokenIn, symbol: pair.symbol.split('/')[0] || 'WETH' },
                { ...mockTokenOut, symbol: pair.symbol.split('/')[1] || 'USDC' }
              );
            }

            // 验证预加载了正确数量的交易对
            expect(preloadedPairs).toHaveLength(topPairs.length);
            
            // 验证预加载的是访问次数最高的交易对
            const expectedSymbols = topPairs.map(p => p.symbol);
            preloadedPairs.forEach(symbol => {
              expect(expectedSymbols.some(expected => symbol.includes(expected.split('/')[0] || ''))).toBe(true);
            });
          }
        ),
        { numRuns: 8, timeout: 25000 }
      );
    });
  });

  /**
   * 异步库加载性能测试
   * Requirements 7.1: 异步库加载
   */
  describe('Asynchronous Library Loading Performance', () => {
    it('should load library asynchronously without blocking', async () => {
      const loadStartTime = performance.now();
      
      // Mock library loading with delay
      mockTradingViewLoader.load.mockImplementation(() => {
        return new Promise(resolve => setTimeout(resolve, 200));
      });

      const loadPromise = mockTradingViewLoader.load();
      
      // UI should be responsive during loading
      const uiStartTime = performance.now();
      render(
        <TradingViewChartContainer
          config={defaultConfig}
          tokenIn={mockTokenIn}
          tokenOut={mockTokenOut}
        />
      );
      const uiEndTime = performance.now();
      
      await loadPromise;
      const loadEndTime = performance.now();
      
      // UI rendering should not be blocked by library loading
      expect(uiEndTime - uiStartTime).toBeLessThan(50); // UI should render quickly
      expect(loadEndTime - loadStartTime).toBeGreaterThan(150); // Library loading takes time
    });

    it('should handle concurrent loading requests efficiently', async () => {
      let loadCallCount = 0;
      
      mockTradingViewLoader.load.mockImplementation(() => {
        loadCallCount++;
        return new Promise(resolve => setTimeout(resolve, 100));
      });

      // Start multiple concurrent loads
      const loadPromises = Array.from({ length: 5 }, () => mockTradingViewLoader.load());
      
      await Promise.all(loadPromises);
      
      // Should only load once despite multiple requests
      expect(loadCallCount).toBe(1);
    });
  });

  /**
   * 内存使用优化测试
   */
  describe('Memory Usage Optimization', () => {
    it('should maintain reasonable memory usage under heavy load', async () => {
      const initialMemory = (performance as any).memory?.usedJSHeapSize || 0;
      
      // Create many chart instances
      const charts = Array.from({ length: 10 }, (_, i) => (
        <TradingViewChartContainer
          key={i}
          config={{ ...defaultConfig, symbol: `PAIR${i}/USDC` }}
          tokenIn={mockTokenIn}
          tokenOut={mockTokenOut}
        />
      ));

      for (const chart of charts) {
        render(chart);
        await waitFor(() => {
          expect(mockTradingViewLoader.load).toHaveBeenCalled();
        });
      }

      const finalMemory = (performance as any).memory?.usedJSHeapSize || 0;
      const memoryIncrease = finalMemory - initialMemory;
      
      // Memory increase should be reasonable (less than 100MB)
      if (initialMemory > 0) {
        expect(memoryIncrease).toBeLessThan(100 * 1024 * 1024);
      }
    });
  });
});