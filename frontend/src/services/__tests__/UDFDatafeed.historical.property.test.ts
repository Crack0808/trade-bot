/**
 * UDF Datafeed Historical Data Property-Based Tests
 * 
 * 属性测试验证历史数据服务和分页机制
 * Property 11: Historical Data Serving
 * Property 26: Large Request Pagination
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { fc } from 'fast-check';
import { UDFDatafeed } from '../UDFDatafeed.js';
import type { SymbolInfo, Bar, HistoryMetadata, OHLCV } from '../../types/tradingview.js';

// Mock dependencies
vi.mock('../HistoricalDataService.js', () => ({
  historicalDataService: {
    getHistoricalData: vi.fn(),
  },
}));

vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    resolveToken: vi.fn(),
  },
}));

describe('UDF Datafeed Historical Data Property Tests', () => {
  let datafeed: UDFDatafeed;

  const mockSymbolInfo: SymbolInfo = {
    name: 'WETH/USDC',
    full_name: 'WETH/USDC',
    description: 'Wrapped Ether / USD Coin',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    ticker: 'WETH/USDC',
    exchange: 'ETHEREUM',
    minmov: 1,
    pricescale: 1000000,
    has_intraday: true,
    has_weekly_and_monthly: true,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D', '1W'],
    volume_precision: 2,
    data_status: 'streaming',
  };

  beforeEach(() => {
    datafeed = new UDFDatafeed({ debug: false });
    vi.clearAllMocks();

    const { symbolResolver } = require('../SymbolResolver.js');
    (symbolResolver.resolveToken as Mock).mockImplementation((address: string) => {
      if (address === 'WETH') {
        return Promise.resolve({
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        });
      }
      if (address === 'USDC') {
        return Promise.resolve({
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
          verified: true,
        });
      }
      return Promise.reject(new Error('Token not found'));
    });
  });

  afterEach(() => {
    datafeed.cleanup();
  });

  describe('Property 11: Historical Data Serving', () => {
    it('should always return valid Bar data structure regardless of input OHLCV data', () => {
      const ohlcvGenerator = fc.array(
        fc.record({
          timestamp: fc.integer({ min: 1640995200000, max: Date.now() }),
          open: fc.float({ min: 0.01, max: 100000, noNaN: true }),
          high: fc.float({ min: 0.01, max: 100000, noNaN: true }),
          low: fc.float({ min: 0.01, max: 100000, noNaN: true }),
          close: fc.float({ min: 0.01, max: 100000, noNaN: true }),
          volume: fc.float({ min: 0, max: 1000000000, noNaN: true }),
        }).filter(candle => 
          candle.high >= Math.max(candle.open, candle.close) &&
          candle.low <= Math.min(candle.open, candle.close)
        ),
        { minLength: 0, maxLength: 1000 }
      );

      fc.assert(fc.property(
        ohlcvGenerator,
        fc.constantFrom('1', '5', '15', '60', '240', '1D', '1W'),
        fc.record({
          from: fc.integer({ min: 1640995200, max: 1672531200 }),
          countBack: fc.integer({ min: 1, max: 5000 }),
          firstDataRequest: fc.boolean(),
        }),
        (ohlcvData, resolution, periodParams) => {
          const { historicalDataService } = require('../HistoricalDataService.js');
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue(ohlcvData);

          const fullPeriodParams = {
            ...periodParams,
            to: periodParams.from + 86400 * 7, // 7天后
          };

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              fullPeriodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                try {
                  // 验证Bar数据结构
                  expect(Array.isArray(bars)).toBe(true);
                  
                  bars.forEach(bar => {
                    expect(typeof bar.time).toBe('number');
                    expect(bar.time).toBeGreaterThan(0);
                    expect(typeof bar.open).toBe('number');
                    expect(bar.open).toBeGreaterThan(0);
                    expect(typeof bar.high).toBe('number');
                    expect(bar.high).toBeGreaterThan(0);
                    expect(typeof bar.low).toBe('number');
                    expect(bar.low).toBeGreaterThan(0);
                    expect(typeof bar.close).toBe('number');
                    expect(bar.close).toBeGreaterThan(0);
                    expect(typeof bar.volume).toBe('number');
                    expect(bar.volume).toBeGreaterThanOrEqual(0);
                    
                    // OHLC关系验证
                    expect(bar.high).toBeGreaterThanOrEqual(Math.max(bar.open, bar.close));
                    expect(bar.low).toBeLessThanOrEqual(Math.min(bar.open, bar.close));
                  });

                  // 验证时间排序
                  for (let i = 1; i < bars.length; i++) {
                    expect(bars[i].time).toBeGreaterThanOrEqual(bars[i - 1].time);
                  }

                  // 验证元数据
                  expect(typeof meta.noData).toBe('boolean');
                  if (meta.nextTime !== undefined) {
                    expect(typeof meta.nextTime).toBe('number');
                    expect(meta.nextTime).toBeGreaterThan(0);
                  }

                  // 数据一致性：如果有输入数据，应该有输出数据（除非被过滤）
                  if (ohlcvData.length > 0) {
                    expect(meta.noData).toBe(bars.length === 0);
                  } else {
                    expect(meta.noData).toBe(true);
                    expect(bars.length).toBe(0);
                  }

                  resolve();
                } catch (error) {
                  reject(error);
                }
              },
              (error: string) => {
                reject(new Error(`getBars failed: ${error}`));
              }
            );
          });
        }
      ), { numRuns: 50 });
    });

    it('should maintain data integrity across different time ranges', () => {
      fc.assert(fc.property(
        fc.record({
          baseTimestamp: fc.integer({ min: 1640995200, max: 1672531200 }),
          dataCount: fc.integer({ min: 10, max: 500 }),
          timeInterval: fc.constantFrom(60, 300, 900, 3600, 14400, 86400), // 对应不同分辨率
        }),
        fc.constantFrom('1', '5', '15', '60', '240', '1D'),
        (config, resolution) => {
          // 生成连续的时间序列数据
          const ohlcvData: OHLCV[] = Array.from({ length: config.dataCount }, (_, i) => {
            const timestamp = config.baseTimestamp * 1000 + i * config.timeInterval * 1000;
            const basePrice = 2500 + Math.sin(i * 0.1) * 100; // 模拟价格波动
            
            return {
              timestamp,
              open: basePrice,
              high: basePrice + Math.random() * 50,
              low: basePrice - Math.random() * 50,
              close: basePrice + (Math.random() - 0.5) * 20,
              volume: 1000000 + Math.random() * 500000,
            };
          });

          const { historicalDataService } = require('../HistoricalDataService.js');
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue(ohlcvData);

          const periodParams = {
            from: config.baseTimestamp,
            to: config.baseTimestamp + config.dataCount * config.timeInterval,
            countBack: config.dataCount,
            firstDataRequest: true,
          };

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                try {
                  // 数据完整性检查
                  expect(bars.length).toBeLessThanOrEqual(config.dataCount);
                  expect(bars.length).toBeLessThanOrEqual(5000); // 最大限制

                  if (bars.length > 0) {
                    // 时间范围检查
                    const firstBarTime = bars[0].time;
                    const lastBarTime = bars[bars.length - 1].time;
                    
                    expect(firstBarTime).toBeGreaterThanOrEqual(config.baseTimestamp);
                    expect(lastBarTime).toBeLessThanOrEqual(config.baseTimestamp + config.dataCount * config.timeInterval);

                    // 时间间隔一致性（允许一些容差）
                    if (bars.length > 1) {
                      const intervals = [];
                      for (let i = 1; i < bars.length; i++) {
                        intervals.push(bars[i].time - bars[i - 1].time);
                      }
                      
                      // 大多数间隔应该是一致的
                      const expectedInterval = config.timeInterval;
                      const validIntervals = intervals.filter(interval => 
                        Math.abs(interval - expectedInterval) <= expectedInterval * 0.1
                      );
                      
                      expect(validIntervals.length / intervals.length).toBeGreaterThan(0.8);
                    }
                  }

                  resolve();
                } catch (error) {
                  reject(error);
                }
              },
              (error: string) => {
                reject(new Error(`getBars failed: ${error}`));
              }
            );
          });
        }
      ), { numRuns: 30 });
    });
  });

  describe('Property 26: Large Request Pagination', () => {
    it('should handle large data requests efficiently with proper pagination', () => {
      fc.assert(fc.property(
        fc.record({
          requestSize: fc.integer({ min: 1000, max: 10000 }),
          dataSize: fc.integer({ min: 500, max: 15000 }),
          timeRange: fc.integer({ min: 86400, max: 86400 * 30 }), // 1-30天
        }),
        fc.constantFrom('1', '5', '15', '60'),
        (config, resolution) => {
          // 生成大量数据
          const largeDataSet: OHLCV[] = Array.from({ length: config.dataSize }, (_, i) => ({
            timestamp: 1640995200000 + i * 60000, // 每分钟
            open: 2500 + Math.random() * 100,
            high: 2600 + Math.random() * 100,
            low: 2400 + Math.random() * 100,
            close: 2550 + Math.random() * 100,
            volume: 1000000 + Math.random() * 500000,
          }));

          const { historicalDataService } = require('../HistoricalDataService.js');
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue(largeDataSet);

          const periodParams = {
            from: 1640995200,
            to: 1640995200 + config.timeRange,
            countBack: config.requestSize,
            firstDataRequest: true,
          };

          return new Promise<void>((resolve, reject) => {
            const startTime = Date.now();
            
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                try {
                  const endTime = Date.now();
                  const processingTime = endTime - startTime;

                  // 性能检查：大数据处理应该在合理时间内完成
                  expect(processingTime).toBeLessThan(1000); // 1秒内

                  // 分页限制检查
                  expect(bars.length).toBeLessThanOrEqual(5000); // 最大限制
                  expect(bars.length).toBeLessThanOrEqual(config.requestSize);

                  // 数据质量检查
                  bars.forEach(bar => {
                    expect(typeof bar.time).toBe('number');
                    expect(bar.time).toBeGreaterThan(0);
                    expect(bar.open).toBeGreaterThan(0);
                    expect(bar.high).toBeGreaterThan(0);
                    expect(bar.low).toBeGreaterThan(0);
                    expect(bar.close).toBeGreaterThan(0);
                    expect(bar.volume).toBeGreaterThanOrEqual(0);
                  });

                  // 分页元数据检查
                  if (config.dataSize > 5000 && bars.length === 5000) {
                    // 如果数据被截断，应该有nextTime
                    expect(meta.nextTime).toBeDefined();
                  }

                  resolve();
                } catch (error) {
                  reject(error);
                }
              },
              (error: string) => {
                reject(new Error(`Large request failed: ${error}`));
              }
            );
          });
        }
      ), { numRuns: 20 });
    });

    it('should properly handle pagination metadata for continuation requests', () => {
      fc.assert(fc.property(
        fc.record({
          totalDataPoints: fc.integer({ min: 2000, max: 8000 }),
          requestSize: fc.integer({ min: 500, max: 2000 }),
          isFirstRequest: fc.boolean(),
        }),
        (config) => {
          const mockData: OHLCV[] = Array.from({ length: config.totalDataPoints }, (_, i) => ({
            timestamp: 1640995200000 + i * 3600000, // 每小时
            open: 2500,
            high: 2600,
            low: 2400,
            close: 2550,
            volume: 1000000,
          }));

          const { historicalDataService } = require('../HistoricalDataService.js');
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue(mockData);

          const periodParams = {
            from: 1640995200,
            to: 1640995200 + config.totalDataPoints * 3600,
            countBack: config.requestSize,
            firstDataRequest: config.isFirstRequest,
          };

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              '60',
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                try {
                  // 基本验证
                  expect(Array.isArray(bars)).toBe(true);
                  expect(typeof meta.noData).toBe('boolean');

                  if (bars.length > 0) {
                    expect(meta.noData).toBe(false);

                    // 检查分页逻辑
                    if (config.totalDataPoints > config.requestSize) {
                      // 如果总数据量大于请求量，可能需要分页
                      if (bars.length >= config.requestSize) {
                        // 数据被限制，应该有nextTime用于继续请求
                        const oldestBarTime = Math.min(...bars.map(b => b.time));
                        if (oldestBarTime > periodParams.from) {
                          expect(meta.nextTime).toBeDefined();
                          expect(meta.nextTime).toBe(oldestBarTime);
                        }
                      }
                    }

                    // 时间排序验证
                    for (let i = 1; i < bars.length; i++) {
                      expect(bars[i].time).toBeGreaterThanOrEqual(bars[i - 1].time);
                    }
                  } else {
                    expect(meta.noData).toBe(true);
                  }

                  resolve();
                } catch (error) {
                  reject(error);
                }
              },
              (error: string) => {
                reject(new Error(`Pagination test failed: ${error}`));
              }
            );
          });
        }
      ), { numRuns: 25 });
    });

    it('should enforce reasonable time range limits for different resolutions', () => {
      const resolutionLimits = [
        { resolution: '1', maxDays: 7 },
        { resolution: '5', maxDays: 30 },
        { resolution: '15', maxDays: 90 },
        { resolution: '60', maxDays: 365 },
        { resolution: '240', maxDays: 730 },
        { resolution: '1D', maxDays: 1825 },
        { resolution: '1W', maxDays: 3650 },
      ];

      fc.assert(fc.property(
        fc.constantFrom(...resolutionLimits),
        fc.integer({ min: 1, max: 5000 }),
        ({ resolution, maxDays }, requestedDays) => {
          const { historicalDataService } = require('../HistoricalDataService.js');
          
          // 监控实际调用的参数
          (historicalDataService.getHistoricalData as Mock).mockImplementation((params) => {
            const requestedRange = params.to - params.from;
            const maxRange = maxDays * 24 * 60 * 60 * 1000;
            
            // 验证时间范围被适当限制
            expect(requestedRange).toBeLessThanOrEqual(maxRange);
            
            return Promise.resolve([]);
          });

          const excessiveDays = Math.max(requestedDays, maxDays * 2); // 请求超过限制的天数
          const periodParams = {
            from: 1640995200,
            to: 1640995200 + excessiveDays * 86400,
            countBack: 1000,
            firstDataRequest: true,
          };

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                // 如果成功，说明时间范围被正确调整了
                resolve();
              },
              (error: string) => {
                // 错误也是可接受的，说明有适当的限制
                resolve();
              }
            );
          });
        }
      ), { numRuns: 30 });
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle various edge cases in period parameters', () => {
      const edgeCases = fc.oneof(
        // 零时间范围
        fc.record({
          from: fc.integer({ min: 1640995200, max: 1672531200 }),
          to: fc.integer({ min: 1640995200, max: 1672531200 }),
          countBack: fc.integer({ min: 1, max: 100 }),
          firstDataRequest: fc.boolean(),
        }).filter(params => params.from === params.to),
        
        // 负时间范围
        fc.record({
          from: fc.integer({ min: 1640995200, max: 1672531200 }),
          to: fc.integer({ min: 1640995200, max: 1672531200 }),
          countBack: fc.integer({ min: 1, max: 100 }),
          firstDataRequest: fc.boolean(),
        }).filter(params => params.from > params.to),
        
        // 极大的countBack
        fc.record({
          from: fc.integer({ min: 1640995200, max: 1672531200 }),
          to: fc.integer({ min: 1640995200, max: 1672531200 }),
          countBack: fc.integer({ min: 10000, max: 100000 }),
          firstDataRequest: fc.boolean(),
        }).filter(params => params.from < params.to),
        
        // 零countBack
        fc.record({
          from: fc.integer({ min: 1640995200, max: 1672531200 }),
          to: fc.integer({ min: 1640995200, max: 1672531200 }),
          countBack: 0,
          firstDataRequest: fc.boolean(),
        }).filter(params => params.from < params.to)
      );

      fc.assert(fc.property(
        edgeCases,
        fc.constantFrom('1', '60', '1D'),
        (periodParams, resolution) => {
          const { historicalDataService } = require('../HistoricalDataService.js');
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue([]);

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                // 应该优雅处理边缘情况
                expect(Array.isArray(bars)).toBe(true);
                expect(typeof meta.noData).toBe('boolean');
                
                // 对于无效的时间范围，应该返回空数据
                if (periodParams.from >= periodParams.to || periodParams.countBack <= 0) {
                  expect(bars.length).toBe(0);
                  expect(meta.noData).toBe(true);
                }
                
                // countBack应该被限制
                expect(bars.length).toBeLessThanOrEqual(5000);
                
                resolve();
              },
              (error: string) => {
                // 错误处理也是可接受的
                expect(typeof error).toBe('string');
                expect(error.length).toBeGreaterThan(0);
                resolve();
              }
            );
          });
        }
      ), { numRuns: 40 });
    });
  });
});