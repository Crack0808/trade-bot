/**
 * UDF Datafeed Service Tests
 * 
 * 测试UDF数据源接口的基本功能
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { UDFDatafeed } from '../UDFDatafeed.js';
import type { DatafeedConfiguration, SearchSymbol, SymbolInfo, Bar, HistoryMetadata } from '../../types/tradingview.js';

// Mock dependencies
vi.mock('../HistoricalDataService.js', () => ({
  historicalDataService: {
    getHistoricalData: vi.fn(),
    getLatestData: vi.fn(),
  },
}));

vi.mock('../PriceOracle.js', () => ({
  priceOracle: {
    getPrice: vi.fn(),
  },
}));

vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    searchTokens: vi.fn(),
    resolveToken: vi.fn(),
  },
}));

describe('UDFDatafeed', () => {
  let datafeed: UDFDatafeed;

  beforeEach(() => {
    datafeed = new UDFDatafeed({ debug: false });
    vi.clearAllMocks();
  });

  afterEach(() => {
    datafeed.cleanup();
  });

  describe('onReady', () => {
    it('should call callback with valid configuration', (done) => {
      datafeed.onReady((config: DatafeedConfiguration) => {
        expect(config).toBeDefined();
        expect(config.supported_resolutions).toEqual(['1', '5', '15', '60', '240', '1D', '1W']);
        expect(config.supports_time).toBe(true);
        expect(config.exchanges).toHaveLength(4);
        expect(config.exchanges[0]).toEqual({
          value: 'ETHEREUM',
          name: 'Ethereum',
          desc: 'Ethereum Mainnet DEXs'
        });
        done();
      });
    });

    it('should return configuration asynchronously', () => {
      const callback = vi.fn();
      datafeed.onReady(callback);
      
      // 应该异步调用
      expect(callback).not.toHaveBeenCalled();
      
      // 等待异步调用
      setTimeout(() => {
        expect(callback).toHaveBeenCalledOnce();
      }, 10);
    });
  });

  describe('searchSymbols', () => {
    const mockTokens = [
      {
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      },
      {
        address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      },
    ];

    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(mockTokens);
    });

    it('should search symbols and return results', (done) => {
      datafeed.searchSymbols('ETH', 'ETHEREUM', 'crypto', (symbols: SearchSymbol[]) => {
        expect(symbols).toHaveLength(2);
        expect(symbols[0]).toEqual({
          symbol: 'WETH/USDC',
          full_name: 'ETHEREUM:WETH/USDC',
          description: 'Wrapped Ether / USD Coin',
          exchange: 'ETHEREUM',
          ticker: 'WETH/USDC',
          type: 'crypto',
        });
        done();
      });
    });

    it('should handle search errors gracefully', (done) => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockRejectedValue(new Error('Search failed'));

      datafeed.searchSymbols('INVALID', 'ETHEREUM', 'crypto', (symbols: SearchSymbol[]) => {
        expect(symbols).toEqual([]);
        done();
      });
    });

    it('should limit search results', (done) => {
      const manyTokens = Array.from({ length: 100 }, (_, i) => ({
        address: `0x${i.toString(16).padStart(40, '0')}`,
        symbol: `TOKEN${i}`,
        name: `Token ${i}`,
        decimals: 18,
        chainId: 1,
        verified: true,
      }));

      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.searchTokens as Mock).mockResolvedValue(manyTokens);

      const limitedDatafeed = new UDFDatafeed({ maxSearchResults: 10 });
      limitedDatafeed.searchSymbols('TOKEN', 'ETHEREUM', 'crypto', (symbols: SearchSymbol[]) => {
        expect(symbols).toHaveLength(10);
        limitedDatafeed.cleanup();
        done();
      });
    });
  });

  describe('resolveSymbol', () => {
    const mockBaseToken = {
      address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      symbol: 'WETH',
      name: 'Wrapped Ether',
      decimals: 18,
      chainId: 1,
      verified: true,
    };

    const mockQuoteToken = {
      address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      chainId: 1,
      verified: true,
    };

    beforeEach(() => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock)
        .mockImplementation((address: string) => {
          if (address === 'WETH' || address === mockBaseToken.address) {
            return Promise.resolve(mockBaseToken);
          }
          if (address === 'USDC' || address === mockQuoteToken.address) {
            return Promise.resolve(mockQuoteToken);
          }
          return Promise.reject(new Error('Token not found'));
        });
    });

    it('should resolve symbol with token symbols', (done) => {
      datafeed.resolveSymbol(
        'WETH/USDC',
        (symbolInfo: SymbolInfo) => {
          expect(symbolInfo.name).toBe('WETH/USDC');
          expect(symbolInfo.full_name).toBe('WETH/USDC');
          expect(symbolInfo.description).toBe('Wrapped Ether / USD Coin');
          expect(symbolInfo.type).toBe('crypto');
          expect(symbolInfo.session).toBe('24x7');
          expect(symbolInfo.timezone).toBe('Etc/UTC');
          expect(symbolInfo.exchange).toBe('ETHEREUM');
          expect(symbolInfo.pricescale).toBe(1000000); // 10^6 for USDC decimals
          expect(symbolInfo.has_intraday).toBe(true);
          expect(symbolInfo.supported_resolutions).toEqual(['1', '5', '15', '60', '240', '1D', '1W']);
          expect(symbolInfo.data_status).toBe('streaming');
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should resolve symbol with chain prefix', (done) => {
      datafeed.resolveSymbol(
        'BSC:WETH/USDC',
        (symbolInfo: SymbolInfo) => {
          expect(symbolInfo.name).toBe('BSC:WETH/USDC');
          expect(symbolInfo.exchange).toBe('BSC');
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle invalid symbol format', (done) => {
      datafeed.resolveSymbol(
        'INVALID_FORMAT',
        (symbolInfo: SymbolInfo) => {
          done(new Error('Should not resolve invalid format'));
        },
        (error: string) => {
          expect(error).toContain('Invalid symbol format');
          done();
        }
      );
    });

    it('should handle token resolution errors', (done) => {
      datafeed.resolveSymbol(
        'UNKNOWN/TOKEN',
        (symbolInfo: SymbolInfo) => {
          done(new Error('Should not resolve unknown tokens'));
        },
        (error: string) => {
          expect(error).toContain('Failed to resolve symbol');
          done();
        }
      );
    });
  });

  describe('getBars', () => {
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

    const mockOHLCVData = [
      {
        timestamp: 1640995200000, // 2022-01-01 00:00:00
        open: 2500,
        high: 2600,
        low: 2400,
        close: 2550,
        volume: 1000000,
      },
      {
        timestamp: 1640998800000, // 2022-01-01 01:00:00
        open: 2550,
        high: 2650,
        low: 2500,
        close: 2600,
        volume: 1200000,
      },
    ];

    beforeEach(() => {
      const { historicalDataService } = require('../HistoricalDataService.js');
      const { symbolResolver } = require('../SymbolResolver.js');
      
      (historicalDataService.getHistoricalData as Mock).mockResolvedValue(mockOHLCVData);
      (symbolResolver.resolveToken as Mock)
        .mockImplementation((address: string) => {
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

    it('should fetch historical bars successfully', (done) => {
      const periodParams = {
        from: 1640995200, // 2022-01-01 00:00:00 (seconds)
        to: 1641002400,   // 2022-01-01 02:00:00 (seconds)
        countBack: 100,
        firstDataRequest: true,
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60', // 1 hour
        periodParams,
        (bars: Bar[], meta: HistoryMetadata) => {
          expect(bars).toHaveLength(2);
          
          expect(bars[0]).toEqual({
            time: 1640995200, // seconds
            open: 2500,
            high: 2600,
            low: 2400,
            close: 2550,
            volume: 1000000,
          });

          expect(bars[1]).toEqual({
            time: 1640998800, // seconds
            open: 2550,
            high: 2650,
            low: 2500,
            close: 2600,
            volume: 1200000,
          });

          expect(meta.noData).toBe(false);
          expect(meta.nextTime).toBeUndefined();
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle empty data', (done) => {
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
          expect(meta.nextTime).toBe(1640995200);
          done();
        },
        (error: string) => {
          done(new Error(`Unexpected error: ${error}`));
        }
      );
    });

    it('should handle data fetch errors', (done) => {
      const { historicalDataService } = require('../HistoricalDataService.js');
      (historicalDataService.getHistoricalData as Mock).mockRejectedValue(new Error('Data fetch failed'));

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
          done(new Error('Should not succeed'));
        },
        (error: string) => {
          expect(error).toContain('Historical data fetch failed');
          done();
        }
      );
    });
  });

  describe('subscribeBars and unsubscribeBars', () => {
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
      const { historicalDataService } = require('../HistoricalDataService.js');
      const { symbolResolver } = require('../SymbolResolver.js');
      
      (historicalDataService.getLatestData as Mock).mockResolvedValue({
        timestamp: Date.now(),
        open: 2500,
        high: 2600,
        low: 2400,
        close: 2550,
        volume: 1000000,
      });

      (symbolResolver.resolveToken as Mock)
        .mockImplementation((address: string) => {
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

    it('should subscribe to real-time updates', (done) => {
      const onTick = vi.fn((bar: Bar) => {
        expect(bar.time).toBeGreaterThan(0);
        expect(bar.open).toBeGreaterThan(0);
        expect(bar.high).toBeGreaterThan(0);
        expect(bar.low).toBeGreaterThan(0);
        expect(bar.close).toBeGreaterThan(0);
        expect(bar.volume).toBeGreaterThan(0);
        
        // 清理订阅
        datafeed.unsubscribeBars('test-guid');
        done();
      });

      const onResetCache = vi.fn();

      datafeed.subscribeBars(
        mockSymbolInfo,
        '60',
        onTick,
        'test-guid',
        onResetCache
      );

      // 验证订阅已创建
      expect(datafeed.getStats().activeSubscriptions).toBe(1);
    });

    it('should unsubscribe from real-time updates', () => {
      const onTick = vi.fn();
      const onResetCache = vi.fn();

      // 订阅
      datafeed.subscribeBars(
        mockSymbolInfo,
        '60',
        onTick,
        'test-guid',
        onResetCache
      );

      expect(datafeed.getStats().activeSubscriptions).toBe(1);

      // 取消订阅
      datafeed.unsubscribeBars('test-guid');
      expect(datafeed.getStats().activeSubscriptions).toBe(0);
    });

    it('should handle multiple subscriptions', () => {
      const onTick1 = vi.fn();
      const onTick2 = vi.fn();
      const onResetCache = vi.fn();

      // 创建多个订阅
      datafeed.subscribeBars(mockSymbolInfo, '60', onTick1, 'guid-1', onResetCache);
      datafeed.subscribeBars(mockSymbolInfo, '240', onTick2, 'guid-2', onResetCache);

      expect(datafeed.getStats().activeSubscriptions).toBe(2);

      // 取消一个订阅
      datafeed.unsubscribeBars('guid-1');
      expect(datafeed.getStats().activeSubscriptions).toBe(1);

      // 取消另一个订阅
      datafeed.unsubscribeBars('guid-2');
      expect(datafeed.getStats().activeSubscriptions).toBe(0);
    });
  });

  describe('utility methods', () => {
    it('should get correct configuration', () => {
      const config = datafeed.getConfig();
      expect(config.debug).toBe(false);
      expect(config.enableSearch).toBe(true);
      expect(config.maxSearchResults).toBe(50);
    });

    it('should get statistics', () => {
      const stats = datafeed.getStats();
      expect(stats.activeSubscriptions).toBe(0);
      expect(stats.supportedResolutions).toBe(7);
      expect(stats.supportedExchanges).toBe(4);
      expect(stats.config).toBeDefined();
    });

    it('should cleanup resources', () => {
      const onTick = vi.fn();
      const onResetCache = vi.fn();

      // 创建订阅
      datafeed.subscribeBars(
        {
          name: 'WETH/USDC',
          full_name: 'WETH/USDC',
          description: 'Test',
          type: 'crypto',
          session: '24x7',
          timezone: 'Etc/UTC',
          ticker: 'WETH/USDC',
          exchange: 'ETHEREUM',
          minmov: 1,
          pricescale: 1000000,
          has_intraday: true,
          has_weekly_and_monthly: true,
          supported_resolutions: ['60'],
          volume_precision: 2,
          data_status: 'streaming',
        },
        '60',
        onTick,
        'test-guid',
        onResetCache
      );

      expect(datafeed.getStats().activeSubscriptions).toBe(1);

      // 清理
      datafeed.cleanup();
      expect(datafeed.getStats().activeSubscriptions).toBe(0);
    });
  });

  describe('resolution and timeframe conversion', () => {
    it('should convert resolutions to timeframes correctly', () => {
      // 这个测试通过getBars间接测试转换逻辑
      const { historicalDataService } = require('../HistoricalDataService.js');
      const { symbolResolver } = require('../SymbolResolver.js');
      
      (historicalDataService.getHistoricalData as Mock).mockImplementation((params) => {
        // 验证timeframe转换
        expect(params.timeframe).toBe('1h'); // resolution '60' -> '1h'
        return Promise.resolve([]);
      });

      (symbolResolver.resolveToken as Mock).mockResolvedValue({
        address: '0x123',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      });

      const mockSymbolInfo: SymbolInfo = {
        name: 'TEST/USDC',
        full_name: 'TEST/USDC',
        description: 'Test',
        type: 'crypto',
        session: '24x7',
        timezone: 'Etc/UTC',
        ticker: 'TEST/USDC',
        exchange: 'ETHEREUM',
        minmov: 1,
        pricescale: 1000000,
        has_intraday: true,
        has_weekly_and_monthly: true,
        supported_resolutions: ['60'],
        volume_precision: 2,
        data_status: 'streaming',
      };

      datafeed.getBars(
        mockSymbolInfo,
        '60', // Should convert to '1h'
        { from: 1640995200, to: 1641002400, countBack: 100, firstDataRequest: true },
        () => {},
        () => {}
      );
    });
  });
});