/**
 * Property 5: Price Update Latency Tests
 * 
 * Validates that price updates are delivered to the chart within sub-second latency
 * Task 12.3: Write latency performance property tests
 * Requirements 2.4: Price update latency < 1000ms
 */

import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DEXTradingLayout } from '../DEXTradingLayout';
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
  ],
}));

// Mock real-time service with latency tracking
const mockRealTimeService = {
  subscribePriceUpdates: vi.fn(),
  unsubscribe: vi.fn(),
  isConnected: vi.fn(() => true),
  getConnectionStatus: vi.fn(() => 'connected'),
};

// Mock TradingView Chart Container with latency measurement
let chartUpdateCallback: ((data: TickData) => void) | null = null;
let chartUpdateTimestamps: number[] = [];

vi.mock('../TradingViewChartContainer', () => ({
  TradingViewChartContainer: ({ onChartReady, onInstanceReady }: any) => {
    React.useEffect(() => {
      const mockInstance = {
        updateRealTimeData: vi.fn((tickData: TickData) => {
          // Record when chart receives the update
          chartUpdateTimestamps.push(Date.now());
          chartUpdateCallback?.(tickData);
        }),
        setSymbol: vi.fn(),
        destroy: vi.fn(),
      };
      
      onInstanceReady?.(mockInstance);
      onChartReady?.();
    }, []);

    return React.createElement('div', {
      'data-testid': 'tradingview-chart',
      children: 'TradingView Chart'
    });
  },
}));

// Mock other components
vi.mock('../TokenSearch', () => ({
  TokenSearch: ({ onTokenSelect }: any) => {
    const mockToken = {
      address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      symbol: 'WETH',
      name: 'Wrapped Ethereum',
      decimals: 18,
      chainId: 1,
    };

    React.useEffect(() => {
      onTokenSelect(mockToken);
    }, []);

    return React.createElement('div', { 'data-testid': 'token-search' });
  },
}));

vi.mock('../FallbackChart', () => ({
  FallbackChart: () => React.createElement('div', { 'data-testid': 'fallback-chart' }),
}));

vi.mock('../PriceSourceAttribution', () => ({
  PriceSourceAttribution: () => React.createElement('div', { 'data-testid': 'price-source' }),
  usePriceSourceAttribution: () => ({
    priceQuote: null,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock('../DataFreshnessMonitor', () => ({
  DataFreshnessMonitor: () => React.createElement('div', { 'data-testid': 'freshness-monitor' }),
  OverallFreshnessIndicator: () => React.createElement('div', { 'data-testid': 'freshness-indicator' }),
}));

// Mock services
vi.mock('../../services/RealTimeService', () => ({
  realTimeService: mockRealTimeService,
}));

describe('Property 5: Price Update Latency', () => {
  let priceUpdateCallback: ((quote: PriceQuote) => void) | null = null;
  let sourceTimestamps: number[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    chartUpdateTimestamps = [];
    sourceTimestamps = [];
    priceUpdateCallback = null;
    chartUpdateCallback = null;

    // Setup real-time service mock to capture callback
    mockRealTimeService.subscribePriceUpdates.mockImplementation((tokenIn, tokenOut, callback) => {
      priceUpdateCallback = callback;
      return vi.fn(); // unsubscribe function
    });
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  /**
   * Property 5: Price Update Latency
   * For any active trading pair, price updates SHALL be delivered to the chart 
   * within sub-second latency (< 1000ms from source to display)
   */
  it('should deliver price updates to chart within 1000ms latency', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      // Wait for component to initialize and subscribe to price updates
      await waitFor(() => {
        expect(mockRealTimeService.subscribePriceUpdates).toHaveBeenCalled();
        expect(priceUpdateCallback).toBeTruthy();
      });

      // Test multiple price updates with latency measurement
      const testUpdates = 10;
      const latencies: number[] = [];

      for (let i = 0; i < testUpdates; i++) {
        const sourceTimestamp = Date.now();
        sourceTimestamps.push(sourceTimestamp);

        const mockPriceUpdate: PriceQuote = {
          price: BigInt(2500000000 + i * 1000000), // Varying prices
          decimals: 6,
          timestamp: sourceTimestamp,
          confidence: 0.95,
          sources: [
            {
              name: 'uniswap-v3',
              price: BigInt(2500000000 + i * 1000000),
              liquidity: BigInt(5000000),
              weight: 0.6,
            },
          ],
        };

        // Trigger price update
        act(() => {
          priceUpdateCallback!(mockPriceUpdate);
        });

        // Wait for chart to receive the update
        await waitFor(() => {
          expect(chartUpdateTimestamps.length).toBe(i + 1);
        }, { timeout: 2000 });

        // Calculate latency
        const chartTimestamp = chartUpdateTimestamps[i];
        const latency = chartTimestamp - sourceTimestamp;
        latencies.push(latency);

        // Small delay between updates to avoid overwhelming
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      // Verify all latencies are under 1000ms
      latencies.forEach((latency, index) => {
        expect(latency).toBeLessThan(1000);
        console.log(`Update ${index + 1}: ${latency}ms latency`);
      });

      // Calculate statistics
      const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
      const maxLatency = Math.max(...latencies);
      const minLatency = Math.min(...latencies);

      console.log(`Latency Statistics:
        Average: ${avgLatency.toFixed(2)}ms
        Maximum: ${maxLatency}ms
        Minimum: ${minLatency}ms
        All under 1000ms: ${latencies.every(lat => lat < 1000)}`);

      // Property validation
      expect(avgLatency).toBeLessThan(1000);
      expect(maxLatency).toBeLessThan(1000);
      expect(latencies.every(lat => lat < 1000)).toBe(true);

    } finally {
      unmount();
    }
  });

  /**
   * Test latency under high-frequency updates
   */
  it('should maintain low latency under high-frequency price updates', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      await waitFor(() => {
        expect(priceUpdateCallback).toBeTruthy();
      });

      // Simulate high-frequency updates (every 100ms for 2 seconds)
      const updateInterval = 100;
      const testDuration = 2000;
      const expectedUpdates = testDuration / updateInterval;
      const latencies: number[] = [];

      const startTime = Date.now();
      let updateCount = 0;

      const highFrequencyTest = setInterval(() => {
        if (Date.now() - startTime >= testDuration) {
          clearInterval(highFrequencyTest);
          return;
        }

        const sourceTimestamp = Date.now();
        sourceTimestamps.push(sourceTimestamp);

        const mockPriceUpdate: PriceQuote = {
          price: BigInt(2500000000 + updateCount * 100000),
          decimals: 6,
          timestamp: sourceTimestamp,
          confidence: 0.95,
          sources: [
            {
              name: 'uniswap-v3',
              price: BigInt(2500000000 + updateCount * 100000),
              liquidity: BigInt(5000000),
              weight: 1.0,
            },
          ],
        };

        act(() => {
          priceUpdateCallback!(mockPriceUpdate);
        });

        updateCount++;
      }, updateInterval);

      // Wait for all updates to complete
      await waitFor(() => {
        expect(chartUpdateTimestamps.length).toBeGreaterThanOrEqual(expectedUpdates * 0.8); // Allow 20% tolerance
      }, { timeout: testDuration + 2000 });

      // Calculate latencies for received updates
      for (let i = 0; i < Math.min(sourceTimestamps.length, chartUpdateTimestamps.length); i++) {
        const latency = chartUpdateTimestamps[i] - sourceTimestamps[i];
        latencies.push(latency);
      }

      // Verify latencies under high frequency
      const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
      const maxLatency = Math.max(...latencies);
      const p95Latency = latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)];

      console.log(`High-Frequency Latency Statistics:
        Updates processed: ${latencies.length}
        Average latency: ${avgLatency.toFixed(2)}ms
        Maximum latency: ${maxLatency}ms
        95th percentile: ${p95Latency}ms`);

      // Property validation - even under high frequency, latency should remain low
      expect(avgLatency).toBeLessThan(1000);
      expect(p95Latency).toBeLessThan(1000);
      expect(latencies.filter(lat => lat >= 1000).length).toBe(0);

    } finally {
      unmount();
    }
  });

  /**
   * Test latency consistency across different price ranges
   */
  it('should maintain consistent latency across different price ranges', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      await waitFor(() => {
        expect(priceUpdateCallback).toBeTruthy();
      });

      // Test different price ranges
      const priceRanges = [
        { name: 'Low ($0.01)', base: 10000 }, // $0.01 with 6 decimals
        { name: 'Medium ($100)', base: 100000000 }, // $100 with 6 decimals
        { name: 'High ($10,000)', base: 10000000000 }, // $10,000 with 6 decimals
        { name: 'Very High ($100,000)', base: 100000000000 }, // $100,000 with 6 decimals
      ];

      const latenciesByRange: Record<string, number[]> = {};

      for (const range of priceRanges) {
        latenciesByRange[range.name] = [];

        // Test 5 updates per price range
        for (let i = 0; i < 5; i++) {
          const sourceTimestamp = Date.now();
          const priceVariation = Math.floor((Math.random() - 0.5) * range.base * 0.1); // ±10% variation

          const mockPriceUpdate: PriceQuote = {
            price: BigInt(range.base + priceVariation),
            decimals: 6,
            timestamp: sourceTimestamp,
            confidence: 0.95,
            sources: [
              {
                name: 'uniswap-v3',
                price: BigInt(range.base + priceVariation),
                liquidity: BigInt(5000000),
                weight: 1.0,
              },
            ],
          };

          const initialUpdateCount = chartUpdateTimestamps.length;

          act(() => {
            priceUpdateCallback!(mockPriceUpdate);
          });

          // Wait for this specific update
          await waitFor(() => {
            expect(chartUpdateTimestamps.length).toBe(initialUpdateCount + 1);
          }, { timeout: 2000 });

          const latency = chartUpdateTimestamps[chartUpdateTimestamps.length - 1] - sourceTimestamp;
          latenciesByRange[range.name].push(latency);

          // Small delay between updates
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      // Analyze latency consistency across price ranges
      for (const [rangeName, latencies] of Object.entries(latenciesByRange)) {
        const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
        const maxLatency = Math.max(...latencies);

        console.log(`${rangeName} - Avg: ${avgLatency.toFixed(2)}ms, Max: ${maxLatency}ms`);

        // Verify latency is consistent regardless of price range
        expect(avgLatency).toBeLessThan(1000);
        expect(maxLatency).toBeLessThan(1000);
        expect(latencies.every(lat => lat < 1000)).toBe(true);
      }

      // Verify latency variance across ranges is reasonable
      const allAvgLatencies = Object.values(latenciesByRange).map(latencies =>
        latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length
      );
      
      const latencyVariance = Math.max(...allAvgLatencies) - Math.min(...allAvgLatencies);
      expect(latencyVariance).toBeLessThan(500); // Variance should be less than 500ms

    } finally {
      unmount();
    }
  });

  /**
   * Test latency during network stress conditions
   */
  it('should maintain acceptable latency during simulated network stress', async () => {
    const { unmount } = render(<DEXTradingLayout />);

    try {
      await waitFor(() => {
        expect(priceUpdateCallback).toBeTruthy();
      });

      // Simulate network stress by adding artificial delays
      const originalCallback = priceUpdateCallback;
      let stressedCallback: ((quote: PriceQuote) => void) | null = null;

      stressedCallback = (quote: PriceQuote) => {
        // Add random network delay (0-200ms)
        const networkDelay = Math.random() * 200;
        setTimeout(() => {
          originalCallback!(quote);
        }, networkDelay);
      };

      // Replace callback with stressed version
      priceUpdateCallback = stressedCallback;

      const latencies: number[] = [];
      const testUpdates = 8;

      for (let i = 0; i < testUpdates; i++) {
        const sourceTimestamp = Date.now();

        const mockPriceUpdate: PriceQuote = {
          price: BigInt(2500000000 + i * 1000000),
          decimals: 6,
          timestamp: sourceTimestamp,
          confidence: 0.95,
          sources: [
            {
              name: 'uniswap-v3',
              price: BigInt(2500000000 + i * 1000000),
              liquidity: BigInt(5000000),
              weight: 1.0,
            },
          ],
        };

        const initialUpdateCount = chartUpdateTimestamps.length;

        act(() => {
          stressedCallback!(mockPriceUpdate);
        });

        // Wait for update with longer timeout due to network stress
        await waitFor(() => {
          expect(chartUpdateTimestamps.length).toBe(initialUpdateCount + 1);
        }, { timeout: 3000 });

        const latency = chartUpdateTimestamps[chartUpdateTimestamps.length - 1] - sourceTimestamp;
        latencies.push(latency);

        await new Promise(resolve => setTimeout(resolve, 150));
      }

      // Under network stress, latency should still be reasonable
      const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
      const maxLatency = Math.max(...latencies);

      console.log(`Network Stress Test:
        Average latency: ${avgLatency.toFixed(2)}ms
        Maximum latency: ${maxLatency}ms`);

      // Even under stress, should maintain sub-second latency
      expect(avgLatency).toBeLessThan(1000);
      expect(maxLatency).toBeLessThan(1500); // Allow slightly higher max under stress
      expect(latencies.filter(lat => lat >= 2000).length).toBe(0); // No updates over 2s

    } finally {
      unmount();
    }
  });
});