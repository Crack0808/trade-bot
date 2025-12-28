/**
 * Basic Components Integration Test
 * 
 * 检查点 - 基础组件验证
 * 确保TradingView图表、Symbol Resolver和主题配置正常工作
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { TradingViewChartContainer } from '../../components/TradingViewChartContainer';
import { symbolResolver } from '../../services/SymbolResolver';
import { tokenCache } from '../../services/TokenCache';
import type { ChartConfig, TokenInfo } from '../../types/tradingview';

// Mock TradingView library
const mockTradingViewWidget = {
  onChartReady: vi.fn(),
  setSymbol: vi.fn(),
  setResolution: vi.fn(),
  applyOverrides: vi.fn(),
  remove: vi.fn(),
};

vi.mock('../../utils/tradingViewLoader', () => ({
  loadTradingViewLibrary: vi.fn(() => Promise.resolve({
    widget: vi.fn(() => mockTradingViewWidget),
  })),
}));

// Mock fetch for token lists
global.fetch = vi.fn();

describe('Basic Components Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenCache.clear();
  });

  afterEach(() => {
    tokenCache.clear();
  });

  describe('TradingView Chart Loading and Display', () => {
    it('should load and display TradingView chart successfully', async () => {
      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      render(<TradingViewChartContainer config={chartConfig} />);

      // Should show loading state initially
      expect(screen.getByText(/loading/i)).toBeInTheDocument();

      // Wait for chart to load
      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      }, { timeout: 5000 });

      // Verify TradingView widget was created
      expect(mockTradingViewWidget.onChartReady).toHaveBeenCalled();
    });

    it('should handle chart configuration changes', async () => {
      const initialConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      const { rerender } = render(<TradingViewChartContainer config={initialConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Change symbol
      const updatedConfig: ChartConfig = {
        ...initialConfig,
        symbol: 'BTC/USDT',
      };

      rerender(<TradingViewChartContainer config={updatedConfig} />);

      // Should update the chart symbol
      await waitFor(() => {
        expect(mockTradingViewWidget.setSymbol).toHaveBeenCalledWith('BTC/USDT');
      });
    });

    it('should apply dark theme correctly', async () => {
      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      render(<TradingViewChartContainer config={chartConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Verify dark theme overrides were applied
      expect(mockTradingViewWidget.applyOverrides).toHaveBeenCalledWith(
        expect.objectContaining({
          'paneProperties.background': '#1f2937',
          'paneProperties.vertGridProperties.color': '#374151',
          'paneProperties.horzGridProperties.color': '#374151',
        })
      );
    });

    it('should handle chart cleanup on unmount', async () => {
      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      const { unmount } = render(<TradingViewChartContainer config={chartConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      unmount();

      // Should cleanup TradingView widget
      expect(mockTradingViewWidget.remove).toHaveBeenCalled();
    });
  });

  describe('Symbol Resolver Integration', () => {
    it('should resolve known tokens correctly', async () => {
      const mockTokens: TokenInfo[] = [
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

      // Mock token list response
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Integration Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // Test WETH resolution
      const wethToken = await symbolResolver.resolveToken(
        '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        1
      );

      expect(wethToken).toEqual(expect.objectContaining({
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      }));

      // Test USDC resolution
      const usdcToken = await symbolResolver.resolveToken(
        '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
        1
      );

      expect(usdcToken).toEqual(expect.objectContaining({
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      }));
    });

    it('should handle unknown tokens gracefully', async () => {
      const unknownAddress = '0x9999999999999999999999999999999999999999';

      // Mock empty token list
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Empty List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [],
          keywords: [],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      const unknownToken = await symbolResolver.resolveToken(unknownAddress, 1);

      expect(unknownToken).toEqual(expect.objectContaining({
        address: unknownAddress.toLowerCase(),
        symbol: expect.stringContaining('TOKEN_'),
        name: expect.stringContaining('Unknown Token'),
        decimals: 18,
        chainId: 1,
        verified: false,
        tags: ['unknown'],
      }));
    });

    it('should format trading pairs correctly', async () => {
      const mockTokens: TokenInfo[] = [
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

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      const wethToken = await symbolResolver.resolveToken(mockTokens[0].address, 1);
      const usdcToken = await symbolResolver.resolveToken(mockTokens[1].address, 1);

      const tradingPair = symbolResolver.formatTradingPair(wethToken, usdcToken);
      expect(tradingPair).toBe('WETH/USDC');
    });

    it('should use cache for repeated resolutions', async () => {
      const testAddress = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [{
            address: testAddress,
            symbol: 'WETH',
            name: 'Wrapped Ether',
            decimals: 18,
            chainId: 1,
            verified: true,
          }],
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // First resolution
      const token1 = await symbolResolver.resolveToken(testAddress, 1);
      expect(token1.symbol).toBe('WETH');

      // Clear fetch mock to ensure cache is used
      vi.mocked(fetch).mockClear();

      // Second resolution should use cache
      const token2 = await symbolResolver.resolveToken(testAddress, 1);
      expect(token2.symbol).toBe('WETH');
      expect(token2).toEqual(token1);

      // Should not have made additional fetch calls
      expect(fetch).not.toHaveBeenCalled();

      // Verify cache statistics
      const stats = symbolResolver.getCacheStats();
      expect(stats.hits).toBeGreaterThan(0);
      expect(stats.totalRequests).toBeGreaterThan(0);
    });
  });

  describe('Theme Configuration and UI Integration', () => {
    it('should apply consistent dark theme across components', async () => {
      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      const { container } = render(<TradingViewChartContainer config={chartConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Check if dark theme classes are applied
      const chartContainer = container.querySelector('[data-testid="chart-container"]');
      expect(chartContainer).toHaveClass('bg-gray-800');

      // Verify TradingView theme overrides
      expect(mockTradingViewWidget.applyOverrides).toHaveBeenCalledWith(
        expect.objectContaining({
          'paneProperties.background': '#1f2937',
          'scalesProperties.textColor': '#f9fafb',
        })
      );
    });

    it('should handle responsive design correctly', async () => {
      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      const { container } = render(
        <div style={{ width: '800px', height: '600px' }}>
          <TradingViewChartContainer config={chartConfig} />
        </div>
      );

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Chart should adapt to container size
      const chartContainer = container.querySelector('[data-testid="chart-container"]');
      expect(chartContainer).toHaveStyle({ width: '100%', height: '100%' });
    });

    it('should integrate with Symbol Resolver for chart symbols', async () => {
      const mockTokens: TokenInfo[] = [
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

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // Resolve tokens first
      const wethToken = await symbolResolver.resolveToken(mockTokens[0].address, 1);
      const usdcToken = await symbolResolver.resolveToken(mockTokens[1].address, 1);
      const tradingPair = symbolResolver.formatTradingPair(wethToken, usdcToken);

      // Use resolved trading pair in chart
      const chartConfig: ChartConfig = {
        symbol: tradingPair,
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      render(<TradingViewChartContainer config={chartConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Verify chart was initialized with correct symbol
      expect(mockTradingViewWidget.setSymbol).toHaveBeenCalledWith('WETH/USDC');
    });
  });

  describe('Error Handling and Resilience', () => {
    it('should handle TradingView loading failures gracefully', async () => {
      // Mock TradingView loading failure
      const { loadTradingViewLibrary } = await import('../../utils/tradingViewLoader');
      vi.mocked(loadTradingViewLibrary).mockRejectedValueOnce(new Error('Failed to load TradingView'));

      const chartConfig: ChartConfig = {
        symbol: 'WETH/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      render(<TradingViewChartContainer config={chartConfig} />);

      // Should show error state
      await waitFor(() => {
        expect(screen.getByText(/error loading chart/i)).toBeInTheDocument();
      });
    });

    it('should handle Symbol Resolver network failures', async () => {
      const testAddress = '0x1234567890123456789012345678901234567890';

      // Mock network failure
      vi.mocked(fetch).mockRejectedValue(new Error('Network error'));

      const result = await symbolResolver.resolveToken(testAddress, 1);

      // Should return fallback token info
      expect(result).toEqual(expect.objectContaining({
        address: testAddress.toLowerCase(),
        symbol: expect.stringContaining('TOKEN_'),
        name: expect.stringContaining('Unknown Token'),
        verified: false,
        tags: ['error'],
      }));
    });

    it('should maintain functionality with partial failures', async () => {
      // Test that chart can still work even if some token resolutions fail
      const chartConfig: ChartConfig = {
        symbol: 'UNKNOWN/USDC',
        timeframe: '1h',
        theme: 'dark',
        features: {
          indicators: true,
          drawingTools: true,
          orderBook: false,
          tradeHistory: false,
          alerts: false,
          publishing: false,
        },
      };

      render(<TradingViewChartContainer config={chartConfig} />);

      await waitFor(() => {
        expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
      });

      // Chart should still initialize even with unknown symbol
      expect(mockTradingViewWidget.onChartReady).toHaveBeenCalled();
    });
  });

  describe('Performance and Optimization', () => {
    it('should demonstrate cache efficiency', async () => {
      const addresses = [
        '0x1111111111111111111111111111111111111111',
        '0x2222222222222222222222222222222222222222',
        '0x3333333333333333333333333333333333333333',
      ];

      const mockTokens: TokenInfo[] = addresses.map((address, index) => ({
        address,
        symbol: `TOKEN${index + 1}`,
        name: `Test Token ${index + 1}`,
        decimals: 18,
        chainId: 1,
        verified: true,
      }));

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Performance Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: mockTokens,
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // First batch - should hit network
      const startTime = Date.now();
      const batch1 = await Promise.all(
        addresses.map(addr => symbolResolver.resolveToken(addr, 1))
      );
      const firstBatchTime = Date.now() - startTime;

      expect(batch1).toHaveLength(3);

      // Clear fetch mock
      vi.mocked(fetch).mockClear();

      // Second batch - should use cache
      const cacheStartTime = Date.now();
      const batch2 = await Promise.all(
        addresses.map(addr => symbolResolver.resolveToken(addr, 1))
      );
      const cacheBatchTime = Date.now() - cacheStartTime;

      expect(batch2).toHaveLength(3);
      expect(batch2).toEqual(batch1);

      // Should not have made additional network calls
      expect(fetch).not.toHaveBeenCalled();

      // Cache should be significantly faster
      expect(cacheBatchTime).toBeLessThan(firstBatchTime);

      // Verify cache statistics
      const stats = symbolResolver.getCacheStats();
      expect(stats.hitRate).toBeGreaterThan(0.5); // At least 50% hit rate
    });

    it('should handle concurrent requests efficiently', async () => {
      const testAddress = '0x1234567890123456789012345678901234567890';

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          name: 'Concurrent Test List',
          version: { major: 1, minor: 0, patch: 0 },
          tokens: [{
            address: testAddress,
            symbol: 'CONCURRENT',
            name: 'Concurrent Test Token',
            decimals: 18,
            chainId: 1,
            verified: true,
          }],
          keywords: ['test'],
          logoURI: '',
          timestamp: new Date().toISOString(),
        }),
      } as Response);

      // Make multiple concurrent requests for the same token
      const promises = Array(10).fill(null).map(() => 
        symbolResolver.resolveToken(testAddress, 1)
      );

      const results = await Promise.all(promises);

      // All results should be identical
      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result.symbol).toBe('CONCURRENT');
      });

      // Should have made minimal network requests due to caching
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
});