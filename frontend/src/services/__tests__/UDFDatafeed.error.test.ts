/**
 * UDF Datafeed Error Handling Tests
 * 
 * 测试UDF Datafeed的错误处理功能
 * Task 6.8: 编写错误处理测试
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { UDFDatafeed } from '../UDFDatafeed.js';
import type { SymbolInfo, PeriodParams } from '../../types/tradingview.js';

// Mock dependencies
vi.mock('../HistoricalDataService.js', () => ({
  historicalDataService: {
    getHistoricalData: vi.fn(),
    getLatestData: vi.fn(),
  },
}));

vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    resolveToken: vi.fn(),
  },
}));

vi.mock('../SymbolSearchService.js', () => ({
  symbolSearchService: {
    searchSymbols: vi.fn(),
  },
}));

describe('UDFDatafeed - Error Handling', () => {
  let datafeed: UDFDatafeed;

  beforeEach(() => {
    datafeed = new UDFDatafeed({
      debug: true,
      enableSearch: true,
    });

    vi.clearAllMocks();
  });

  afterEach(() => {
    datafeed.cleanup();
  });

  describe('Property 14: Error Response Validity', () => {
    it('should return structured error for invalid symbol format', (done) => {
      // 测试无效的符号格式
      const invalidSymbols = [
        'INVALID',           // 缺少分隔符
        'TOKEN1/',          // 缺少第二个代币
        '/TOKEN2',          // 缺少第一个代币
        'TOKEN1/TOKEN2/TOKEN3', // 太多分隔符
        '',                 // 空字符串
        '   ',              // 只有空格
        'TOKEN1\\TOKEN2',   // 错误的分隔符
      ];

      let completedTests = 0;
      const expectedTests = invalidSymbols.length;

      invalidSymbols.forEach(symbol => {
        datafeed.resolveSymbol(
          symbol,
          () => {
            // 不应该成功
            expect.fail(`Symbol ${symbol} should have failed`);
          },
          (error) => {
            // 验证错误格式
            expect(error).toContain('[INVALID_SYMBOL]');
            expect(error).toContain('Invalid symbol format');
            expect(error).toContain(symbol);
            
            completedTests++;
            if (completedTests === expectedTests) {
              done();
            }
          }
        );
      });
    });

    it('should return structured error for unsupported resolution', (done) => {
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

      const invalidResolutions = ['2', '3', '7', '30', '120', '2D', '3W', 'invalid'];
      let completedTests = 0;
      const expectedTests = invalidResolutions.length;

      invalidResolutions.forEach(resolution => {
        datafeed.getBars(
          mockSymbolInfo,
          resolution,
          {
            from: Math.floor(Date.now() / 1000) - 86400, // 1天前
            to: Math.floor(Date.now() / 1000),
            firstDataRequest: true,
          },
          () => {
            expect.fail(`Resolution ${resolution} should have failed`);
          },
          (error) => {
            expect(error).toContain('[INVALID_RESOLUTION]');
            expect(error).toContain('Unsupported resolution');
            expect(error).toContain(resolution);
            
            completedTests++;
            if (completedTests === expectedTests) {
              done();
            }
          }
        );
      });
    });

    it('should return structured error for invalid time range', (done) => {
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

      const now = Math.floor(Date.now() / 1000);
      const invalidTimeRanges: PeriodParams[] = [
        {
          from: now,
          to: now - 86400, // from >= to
          firstDataRequest: true,
        },
        {
          from: now - (11 * 365 * 24 * 60 * 60), // 超过10年
          to: now,
          firstDataRequest: true,
        },
        {
          from: now - 86400,
          to: now,
          firstDataRequest: true,
          countBack: -1, // 负数
        },
        {
          from: now - 86400,
          to: now,
          firstDataRequest: true,
          countBack: 20000, // 超过限制
        },
      ];

      let completedTests = 0;
      const expectedTests = invalidTimeRanges.length;

      invalidTimeRanges.forEach((params, index) => {
        datafeed.getBars(
          mockSymbolInfo,
          '1D',
          params,
          () => {
            expect.fail(`Time range ${index} should have failed`);
          },
          (error) => {
            expect(error).toContain('[INVALID_TIME_RANGE]');
            expect(error).toContain('Invalid time range parameters');
            
            completedTests++;
            if (completedTests === expectedTests) {
              done();
            }
          }
        );
      });
    });

    it('should handle symbol resolution failures gracefully', (done) => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockRejectedValue(new Error('Token not found'));

      datafeed.resolveSymbol(
        'UNKNOWN/TOKEN',
        () => {
          expect.fail('Should have failed');
        },
        (error) => {
          expect(error).toContain('[SYMBOL_RESOLUTION_FAILED]');
          expect(error).toContain('Failed to resolve symbol UNKNOWN/TOKEN');
          expect(error).toContain('Token not found');
          done();
        }
      );
    });

    it('should handle historical data service failures', (done) => {
      const { symbolResolver } = require('../SymbolResolver.js');
      const { historicalDataService } = require('../HistoricalDataService.js');

      // Mock successful symbol resolution
      (symbolResolver.resolveToken as Mock).mockResolvedValue({
        address: '0x123',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      });

      // Mock historical data service failure
      (historicalDataService.getHistoricalData as Mock).mockRejectedValue(
        new Error('Database connection failed')
      );

      const mockSymbolInfo: SymbolInfo = {
        name: 'TEST/USDC',
        full_name: 'TEST/USDC',
        description: 'Test Token / USD Coin',
        type: 'crypto',
        session: '24x7',
        timezone: 'Etc/UTC',
        ticker: 'TEST/USDC',
        exchange: 'ETHEREUM',
        minmov: 1,
        pricescale: 1000000,
        has_intraday: true,
        has_weekly_and_monthly: true,
        supported_resolutions: ['1', '5', '15', '60', '240', '1D', '1W'],
        volume_precision: 2,
        data_status: 'streaming',
      };

      datafeed.getBars(
        mockSymbolInfo,
        '1D',
        {
          from: Math.floor(Date.now() / 1000) - 86400,
          to: Math.floor(Date.now() / 1000),
          firstDataRequest: true,
        },
        () => {
          expect.fail('Should have failed');
        },
        (error) => {
          expect(error).toContain('[HISTORICAL_DATA_FAILED]');
          expect(error).toContain('Failed to fetch bars for TEST/USDC');
          expect(error).toContain('Database connection failed');
          done();
        }
      );
    });

    it('should include error metadata in structured format', (done) => {
      // 使用调试模式来捕获详细错误
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      datafeed.resolveSymbol(
        'INVALID_FORMAT',
        () => {
          expect.fail('Should have failed');
        },
        (error) => {
          // 验证错误消息格式
          expect(error).toContain('[INVALID_SYMBOL]');
          
          // 验证控制台输出包含结构化错误信息
          expect(consoleSpy).toHaveBeenCalled();
          const errorCall = consoleSpy.mock.calls.find(call => 
            call[0] === 'UDF Error:' && call[1]?.code === 'INVALID_SYMBOL'
          );
          
          expect(errorCall).toBeDefined();
          if (errorCall) {
            const errorObj = errorCall[1];
            expect(errorObj).toHaveProperty('code', 'INVALID_SYMBOL');
            expect(errorObj).toHaveProperty('message');
            expect(errorObj).toHaveProperty('timestamp');
            expect(errorObj).toHaveProperty('errorId');
            expect(errorObj).toHaveProperty('service', 'UDFDatafeed');
            expect(errorObj).toHaveProperty('details');
          }

          consoleSpy.mockRestore();
          done();
        }
      );
    });

    it('should handle concurrent error scenarios', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockRejectedValue(new Error('Service unavailable'));

      const errorPromises = [];
      const symbols = ['INVALID1/TOKEN', 'INVALID2/TOKEN', 'INVALID3/TOKEN'];

      for (const symbol of symbols) {
        const promise = new Promise<string>((resolve) => {
          datafeed.resolveSymbol(
            symbol,
            () => resolve('success'),
            (error) => resolve(error)
          );
        });
        errorPromises.push(promise);
      }

      const results = await Promise.all(errorPromises);
      
      // 所有请求都应该返回错误
      results.forEach((result, index) => {
        expect(result).toContain('[SYMBOL_RESOLUTION_FAILED]');
        expect(result).toContain(symbols[index]);
      });
    });

    it('should maintain error consistency across multiple calls', (done) => {
      let errorCount = 0;
      const expectedErrors = 3;
      const receivedErrors: string[] = [];

      const testError = () => {
        datafeed.resolveSymbol(
          'CONSISTENT_ERROR',
          () => {
            expect.fail('Should have failed');
          },
          (error) => {
            receivedErrors.push(error);
            errorCount++;
            
            if (errorCount === expectedErrors) {
              // 验证所有错误都包含相同的错误代码
              receivedErrors.forEach(err => {
                expect(err).toContain('[INVALID_SYMBOL]');
                expect(err).toContain('CONSISTENT_ERROR');
              });
              done();
            }
          }
        );
      };

      // 连续调用多次
      for (let i = 0; i < expectedErrors; i++) {
        setTimeout(testError, i * 10);
      }
    });

    it('should handle edge cases in error formatting', () => {
      const datafeed = new UDFDatafeed({ debug: false }); // 非调试模式
      
      // 测试私有方法（通过类型断言访问）
      const formatError = (datafeed as any).formatError;
      
      // 测试基本错误格式
      const error1 = formatError('TEST_CODE', 'Test message');
      expect(error1.code).toBe('TEST_CODE');
      expect(error1.message).toBe('[TEST_CODE] Test message');
      expect(error1.service).toBe('UDFDatafeed');
      
      // 测试带详情的错误
      const error2 = formatError('TEST_CODE', 'Test message', { detail: 'value' });
      expect(error2.details).toEqual({ detail: 'value' });
      
      // 测试空消息
      const error3 = formatError('EMPTY', '');
      expect(error3.message).toBe('[EMPTY] ');
      
      datafeed.cleanup();
    });
  });

  describe('Error Recovery and Resilience', () => {
    it('should continue working after error conditions', (done) => {
      const { symbolResolver } = require('../SymbolResolver.js');
      
      let callCount = 0;
      (symbolResolver.resolveToken as Mock).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new Error('Temporary failure'));
        }
        return Promise.resolve({
          address: '0x123',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
          verified: true,
        });
      });

      // 第一次调用应该失败
      datafeed.resolveSymbol(
        'WETH/USDC',
        () => {
          expect.fail('First call should have failed');
        },
        (error) => {
          expect(error).toContain('[SYMBOL_RESOLUTION_FAILED]');
          
          // 第二次调用应该成功
          datafeed.resolveSymbol(
            'WETH/USDC',
            (symbolInfo) => {
              expect(symbolInfo.name).toBe('WETH/USDC');
              done();
            },
            () => {
              expect.fail('Second call should have succeeded');
            }
          );
        }
      );
    });

    it('should handle memory pressure during error conditions', () => {
      // 创建大量错误条件来测试内存处理
      const promises = [];
      
      for (let i = 0; i < 100; i++) {
        const promise = new Promise<void>((resolve) => {
          datafeed.resolveSymbol(
            `INVALID_${i}`,
            () => resolve(),
            () => resolve()
          );
        });
        promises.push(promise);
      }

      return Promise.all(promises);
    });

    it('should cleanup error handlers properly', () => {
      const initialStats = datafeed.getStats();
      
      // 触发一些错误
      for (let i = 0; i < 10; i++) {
        datafeed.resolveSymbol(
          `INVALID_${i}`,
          () => {},
          () => {}
        );
      }

      // 清理
      datafeed.cleanup();
      
      const finalStats = datafeed.getStats();
      expect(finalStats.activeSubscriptions).toBe(0);
    });
  });
});