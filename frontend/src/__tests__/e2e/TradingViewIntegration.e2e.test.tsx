/**
 * TradingView Integration End-to-End Tests
 * 
 * Comprehensive end-to-end testing for the complete TradingView integration
 * Task 12.1: End-to-end integration testing
 * Requirements 1.1, 2.1, 4.2
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DEXTradingLayout } from '../../components/DEXTradingLayout';
import type { PriceQuote, TickData } from '../../types/tradingview';

// Mock wagmi hooks
vi.mock('wagmi', () => ({
  useChainId: () => 1,
  useAccount: () => ({ address: '0x1234567890123456789012345678901234567890' }),
  useSwitchChain: () => ({ switchChain: vi.fn() }),
}));

// Mock config
vi.mock('../../config/wagmi', () => ({
  supportedChains: [
    { id: 1, name: 'Ethereum' },
    { id: 56, name: 'BSC' },
    { id: 137, name: 'Polygon' },
  ],
}));

// Mock real-time service for testing
const mockRealTimeService = {
  subscribePriceUpdates: vi.fn(),
  unsubscribe: vi.fn(),
  isConnected: vi.fn(() => true),
  getConnectionStatus: vi.fn(() => 'connected'),
};

// Mock UDF Datafeed
const mockUDFDatafeed = {
  onReady: vi.fn((callback) => {
    setTimeout(() => callback({
      supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
      supports_marks: false,
      supports_timescale_marks: false,
      supports_time: true,
      exchanges: [{ value: 'DEX', name: 'DEX', desc: 'Decentralized Exchange' }],
    }), 100);
  }),
  resolveSymbol: vi.fn((symbolName, onResolve, onError) => {
    setTimeout(() => {
      onResolve({
        name: symbolName,
        full_name: symbolName,
        description: `${symbolName} trading pair`,
        type: 'crypto',
        session: '24x7',
        timezone: 'Etc/UTC',
        ticker: symbolName,
        exchange: 'DEX',
        minmov: 1,
        pricescale: 1000000,
        has_intraday: true,
        has_weekly_and_monthly: true,
        supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
        volume_precision: 8,
        data_status: 'streaming',
      });
    }, 50);
  }),
  getBars: vi.fn((symbolInfo, resolution, periodParams, onResult, onError) => {
    setTimeout(() => {
      const bars = generateMockBars(periodParams.from, periodParams.to, resolution);
      onResult(bars, { noData: bars.length === 0 });
    }, 200);
  }),
  subscribeBars: vi.fn(),
  unsubscribeBars: vi.fn(),
};

// Mock TradingView Chart Container with full integration simulation
let chartReadyCallback: (() => void) | null = null;
let chartErrorCallback: ((error: Error) => void) | null = null;
let chartInstanceCallback: ((instance: any) => void) | null = null;
let currentSymbol = '';
let isChartLoaded = false;

vi.mock('../../components/TradingViewChartContainer', () => ({
  TradingViewChartContainer: ({ 
    config, 
    onChartReady, 
    onError, 
    onInstanceReady,
    symbol,
    tokenIn,
    tokenOut 
  }: any) => {
    chartReadyCallback = onChartReady;
    chartErrorCallback = onError;
    chartInstanceCallback = onInstanceReady;
    currentSymbol = symbol || config.symbol;

    React.useEffect(() => {
      // Simulate chart loading process
      const loadChart = async () => {
        try {
          // Simulate library loading
          await new Promise(resolve => setTimeout(resolve, 300));
          
          // Simulate datafeed connection
          await new Promise(resolve => setTimeout(resolve, 200));
          
          // Simulate historical data loading
          await new Promise(resolve => setTimeout(resolve, 400));
          
          // Create mock chart instance
          const mockInstance = {
            setSymbol: vi.fn(async (newSymbol: string) => {
              currentSymbol = newSymbol;
              // Simulate symbol change delay
              await new Promise(resolve => setTimeout(resolve, 100));
            }),
            setTimeframe: vi.fn(),
            destroy: vi.fn(),
            resize: vi.fn(),
            updateRealTimeData: vi.fn(),
          };
          
          chartInstanceCallback?.(mockInstance);
          isChartLoaded = true;
          chartReadyCallback?.();
          
        } catch (error) {
          chartErrorCallback?.(error as Error);
        }
      };

      loadChart();
    }, [config, symbol, tokenIn, tokenOut]);

    return React.createElement('div', {
      'data-testid': 'tradingview-chart',
      'data-symbol': currentSymbol,
      'data-loaded': isChartLoaded,
      className: 'h-full bg-gray-800 rounded-lg flex items-center justify-center',
      children: [
        React.createElement('div', {
          key: 'chart-content',
          className: 'text-center',
          children: [
            React.createElement('div', {
              key: 'symbol',
              className: 'text-white text-lg mb-2',
              children: `TradingView Chart: ${currentSymbol}`
            }),
            React.createElement('div', {
              key: 'status',
              className: 'text-gray-400 text-sm',
              children: isChartLoaded ? '图表已加载' : '加载中...'
            }),
            React.createElement('div', {
              key: 'timeframe',
              className: 'text-gray-500 text-xs mt-1',
              children: `时间框架: ${config.timeframe}`
            })
          ]
        })
      ]
    });
  },
}));

// Mock TokenSearch with multiple token options
vi.mock('../../components/TokenSearch', () => ({
  TokenSearch: ({ onTokenSelect }: any) => {
    const tokens = [
      {
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        symbol: 'WETH',
        name: 'Wrapped Ethereum',
        decimals: 18,
        chainId: 1,
      },
      {
        address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
        symbol: 'WBTC',
        name: 'Wrapped Bitcoin',
        decimals: 8,
        chainId: 1,
      },
      {
        address: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
        symbol: 'DAI',
        name: 'Dai Stablecoin',
        decimals: 18,
        chainId: 1,
      },
    ];

    return React.createElement('div', {
      'data-testid': 'token-search',
      className: 'space-y-2',
      children: tokens.map((token, index) =>
        React.createElement('button', {
          key: token.address,
          onClick: () => onTokenSelect(token),
          'data-testid': `select-${token.symbol.toLowerCase()}`,
          className: 'block w-full text-left p-2 hover:bg-gray-700 rounded',
          children: `${token.symbol} - ${token.name}`
        })
      )
    });
  },
}));

// Mock services
vi.mock('../../services/UDFDatafeed', () => ({
  udfDatafeed: mockUDFDatafeed,
}));

vi.mock('../../services/RealTimeService', () => ({
  realTimeService: mockRealTimeService,
}));

// Helper function to generate mock OHLCV bars
function generateMockBars(from: number, to: number, resolution: string) {
  const bars = [];
  const interval = getIntervalFromResolution(resolution);
  const basePrice = 2500 + Math.random() * 1000;
  
  for (let time = from; time <= to; time += interval) {
    const variation = (Math.random() - 0.5) * 100;
    const open = basePrice + variation;
    const close = open + (Math.random() - 0.5) * 50;
    const high = Math.max(open, close) + Math.random() * 20;
    const low = Math.min(open, close) - Math.random() * 20;
    const volume = Math.random() * 1000000;
    
    bars.push({
      time,
      open,
      high,
      low,
      close,
      volume,
    });
  }
  
  return bars;
}

function getIntervalFromResolution(resolution: string): number {
  const intervals: Record<string, number> = {
    '1': 60,
    '5': 300,
    '15': 900,
    '60': 3600,
    '240': 14400,
    '1D': 86400,
  };
  return (intervals[resolution] || 3600) * 1000; // Convert to milliseconds
}

describe('TradingView Integration E2E Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isChartLoaded = false;
    currentSymbol = '';
    chartReadyCallback = null;
    chartErrorCallback = null;
    chartInstanceCallback = null;
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  /**
   * Test complete chart loading and display flow
   * Requirements 1.1: Chart loading and initialization
   */
  it('should complete full chart loading and display flow', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Initial state - no token selected
      expect(screen.getByText('选择代币开始交易')).toBeInTheDocument();
      expect(screen.getByText('选择代币')).toBeInTheDocument();

      // Step 1: Open token search
      fireEvent.click(screen.getByText('选择代币'));
      
      await waitFor(() => {
        expect(screen.getByTestId('token-search')).toBeInTheDocument();
      });

      // Step 2: Select WETH token
      fireEvent.click(screen.getByTestId('select-weth'));

      // Step 3: Wait for chart to appear and start loading
      await waitFor(() => {
        expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
      }, { timeout: 2000 });

      // Step 4: Verify chart loading process
      expect(screen.getByText('加载中...')).toBeInTheDocument();

      // Step 5: Wait for chart to fully load
      await waitFor(() => {
        expect(screen.getByText('图表已加载')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Step 6: Verify chart displays correct symbol
      expect(screen.getByText('TradingView Chart: WETH/USDC')).toBeInTheDocument();

      // Step 7: Verify price stats are displayed
      await waitFor(() => {
        const priceDisplay = screen.queryByText(/^\$\d+\.\d+$/);
        expect(priceDisplay).toBeInTheDocument();
      });

      // Step 8: Verify chart configuration
      expect(screen.getByText('时间框架: 1h')).toBeInTheDocument();

      // Step 9: Verify token info in right panel
      expect(screen.getByText('WETH')).toBeInTheDocument();
      expect(screen.getByText('Wrapped Ethereum')).toBeInTheDocument();

      // Step 10: Verify UDF datafeed was called
      expect(mockUDFDatafeed.onReady).toHaveBeenCalled();
      expect(mockUDFDatafeed.resolveSymbol).toHaveBeenCalledWith(
        'WETH/USDC',
        expect.any(Function),
        expect.any(Function)
      );
      expect(mockUDFDatafeed.getBars).toHaveBeenCalled();

    } finally {
      unmount();
    }
  });

  /**
   * Test real-time data updates
   * Requirements 4.2: Real-time data updates
   */
  it('should handle real-time data updates correctly', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Setup: Load chart with token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-weth'));

      await waitFor(() => {
        expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
      });

      await waitFor(() => {
        expect(screen.getByText('图表已加载')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Verify real-time subscription was set up
      expect(mockRealTimeService.subscribePriceUpdates).toHaveBeenCalled();

      // Simulate real-time price update
      const mockPriceUpdate: PriceQuote = {
        price: BigInt(2750000000), // $2750 with 6 decimals
        decimals: 6,
        timestamp: Date.now(),
        confidence: 0.95,
        sources: [
          {
            name: 'uniswap-v3',
            price: BigInt(2750000000),
            liquidity: BigInt(5000000),
            weight: 0.6,
          },
          {
            name: 'sushiswap',
            price: BigInt(2748000000),
            liquidity: BigInt(3000000),
            weight: 0.4,
          },
        ],
      };

      // Get the subscription callback
      const subscriptionCall = mockRealTimeService.subscribePriceUpdates.mock.calls[0];
      const priceUpdateCallback = subscriptionCall[2];

      // Trigger price update
      act(() => {
        priceUpdateCallback(mockPriceUpdate);
      });

      // Verify price display updates
      await waitFor(() => {
        const priceElements = screen.getAllByText(/^\$\d+\.\d+$/);
        expect(priceElements.length).toBeGreaterThan(0);
      });

      // Verify real-time indicator
      expect(screen.getByText('实时')).toBeInTheDocument();

    } finally {
      unmount();
    }
  });

  /**
   * Test multiple trading pair switching
   * Requirements 2.1: Multiple trading pairs support
   */
  it('should handle multiple trading pair switching correctly', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Test switching between different tokens
      const tokens = ['weth', 'wbtc', 'dai'];
      const expectedSymbols = ['WETH/USDC', 'WBTC/USDC', 'DAI/USDC'];

      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const expectedSymbol = expectedSymbols[i];

        // Select token
        fireEvent.click(screen.getByText('选择代币'));
        
        await waitFor(() => {
          expect(screen.getByTestId('token-search')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId(`select-${token}`));

        // Wait for chart to load with new symbol
        await waitFor(() => {
          expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
        });

        await waitFor(() => {
          expect(screen.getByText('图表已加载')).toBeInTheDocument();
        }, { timeout: 3000 });

        // Verify correct symbol is displayed
        expect(screen.getByText(`TradingView Chart: ${expectedSymbol}`)).toBeInTheDocument();

        // Verify symbol resolution was called for new symbol
        expect(mockUDFDatafeed.resolveSymbol).toHaveBeenCalledWith(
          expectedSymbol,
          expect.any(Function),
          expect.any(Function)
        );

        // Verify new historical data was requested
        expect(mockUDFDatafeed.getBars).toHaveBeenCalled();

        // Small delay between switches
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      // Verify all symbols were processed
      expect(mockUDFDatafeed.resolveSymbol).toHaveBeenCalledTimes(tokens.length);

    } finally {
      unmount();
    }
  });

  /**
   * Test timeframe switching
   * Requirements 1.2: Multiple timeframe support
   */
  it('should handle timeframe switching correctly', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Setup: Load chart with token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-weth'));

      await waitFor(() => {
        expect(screen.getByText('图表已加载')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Test different timeframes
      const timeframes = ['5M', '15M', '4H', '1D'];
      
      for (const timeframe of timeframes) {
        // Click timeframe button
        const timeframeButton = screen.getByText(timeframe);
        fireEvent.click(timeframeButton);

        // Verify timeframe is selected (active state)
        expect(timeframeButton).toHaveClass('bg-blue-600');

        // Verify chart shows new timeframe
        await waitFor(() => {
          expect(screen.getByText(`时间框架: ${timeframe.toLowerCase()}`)).toBeInTheDocument();
        });

        // Verify new historical data was requested for the timeframe
        expect(mockUDFDatafeed.getBars).toHaveBeenCalled();

        // Small delay between switches
        await new Promise(resolve => setTimeout(resolve, 50));
      }

    } finally {
      unmount();
    }
  });

  /**
   * Test network switching integration
   * Requirements 2.1: Multi-chain support
   */
  it('should handle network switching correctly', async () => {
    const mockSwitchChain = vi.fn();
    
    // Mock the switch chain function
    vi.mocked(vi.importMock('wagmi')).useSwitchChain.mockReturnValue({
      switchChain: mockSwitchChain,
    });

    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Setup: Load chart with token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-weth'));

      await waitFor(() => {
        expect(screen.getByText('图表已加载')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Open network menu
      fireEvent.click(screen.getByText('Ethereum'));

      await waitFor(() => {
        expect(screen.getByText('选择网络')).toBeInTheDocument();
      });

      // Switch to BSC
      fireEvent.click(screen.getByText('BSC'));

      // Verify switch chain was called
      expect(mockSwitchChain).toHaveBeenCalledWith({ chainId: 56 });

    } finally {
      unmount();
    }
  });

  /**
   * Test error recovery and fallback
   * Requirements 8.1, 8.2: Error handling
   */
  it('should handle errors and provide fallback gracefully', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Setup: Load chart with token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-weth'));

      await waitFor(() => {
        expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
      });

      // Simulate chart error
      act(() => {
        chartErrorCallback?.(new Error('TradingView library not loaded'));
      });

      // Should show fallback chart
      await waitFor(() => {
        expect(screen.getByTestId('fallback-chart')).toBeInTheDocument();
      });

      // Should show error message
      expect(screen.getByText('图表加载失败')).toBeInTheDocument();

      // Should provide retry option
      expect(screen.getByText(/重试/)).toBeInTheDocument();

      // Test retry functionality
      fireEvent.click(screen.getByText(/重试/));

      // Should show loading state
      await waitFor(() => {
        expect(screen.getByText('加载图表中...')).toBeInTheDocument();
      });

    } finally {
      unmount();
    }
  });

  /**
   * Test complete user workflow
   * Integration test covering the full user journey
   */
  it('should support complete user trading workflow', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Step 1: User arrives at DEX interface
      expect(screen.getByText('选择代币开始交易')).toBeInTheDocument();

      // Step 2: User selects a token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-weth'));

      // Step 3: Chart loads and displays
      await waitFor(() => {
        expect(screen.getByText('图表已加载')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Step 4: User sees price information
      await waitFor(() => {
        const priceDisplay = screen.queryByText(/^\$\d+\.\d+$/);
        expect(priceDisplay).toBeInTheDocument();
      });

      // Step 5: User changes timeframe
      fireEvent.click(screen.getByText('4H'));
      expect(screen.getByText('时间框架: 4h')).toBeInTheDocument();

      // Step 6: User switches to different token
      fireEvent.click(screen.getByText('选择代币'));
      fireEvent.click(screen.getByTestId('select-wbtc'));

      await waitFor(() => {
        expect(screen.getByText('TradingView Chart: WBTC/USDC')).toBeInTheDocument();
      });

      // Step 7: User sees updated price information
      expect(screen.getByText('WBTC')).toBeInTheDocument();
      expect(screen.getByText('Wrapped Bitcoin')).toBeInTheDocument();

      // Step 8: User can access trading panel
      expect(screen.getByText('快速交易')).toBeInTheDocument();
      expect(screen.getByText('买入')).toBeInTheDocument();

      // Step 9: User can see real-time trading history
      expect(screen.getByText('实时交易')).toBeInTheDocument();

      // Verify all major components are working together
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
      expect(screen.getByText('价格源')).toBeInTheDocument(); // Price source attribution
      expect(screen.getByText('实时')).toBeInTheDocument(); // Real-time indicator

    } finally {
      unmount();
    }
  });
});