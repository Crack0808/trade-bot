/**
 * UDF Datafeed Historical Data Tests
 * 
 * 测试历史数据端点和分页机制
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { UDFDatafeed } from '../UDFDatafeed.js';
import type { SymbolInfo, Bar, HistoryMetadata } from '../../types/tradingview.js';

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

describe('UDF Datafeed Historical Data', () => {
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

  const mockTokens = {
    WETH: {
      address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      symbol: 'WETH',
      name: 'Wrapped Ether',
      decimals: 18,
      chainId: 1,
      verified: true,
    },
    USDC: {
      address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      chainId: 1,
      verified: true,
    },
  };

  beforeEach(() => {
    datafeed = new UDFDatafeed({ debug: false });
    vi.clearAllMocks();

    const { symbolResolver } = require('../SymbolResolver.js');
    (symbolResolver.resolveToken as Mock).mockImplementation((address: string) => {
      if (address === 'WETH' || address === mockTokens.WETH.address) {
        return Promise.resolve(mockTokens.WETH);
      }
      if (address === 'USDC' || address === mockTokens.USDC.address) {
        return Promise.resolve(mockTokens.USDC);
      }
      return Promise.reject(new Error('Token not found'));
    });
  });

  afterEach(() => {
    datafeed.cleanup();
  });

  describe('getBars with pagination', () => {
    it('should handle large data requests with pagination', (done) => {
      const largeDataSet = Array.from({ length: 10000 }, (_, i) => ({
        timestamp: 1640995200000 + i * 60000, // 每分钟一个数据点
        open: 2500 + Math.random() * 100,
        high: 2600 + Math.random() * 100,
        low: 2400 + Math.random() * 100,
        close: 2550 + Math.random() * 100,
        volume: 1000000 + Math.random() * 500000,
      }));

      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue(largeDataSet);

      const periodParams = {
        from: 1640995200, // 2022-01-01 00:00:00
        to: 1641595200,   // 2022-01-08 00:00:00 (7天)
        countBack: 5000,  // 请求5000条数据
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '1', // 1分钟
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          // 应该限制在5000条以内
          expect(bars.length).toBeLessThanOrEqual(5000);
          
          // 数据应该按时间排序
          for (let i = 1; i < bars.length; i++) {
            expect(bars[i].time).toBeGreaterThanOrEqual(bars[i - 1].time);
          }

          // 元数据应该正确
          expect(typeof meta.noData).toBe('boolean');
          expect(meta.noData).toBe(false);

          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle countBack parameter correctly', (done) => {
      const mockData = Array.from({ length: 1000 }, (_, i) => ({
        timestamp: 1640995200000 + i * 3600000, // 每小时一个数据点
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
        to: 1644195200,
        countBack: 100, // 只要100条数据
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60', // 1小时
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          expect(bars.length).toBeLessThanOrEqual(100);
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should set nextTime correctly when more data is available', (done) => {
      const mockData = Array.from({ length: 1000 }, (_, i) => ({
        timestamp: 1640995200000 + i * 3600000,
        open: 2500,
        high: 2600,
        low: 2400,
        close: 2550,
        volume: 1000000,
      }));

      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue(mockData);

      const periodParams = {
        from: 1640995200, // 请求从这个时间开始
        to: 1644195200,
        countBack: 1000,
        firstDataRequest: false, // 不是第一次请求
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          // 如果最旧的数据时间大于请求的开始时间，应该设置nextTime
          if (bars.length > 0) {
            const oldestBarTime = Math.min(...bars.map(b => b.time));
            if (oldestBarTime > periodParams.from) {
              expect(meta.nextTime).toBeDefined();
              expect(meta.nextTime).toBe(oldestBarTime);
            }
          }
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle empty data correctly', (done) => {
      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue([]);

      const periodParams = {
        from: 1640995200,
        to: 1641002400,
        countBack: 100,
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          expect(bars).toEqual([]);
          expect(meta.noData).toBe(true);
          expect(meta.nextTime).toBe(periodParams.from);
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should adjust time range for very large requests', (done) => {
      const { historicalDataService } = require('../HistoricalDataService.js');
      
      // 监控调用参数
      (historicalDataService.getHistoricalData as Mock).mockImplementation((params) => {
        // 验证时间范围被调整了
        const requestedRange = params.to - params.from;
        const maxRange = 7 * 24 * 60 * 60 * 1000; // 1分钟数据最大7天
        
        if (params.timeframe === '1m') {
          expect(requestedRange).toBeLessThanOrEqual(maxRange);
        }
        
        return Promise.resolve([]);
      });

      const periodParams = {
        from: 1640995200, // 2022-01-01
        to: 1643673600,   // 2022-02-01 (30天，超过1分钟数据的最大范围)
        countBack: 10000,
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '1', // 1分钟
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });
  });

  describe('different timeframes', () => {
    const timeframeTests = [
      { resolution: '1', timeframe: '1m', expectedSeconds: 60 },
      { resolution: '5', timeframe: '5m', expectedSeconds: 300 },
      { resolution: '15', timeframe: '15m', expectedSeconds: 900 },
      { resolution: '60', timeframe: '1h', expectedSeconds: 3600 },
      { resolution: '240', timeframe: '4h', expectedSeconds: 14400 },
      { resolution: '1D', timeframe: '1d', expectedSeconds: 86400 },
      { resolution: '1W', timeframe: '1w', expectedSeconds: 604800 },
    ];

    timeframeTests.forEach(({ resolution, timeframe, expectedSeconds }) => {
      it(`should handle ${resolution} resolution (${timeframe}) correctly`, (done) => {
        const { historicalDataService } = require('../HistoricalDataService.js');
        
        (historicalDataService.getHistoricalData as Mock).mockImplementation((params) => {
          // 验证时间框架转换
          expect(params.timeframe).toBe(timeframe);
          
          // 返回适当的模拟数据
          const mockData = [{
            timestamp: 1640995200000,
            open: 2500,
            high: 2600,
            low: 2400,
            close: 2550,
            volume: 1000000,
          }];
          
          return Promise.resolve(mockData);
        });

        const periodParams = {
          from: 1640995200,
          to: 1640995200 + expectedSeconds,
          countBack: 1,
          firstDataRequest: true,
        };

        datafeed.getBars(
          mockSymbolInfo,
          resolution,
          periodParams,
          (bars: Bar[], meta: HistoryMetadata) => {
            expect(bars.length).toBe(1);
            expect(bars[0].time).toBe(1640995200);
            done();
          },
          (error: string) => {
            done(new Error(`Unexpected error: ${error}`));
          }
        );
      });
    });
  });

  describe('data validation', () => {
    it('should validate and sort bar data', (done) => {
      const unsortedData = [
        {
          timestamp: 1640998800000, // 2022-01-01 01:00:00
          open: 2550,
          high: 2650,
          low: 2500,
          close: 2600,
          volume: 1200000,
        },
        {
          timestamp: 1640995200000, // 2022-01-01 00:00:00
          open: 2500,
          high: 2600,
          low: 2400,
          close: 2550,
          volume: 1000000,
        },
        {
          timestamp: 1641002400000, // 2022-01-01 02:00:00
          open: 2600,
          high: 2700,
          low: 2550,
          close: 2650,
          volume: 1300000,
        },
      ];

      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue(unsortedData);

      const periodParams = {
        from: 1640995200,
        to: 1641006000,
        countBack: 10,
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          expect(bars.length).toBe(3);
          
          // 验证排序
          expect(bars[0].time).toBe(1640995200); // 最早的
          expect(bars[1].time).toBe(1640998800);
          expect(bars[2].time).toBe(1641002400); // 最晚的
          
          // 验证数据完整性
          bars.forEach(bar => {
            expect(bar.open).toBeGreaterThan(0);
            expect(bar.high).toBeGreaterThan(0);
            expect(bar.low).toBeGreaterThan(0);
            expect(bar.close).toBeGreaterThan(0);
            expect(bar.volume).toBeGreaterThanOrEqual(0);
          });

          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle invalid symbol gracefully', (done) => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockRejectedValue(new Error('Invalid token'));

      const invalidSymbolInfo = { ...mockSymbolInfo, name: 'INVALID/TOKEN' };

      const periodParams = {
        from: 1640995200,
        to: 1641002400,
        countBack: 100,
        firstDataRequest: true,
      };

      datafeed.getBars(
        invalidSymbolInfo,
        '60',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          done(new Error('Should not succeed with invalid symbol'));
        },
        (error: string) => {
          expect(error).toContain('Historical data fetch failed');
          expect(error).toContain('Invalid token');
          done();
        }
      );
    });
  });

  describe('performance and limits', () => {
    it('should enforce maximum data limits', (done) => {
      const hugeDataSet = Array.from({ length: 10000 }, (_, i) => ({
        timestamp: 1640995200000 + i * 60000,
        open: 2500,
        high: 2600,
        low: 2400,
        close: 2550,
        volume: 1000000,
      }));

      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue(hugeDataSet);

      const periodParams = {
        from: 1640995200,
        to: 1641595200,
        countBack: 10000, // 请求10000条
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '1',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          // 应该限制在5000条
          expect(bars.length).toBeLessThanOrEqual(5000);
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle service errors gracefully', (done) => {
      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockRejectedValue(new Error('Service unavailable'));

      const periodParams = {
        from: 1640995200,
        to: 1641002400,
        countBack: 100,
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60',
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          done(new Error('Should not succeed when service fails'));
        },
        (error: string) => {
          expect(error).toContain('Historical data fetch failed');
          expect(error).toContain('Service unavailable');
          done();
        }
      );
    });
  });
});