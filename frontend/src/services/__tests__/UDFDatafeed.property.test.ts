/**
 * UDF Datafeed Property-Based Tests
 * 
 * 属性测试验证UDF规范合规性和符号信息准确性
 * Property 8: UDF Specification Compliance
 * Property 10: Symbol Information Accuracy
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { fc } from 'fast-check';
import { UDFDatafeed } from '../UDFDatafeed.js';
import type { 
  DatafeedConfiguration, 
  SearchSymbol, 
  SymbolInfo, 
  Bar, 
  HistoryMetadata,
  TokenInfo 
} from '../../types/tradingview.js';

// Mock dependencies
vi.mock('../HistoricalDataService.js', () => ({
  historicalDataService: {
    getHistoricalData: vi.fn(),
    getLatestData: vi.fn(),
  },
}));

vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    searchTokens: vi.fn(),
    resolveToken: vi.fn(),
  },
}));

describe('UDFDatafeed Property Tests', () => {
  let datafeed: UDFDatafeed;

  beforeEach(() => {
    datafeed = new UDFDatafeed({ debug: false });
    vi.clearAllMocks();
  });

  afterEach(() => {
    datafeed.cleanup();
  });

  describe('Property 8: UDF Specification Compliance', () => {
    it('should always return valid DatafeedConfiguration', () => {
      fc.assert(fc.property(
        fc.record({
          debug: fc.boolean(),
          enableSearch: fc.boolean(),
          enableMarks: fc.boolean(),
          enableTimescaleMarks: fc.boolean(),
        }),
        (config) => {
          const testDatafeed = new UDFDatafeed(config);
          
          return new Promise<void>((resolve) => {
            testDatafeed.onReady((configuration: DatafeedConfiguration) => {
              // UDF规范要求的必需字段
              expect(configuration.supported_resolutions).toBeDefined();
              expect(Array.isArray(configuration.supported_resolutions)).toBe(true);
              expect(configuration.supported_resolutions.length).toBeGreaterThan(0);
              
              expect(typeof configuration.supports_marks).toBe('boolean');
              expect(typeof configuration.supports_timescale_marks).toBe('boolean');
              expect(typeof configuration.supports_time).toBe('boolean');
              
              expect(configuration.exchanges).toBeDefined();
              expect(Array.isArray(configuration.exchanges)).toBe(true);
              
              // 验证交易所格式
              configuration.exchanges.forEach(exchange => {
                expect(typeof exchange.value).toBe('string');
                expect(typeof exchange.name).toBe('string');
                expect(typeof exchange.desc).toBe('string');
                expect(exchange.value.length).toBeGreaterThan(0);
                expect(exchange.name.length).toBeGreaterThan(0);
              });
              
              // 验证分辨率格式
              configuration.supported_resolutions.forEach(resolution => {
                expect(typeof resolution).toBe('string');
                expect(resolution.length).toBeGreaterThan(0);
                // 应该匹配TradingView分辨率格式
                expect(/^(\d+|1D|1W|1M)$/.test(resolution)).toBe(true);
              });
              
              testDatafeed.cleanup();
              resolve();
            });
          });
        }
      ), { numRuns: 20 });
    });

    it('should handle various symbol name formats consistently', () => {
      const mockToken: TokenInfo = {
        address: '0x1234567890123456789012345678901234567890',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockResolvedValue(mockToken);

      fc.assert(fc.property(
        fc.record({
          baseSymbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
          quoteSymbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
          exchange: fc.constantFrom('ETHEREUM', 'BSC', 'POLYGON', 'ARBITRUM'),
        }),
        ({ baseSymbol, quoteSymbol, exchange }) => {
          const symbolName = `${baseSymbol}/${quoteSymbol}`;
          const fullSymbolName = `${exchange}:${symbolName}`;
          
          return new Promise<void>((resolve, reject) => {
            datafeed.resolveSymbol(
              fullSymbolName,
              (symbolInfo: SymbolInfo) => {
                // UDF规范要求的SymbolInfo字段
                expect(typeof symbolInfo.name).toBe('string');
                expect(typeof symbolInfo.full_name).toBe('string');
                expect(typeof symbolInfo.description).toBe('string');
                expect(symbolInfo.type).toBe('crypto');
                expect(symbolInfo.session).toBe('24x7');
                expect(symbolInfo.timezone).toBe('Etc/UTC');
                expect(typeof symbolInfo.ticker).toBe('string');
                expect(typeof symbolInfo.exchange).toBe('string');
                
                // 数值字段验证
                expect(typeof symbolInfo.minmov).toBe('number');
                expect(symbolInfo.minmov).toBeGreaterThan(0);
                expect(typeof symbolInfo.pricescale).toBe('number');
                expect(symbolInfo.pricescale).toBeGreaterThan(0);
                expect(typeof symbolInfo.volume_precision).toBe('number');
                expect(symbolInfo.volume_precision).toBeGreaterThanOrEqual(0);
                
                // 布尔字段验证
                expect(typeof symbolInfo.has_intraday).toBe('boolean');
                expect(typeof symbolInfo.has_weekly_and_monthly).toBe('boolean');
                
                // 数组字段验证
                expect(Array.isArray(symbolInfo.supported_resolutions)).toBe(true);
                expect(symbolInfo.supported_resolutions.length).toBeGreaterThan(0);
                
                // 状态字段验证
                expect(['streaming', 'endofday', 'pulsed', 'delayed_streaming'].includes(symbolInfo.data_status)).toBe(true);
                
                // 符号名称一致性
                expect(symbolInfo.name).toBe(fullSymbolName);
                expect(symbolInfo.exchange).toBe(exchange);
                
                resolve();
              },
              (error: string) => {
                // 某些随机生成的符号可能无效，这是可接受的
                expect(typeof error).toBe('string');
                expect(error.length).toBeGreaterThan(0);
                resolve();
              }
            );
          });
        }
      ), { numRuns: 50 });
    });

    it('should return valid Bar data structure', () => {
      const mockOHLCVData = fc.array(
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
        { minLength: 1, maxLength: 100 }
      );

      const { historicalDataService } = require('../HistoricalDataService.js');
      const { symbolResolver } = require('../SymbolResolver.js');
      
      (symbolResolver.resolveToken as Mock).mockResolvedValue({
        address: '0x1234567890123456789012345678901234567890',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      });

      fc.assert(fc.property(
        mockOHLCVData,
        fc.constantFrom('1', '5', '15', '60', '240', '1D', '1W'),
        (ohlcvData, resolution) => {
          (historicalDataService.getHistoricalData as Mock).mockResolvedValue(ohlcvData);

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

          const periodParams = {
            from: Math.floor(Math.min(...ohlcvData.map(d => d.timestamp)) / 1000),
            to: Math.floor(Math.max(...ohlcvData.map(d => d.timestamp)) / 1000),
            countBack: ohlcvData.length,
            firstDataRequest: true,
          };

          return new Promise<void>((resolve, reject) => {
            datafeed.getBars(
              mockSymbolInfo,
              resolution,
              periodParams,
              (bars: Bar[], meta: HistoryMetadata) => {
                // 验证Bar数据结构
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

                // 验证时间顺序
                for (let i = 1; i < bars.length; i++) {
                  expect(bars[i].time).toBeGreaterThanOrEqual(bars[i - 1].time);
                }

                // 验证元数据
                expect(typeof meta.noData).toBe('boolean');
                if (meta.nextTime !== undefined) {
                  expect(typeof meta.nextTime).toBe('number');
                }

                resolve();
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

  describe('Property 10: Symbol Information Accuracy', () => {
    it('should maintain symbol information consistency across operations', () => {
      const mockTokens = fc.array(
        fc.record({
          address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
          symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
          name: fc.string({ minLength: 5, maxLength: 50 }),
          decimals: fc.integer({ min: 0, max: 18 }),
          chainId: fc.constantFrom(1, 56, 137, 42161),
          verified: fc.boolean(),
        }),
        { minLength: 1, maxLength: 20 }
      );

      fc.assert(fc.property(
        mockTokens,
        fc.string({ minLength: 1, maxLength: 10 }),
        fc.constantFrom('ETHEREUM', 'BSC', 'POLYGON', 'ARBITRUM'),
        (tokens, searchQuery, exchange) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.searchTokens as Mock).mockResolvedValue(tokens);
          (symbolResolver.resolveToken as Mock).mockImplementation((address: string) => {
            const token = tokens.find(t => t.symbol === address || t.address === address);
            return token ? Promise.resolve(token) : Promise.reject(new Error('Token not found'));
          });

          return new Promise<void>((resolve) => {
            // 1. 搜索符号
            datafeed.searchSymbols(searchQuery, exchange, 'crypto', (searchResults: SearchSymbol[]) => {
              const promises = searchResults.map(searchResult => {
                return new Promise<void>((resolveSymbol) => {
                  // 2. 解析每个搜索结果
                  datafeed.resolveSymbol(
                    searchResult.symbol,
                    (symbolInfo: SymbolInfo) => {
                      // 验证搜索结果与解析结果的一致性
                      expect(symbolInfo.ticker).toBe(searchResult.symbol);
                      expect(symbolInfo.exchange).toBe(searchResult.exchange);
                      expect(symbolInfo.type).toBe(searchResult.type);
                      
                      // 验证符号信息的内部一致性
                      expect(symbolInfo.name).toBe(symbolInfo.ticker);
                      expect(symbolInfo.full_name).toContain(symbolInfo.ticker);
                      
                      // 验证数值字段的合理性
                      expect(symbolInfo.pricescale).toBeGreaterThan(0);
                      expect(symbolInfo.minmov).toBeGreaterThan(0);
                      expect(symbolInfo.volume_precision).toBeGreaterThanOrEqual(0);
                      
                      // 验证分辨率支持
                      expect(symbolInfo.supported_resolutions.length).toBeGreaterThan(0);
                      symbolInfo.supported_resolutions.forEach(res => {
                        expect(typeof res).toBe('string');
                        expect(res.length).toBeGreaterThan(0);
                      });
                      
                      resolveSymbol();
                    },
                    (error: string) => {
                      // 解析失败也是可接受的，但错误信息应该有意义
                      expect(typeof error).toBe('string');
                      expect(error.length).toBeGreaterThan(0);
                      resolveSymbol();
                    }
                  );
                });
              });

              Promise.all(promises).then(() => resolve());
            });
          });
        }
      ), { numRuns: 20 });
    });

    it('should handle edge cases in symbol resolution gracefully', () => {
      const edgeCaseSymbols = fc.oneof(
        fc.constant(''),
        fc.constant('/'),
        fc.constant('TOKEN/'),
        fc.constant('/TOKEN'),
        fc.constant('A/B/C'),
        fc.constant('VERY_LONG_TOKEN_NAME_THAT_EXCEEDS_NORMAL_LIMITS/USDC'),
        fc.constant('TOKEN_WITH_NUMBERS123/TOKEN456'),
        fc.constant('token_lowercase/usdc'), // 小写
        fc.constant('TOKEN-WITH-DASHES/USDC'),
        fc.constant('TOKEN.WITH.DOTS/USDC'),
        fc.constant('ETHEREUM:TOKEN/USDC'),
        fc.constant('UNKNOWN_CHAIN:TOKEN/USDC'),
      );

      fc.assert(fc.property(
        edgeCaseSymbols,
        (symbolName) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.resolveToken as Mock).mockImplementation(() => {
            return Promise.reject(new Error('Token not found'));
          });

          return new Promise<void>((resolve) => {
            datafeed.resolveSymbol(
              symbolName,
              (symbolInfo: SymbolInfo) => {
                // 如果解析成功，验证结果的有效性
                expect(typeof symbolInfo.name).toBe('string');
                expect(symbolInfo.name.length).toBeGreaterThan(0);
                expect(typeof symbolInfo.ticker).toBe('string');
                expect(symbolInfo.ticker.length).toBeGreaterThan(0);
                resolve();
              },
              (error: string) => {
                // 大多数边缘情况应该产生错误，这是预期的
                expect(typeof error).toBe('string');
                expect(error.length).toBeGreaterThan(0);
                resolve();
              }
            );
          });
        }
      ), { numRuns: 50 });
    });

    it('should maintain precision and scale consistency', () => {
      const tokenPairs = fc.array(
        fc.record({
          baseToken: fc.record({
            address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
            symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
            name: fc.string({ minLength: 5, maxLength: 50 }),
            decimals: fc.integer({ min: 0, max: 18 }),
            chainId: fc.constantFrom(1, 56, 137, 42161),
            verified: fc.boolean(),
          }),
          quoteToken: fc.record({
            address: fc.hexaString({ minLength: 40, maxLength: 40 }).map(s => `0x${s}`),
            symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
            name: fc.string({ minLength: 5, maxLength: 50 }),
            decimals: fc.integer({ min: 0, max: 18 }),
            chainId: fc.constantFrom(1, 56, 137, 42161),
            verified: fc.boolean(),
          }),
        }),
        { minLength: 1, maxLength: 10 }
      );

      fc.assert(fc.property(
        tokenPairs,
        (pairs) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          
          return new Promise<void>((resolve) => {
            const promises = pairs.map(({ baseToken, quoteToken }) => {
              const symbolName = `${baseToken.symbol}/${quoteToken.symbol}`;
              
              (symbolResolver.resolveToken as Mock).mockImplementation((address: string) => {
                if (address === baseToken.symbol || address === baseToken.address) {
                  return Promise.resolve(baseToken);
                }
                if (address === quoteToken.symbol || address === quoteToken.address) {
                  return Promise.resolve(quoteToken);
                }
                return Promise.reject(new Error('Token not found'));
              });

              return new Promise<void>((resolvePair) => {
                datafeed.resolveSymbol(
                  symbolName,
                  (symbolInfo: SymbolInfo) => {
                    // 验证精度设置与代币小数位的关系
                    const expectedPricescale = Math.pow(10, Math.max(6, quoteToken.decimals));
                    expect(symbolInfo.pricescale).toBe(expectedPricescale);
                    
                    // 验证最小移动单位
                    expect(symbolInfo.minmov).toBe(1);
                    
                    // 验证成交量精度
                    expect(symbolInfo.volume_precision).toBeGreaterThanOrEqual(0);
                    expect(symbolInfo.volume_precision).toBeLessThanOrEqual(8);
                    
                    // 验证符号名称格式
                    expect(symbolInfo.full_name).toBe(`${baseToken.symbol}/${quoteToken.symbol}`);
                    expect(symbolInfo.description).toBe(`${baseToken.name} / ${quoteToken.name}`);
                    
                    resolvePair();
                  },
                  (error: string) => {
                    // 某些配对可能无效，这是可接受的
                    expect(typeof error).toBe('string');
                    resolvePair();
                  }
                );
              });
            });

            Promise.all(promises).then(() => resolve());
          });
        }
      ), { numRuns: 20 });
    });
  });

  describe('Error Handling Properties', () => {
    it('should always provide meaningful error messages', () => {
      const invalidInputs = fc.oneof(
        fc.constant(null),
        fc.constant(undefined),
        fc.constant(''),
        fc.constant('   '),
        fc.constant('invalid-format'),
        fc.constant('TOOLONGTOKEN'.repeat(10) + '/USDC'),
      );

      fc.assert(fc.property(
        invalidInputs,
        (invalidSymbol) => {
          const { symbolResolver } = require('../SymbolResolver.js');
          (symbolResolver.resolveToken as Mock).mockRejectedValue(new Error('Invalid token'));

          return new Promise<void>((resolve) => {
            datafeed.resolveSymbol(
              invalidSymbol as string,
              (symbolInfo: SymbolInfo) => {
                // 不应该成功解析无效输入
                throw new Error('Should not resolve invalid symbol');
              },
              (error: string) => {
                // 错误消息应该有意义
                expect(typeof error).toBe('string');
                expect(error.length).toBeGreaterThan(0);
                expect(error.toLowerCase()).toMatch(/failed|invalid|error|not found/);
                resolve();
              }
            );
          });
        }
      ), { numRuns: 30 });
    });
  });
});