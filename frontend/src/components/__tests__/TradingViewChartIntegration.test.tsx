/**
 * TradingView Chart Container Integration Tests
 * 
 * 测试Chart Container与UDF Datafeed的集成
 * Task 9.1: 连接Chart Container与Datafeed
 */

import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { TradingViewChartContainer, useTradingViewChart } from '../TradingViewChartContainer.js';
import type { ChartConfig, TokenInfo } from '../../types/tradingview.js';

// Mock TradingView library
vi.mock('../../utils/tradingViewLoader.js', () => ({
  loadTradingViewLibrary: vi.fn().mockResolvedValue(true),
  getTradingViewLibrary: vi.fn().mockReturnValue({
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
      timeScale: vi.fn().mockReturnValue({
        fitContent: vi.fn(),
      }),
      remove: vi.fn(),
    }),
  }),
}));

// Mock UDF Datafeed
vi.mock('../../services/UDFDatafeed.js', () => ({
  udfDatafeed: {
    onReady: vi.fn().mockImplementation((callback) => {
      setTimeout(() => callback({
        supported_resolutions: ['1', '5', '15', '60', '240', '1D', '1W'],
        supports_marks: false,
        supports_timescale_marks: false,
        supports_time: true,
        exchanges: [
          { value: 'ETHEREUM', name: 'Ethereum', desc: 'Ethereum Mainnet DEXs' }
        ],
      }), 10);
    }),
    resolveSymbol: vi.fn().mockImplementation((symbol, onResolve, onError) => {
      setTimeout(() => {
        if (symbol === 'WETH/USDC') {
          onResolve({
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
          });
        } else {
          onError('Symbol not found');
        }
      }, 10);
    }),
    getBars: vi.fn().mockImplementation((symbolInfo, resolution, periodParams, onResult, onError) => {
      setTimeout(() => {
        const bars = [
          {
            time: Math.floor(Date.now() / 1000) - 86400,
            open: 2400,
            high: 2600,
            low: 2350,
            close: 2500,
            volume: 1000000,
          }
        ];
        onResult(bars, { noData: false });
      }, 10);
    }),
  },
}));

// Mock Real-Time Service
vi.mock('../../services/RealTimeService.js', () => ({
  realTimeService: {
    subscribePriceUpdates: vi.fn().mockImplementation((tokenIn, tokenOut, callback) => {
      // 模拟价格更新
      setTimeout(() => {
        callback({
          price: BigInt('2500000000000000000000'),
          decimals: 18,
          timestamp: Date.now(),
          sources: ['uniswap-v3'],
          confidence: 0.95,
        });
      }, 50);
      
      return () => {}; // unsubscribe function
    }),
  },
}));

describe('TradingView Chart Container Integration', () => {
  const mockConfig: ChartConfig = {
    symbol: 'WETH/USDC',
    timeframe: '1h',
    theme: 'dark',
    width: 800,
    height: 400,
  };

  const mockTokens: { WETH: TokenInfo; USDC: TokenInfo } = {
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
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe('Chart Container Rendering', () => {
    it('should render loading state initially', () => {
      render(
        <TradingViewChartContainer
          config={mockConfig}
          className="test-chart"
        />
      );

      expect(screen.getByText('加载图表中...')).toBeInTheDocument();
    });

    it('should render chart after successful initialization', async () => {
      const onChartReady = vi.fn();
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          onChartReady={onChartReady}
          className="test-chart"
        />
      );

      // 等待图表初始化完成
      await waitFor(() => {
        expect(onChartReady).toHaveBeenCalled();
      }, { timeout: 2000 });

      // 验证加载状态消失
      expect(screen.queryByText('加载图表中...')).not.toBeInTheDocument();
    });

    it('should handle initialization errors gracefully', async () => {
      // Mock library loading failure
      const { loadTradingViewLibrary } = require('../../utils/tradingViewLoader.js');
      loadTradingViewLibrary.mockRejectedValueOnce(new Error('Library load failed'));

      const onError = vi.fn();
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          onError={onError}
          className="test-chart"
        />
      );

      await waitFor(() => {
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
      });

      expect(screen.getByText('图表加载失败')).toBeInTheDocument();
    });
  });

  describe('UDF Datafeed Integration', () => {
    it('should connect to UDF datafeed successfully', async () => {
      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(udfDatafeed.onReady).toHaveBeenCalled();
      });
    });

    it('should resolve symbol through UDF', async () => {
      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(udfDatafeed.resolveSymbol).toHaveBeenCalledWith(
          'WETH/USDC',
          expect.any(Function),
          expect.any(Function)
        );
      });
    });

    it('should load historical data through UDF', async () => {
      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(udfDatafeed.getBars).toHaveBeenCalled();
      }, { timeout: 2000 });
    });

    it('should handle symbol resolution errors', async () => {
      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      udfDatafeed.resolveSymbol.mockImplementationOnce((symbol, onResolve, onError) => {
        setTimeout(() => onError('Invalid symbol'), 10);
      });

      const onError = vi.fn();
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="INVALID/SYMBOL"
          onError={onError}
        />
      );

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });
    });
  });

  describe('Real-Time Data Integration', () => {
    it('should subscribe to real-time price updates', async () => {
      const { realTimeService } = require('../../services/RealTimeService.js');
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          tokenIn={mockTokens.WETH}
          tokenOut={mockTokens.USDC}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(realTimeService.subscribePriceUpdates).toHaveBeenCalledWith(
          mockTokens.WETH,
          mockTokens.USDC,
          expect.any(Function)
        );
      });
    });

    it('should handle real-time price updates', async () => {
      const { realTimeService } = require('../../services/RealTimeService.js');
      let priceCallback: Function;
      
      realTimeService.subscribePriceUpdates.mockImplementationOnce((tokenIn, tokenOut, callback) => {
        priceCallback = callback;
        return () => {};
      });

      render(
        <TradingViewChartContainer
          config={mockConfig}
          tokenIn={mockTokens.WETH}
          tokenOut={mockTokens.USDC}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(realTimeService.subscribePriceUpdates).toHaveBeenCalled();
      });

      // 模拟价格更新
      if (priceCallback) {
        priceCallback({
          price: BigInt('2600000000000000000000'),
          decimals: 18,
          timestamp: Date.now(),
          sources: ['uniswap-v3'],
          confidence: 0.95,
        });
      }

      // 验证没有错误
      expect(screen.queryByText('图表加载失败')).not.toBeInTheDocument();
    });

    it('should cleanup real-time subscription on unmount', async () => {
      const unsubscribe = vi.fn();
      const { realTimeService } = require('../../services/RealTimeService.js');
      realTimeService.subscribePriceUpdates.mockReturnValueOnce(unsubscribe);

      const { unmount } = render(
        <TradingViewChartContainer
          config={mockConfig}
          tokenIn={mockTokens.WETH}
          tokenOut={mockTokens.USDC}
          symbol="WETH/USDC"
        />
      );

      await waitFor(() => {
        expect(realTimeService.subscribePriceUpdates).toHaveBeenCalled();
      });

      unmount();

      expect(unsubscribe).toHaveBeenCalled();
    });
  });

  describe('Symbol and Timeframe Changes', () => {
    it('should handle symbol changes', async () => {
      const { rerender } = render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="WETH/USDC"
        />
      );

      // 等待初始化完成
      await waitFor(() => {
        expect(screen.queryByText('加载图表中...')).not.toBeInTheDocument();
      });

      // 更改符号
      rerender(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="UNI/USDC"
        />
      );

      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      
      await waitFor(() => {
        expect(udfDatafeed.resolveSymbol).toHaveBeenCalledWith(
          'UNI/USDC',
          expect.any(Function),
          expect.any(Function)
        );
      });
    });

    it('should handle timeframe changes', async () => {
      const newConfig = { ...mockConfig, timeframe: '1d' as const };
      
      const { rerender } = render(
        <TradingViewChartContainer
          config={mockConfig}
          symbol="WETH/USDC"
        />
      );

      // 等待初始化完成
      await waitFor(() => {
        expect(screen.queryByText('加载图表中...')).not.toBeInTheDocument();
      });

      // 更改时间框架
      rerender(
        <TradingViewChartContainer
          config={newConfig}
          symbol="WETH/USDC"
        />
      );

      // 验证没有错误
      expect(screen.queryByText('图表加载失败')).not.toBeInTheDocument();
    });
  });

  describe('useTradingViewChart Hook', () => {
    function TestComponent() {
      const { TradingViewChartContainer, isReady, setSymbol } = useTradingViewChart(mockConfig);
      
      return (
        <div>
          <div data-testid="ready-status">{isReady ? 'ready' : 'not-ready'}</div>
          <button onClick={() => setSymbol('UNI/USDC')}>Change Symbol</button>
          <TradingViewChartContainer className="test-chart" />
        </div>
      );
    }

    it('should provide chart ready status', async () => {
      render(<TestComponent />);

      expect(screen.getByTestId('ready-status')).toHaveTextContent('not-ready');

      await waitFor(() => {
        expect(screen.getByTestId('ready-status')).toHaveTextContent('ready');
      }, { timeout: 2000 });
    });

    it('should provide symbol change functionality', async () => {
      render(<TestComponent />);

      await waitFor(() => {
        expect(screen.getByTestId('ready-status')).toHaveTextContent('ready');
      });

      // 点击更改符号按钮
      const changeButton = screen.getByText('Change Symbol');
      changeButton.click();

      // 验证没有错误
      expect(screen.queryByText('图表加载失败')).not.toBeInTheDocument();
    });
  });

  describe('Error Recovery', () => {
    it('should allow retry after initialization failure', async () => {
      const { loadTradingViewLibrary } = require('../../utils/tradingViewLoader.js');
      
      // 第一次失败
      loadTradingViewLibrary.mockRejectedValueOnce(new Error('Network error'));
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          className="test-chart"
        />
      );

      await waitFor(() => {
        expect(screen.getByText('图表加载失败')).toBeInTheDocument();
      });

      // 恢复正常
      loadTradingViewLibrary.mockResolvedValueOnce(true);

      // 点击重试
      const retryButton = screen.getByText('重试');
      retryButton.click();

      await waitFor(() => {
        expect(screen.queryByText('图表加载失败')).not.toBeInTheDocument();
      });
    });

    it('should handle datafeed connection failures gracefully', async () => {
      const { udfDatafeed } = require('../../services/UDFDatafeed.js');
      
      // Mock datafeed timeout
      udfDatafeed.onReady.mockImplementationOnce(() => {
        // 不调用callback，模拟超时
      });

      const onError = vi.fn();
      
      render(
        <TradingViewChartContainer
          config={mockConfig}
          onError={onError}
          className="test-chart"
        />
      );

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      }, { timeout: 12000 });
    });
  });
});