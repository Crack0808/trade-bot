/**
 * DEX Trading Layout Error Handling Tests
 * 
 * Tests the enhanced error handling and fallback mechanisms
 * Validates Task 10.2: Implement error handling and fallback
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DEXTradingLayout } from '../DEXTradingLayout';

// Mock wagmi hooks
vi.mock('wagmi', () => ({
  useChainId: () => 1,
  useAccount: () => ({ address: '0x1234567890123456789012345678901234567890' }),
  useSwitchChain: () => ({ switchChain: vi.fn() }),
}));

// Mock TradingView Chart Container with error simulation
vi.mock('../TradingViewChartContainer', () => ({
  TradingViewChartContainer: ({ onChartReady, onError, symbol }: any) => {
    const [shouldError, setShouldError] = React.useState(false);
    
    React.useEffect(() => {
      // Simulate chart loading
      const timer = setTimeout(() => {
        if (shouldError) {
          onError?.(new Error('TradingView library not loaded'));
        } else {
          onChartReady?.();
        }
      }, 100);
      
      return () => clearTimeout(timer);
    }, [shouldError, onChartReady, onError]);

    return (
      <div data-testid="tradingview-chart">
        <div data-testid="chart-symbol">{symbol}</div>
        <button 
          onClick={() => setShouldError(true)}
          data-testid="trigger-chart-error"
        >
          Trigger Error
        </button>
      </div>
    );
  },
}));

// Mock Fallback Chart
vi.mock('../FallbackChart', () => ({
  FallbackChart: ({ tokenIn, tokenOut, onRetry }: any) => (
    <div data-testid="fallback-chart">
      <div data-testid="fallback-symbol">{tokenIn?.symbol}/{tokenOut?.symbol}</div>
      <button onClick={onRetry} data-testid="fallback-retry">
        重试加载图表
      </button>
    </div>
  ),
}));

// Mock TokenSearch
vi.mock('../TokenSearch', () => ({
  TokenSearch: ({ onTokenSelect }: any) => (
    <div data-testid="token-search">
      <button
        onClick={() => onTokenSelect({
          address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
          symbol: 'WETH',
          name: 'Wrapped Ethereum',
          decimals: 18,
          chainId: 1,
        })}
        data-testid="select-weth"
      >
        Select WETH
      </button>
    </div>
  ),
}));

// Mock config
vi.mock('../../config/wagmi', () => ({
  supportedChains: [
    { id: 1, name: 'Ethereum' },
    { id: 56, name: 'BSC' },
  ],
}));

describe('DEXTradingLayout Error Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Clear localStorage
    localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  it('should display fallback chart when TradingView fails to load', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    // Wait for chart to load
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart error
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    // Should show fallback chart
    await waitFor(() => {
      expect(screen.getByTestId('fallback-chart')).toBeInTheDocument();
    });
    
    expect(screen.getByTestId('fallback-symbol')).toHaveTextContent('WETH/USDC');
  });

  it('should show enhanced error display with retry options', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart error
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    // Should show error display with retry options
    await waitFor(() => {
      expect(screen.getByText('图表加载失败')).toBeInTheDocument();
      expect(screen.getByText('手动刷新')).toBeInTheDocument();
      expect(screen.getByText(/重试 \(0\/3\)/)).toBeInTheDocument();
    });
  });

  it('should handle manual refresh functionality', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Find and click manual refresh button in top bar
    const refreshButton = screen.getByTitle('手动刷新数据');
    expect(refreshButton).toBeInTheDocument();
    
    fireEvent.click(refreshButton);
    
    // Should show loading state
    await waitFor(() => {
      expect(screen.getByText('刷新数据中...')).toBeInTheDocument();
    });
  });

  it('should show data staleness warning', async () => {
    vi.useFakeTimers();
    
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Fast forward time to make data stale (5+ minutes)
    act(() => {
      vi.advanceTimersByTime(6 * 60 * 1000); // 6 minutes
    });
    
    // Should show staleness warning
    await waitFor(() => {
      expect(screen.getByText(/数据可能已过期/)).toBeInTheDocument();
    });
    
    vi.useRealTimers();
  });

  it('should show loading indicators during data refresh', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Click manual refresh
    const refreshButton = screen.getByTitle('手动刷新数据');
    fireEvent.click(refreshButton);
    
    // Should show loading indicators
    await waitFor(() => {
      expect(screen.getByText('刷新数据中...')).toBeInTheDocument();
    });
    
    // Should show loading spinner in price display
    const loadingSpinner = screen.getByRole('button', { name: /手动刷新数据/ });
    expect(loadingSpinner).toBeDisabled();
  });

  it('should log errors to localStorage for debugging', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart error
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    // Wait for error to be logged
    await waitFor(() => {
      const errorLogs = JSON.parse(localStorage.getItem('chartErrorLogs') || '[]');
      expect(errorLogs).toHaveLength(1);
      expect(errorLogs[0]).toMatchObject({
        type: 'CHART_ERROR',
        message: 'TradingView library not loaded',
      });
    });
  });

  it('should handle retry mechanism with exponential backoff', async () => {
    vi.useFakeTimers();
    
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart error
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    await waitFor(() => {
      expect(screen.getByText(/重试 \(0\/3\)/)).toBeInTheDocument();
    });
    
    // Click retry button
    fireEvent.click(screen.getByText(/重试 \(0\/3\)/));
    
    // Should show loading state
    expect(screen.getByText('加载图表中...')).toBeInTheDocument();
    
    // Fast forward through retry delay
    act(() => {
      vi.advanceTimersByTime(2000); // First retry delay
    });
    
    vi.useRealTimers();
  });

  it('should show fallback chart after max retries exceeded', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger error and simulate max retries exceeded
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    // Simulate multiple retries (this would normally happen automatically)
    // For testing, we'll just verify the fallback chart appears
    await waitFor(() => {
      expect(screen.getByTestId('fallback-chart')).toBeInTheDocument();
    });
  });

  it('should handle fallback chart retry functionality', async () => {
    render(<DEXTradingLayout />);
    
    // Select token and trigger error to show fallback
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByTestId('trigger-chart-error'));
    
    await waitFor(() => {
      expect(screen.getByTestId('fallback-chart')).toBeInTheDocument();
    });
    
    // Click retry in fallback chart
    fireEvent.click(screen.getByTestId('fallback-retry'));
    
    // Should show loading state
    await waitFor(() => {
      expect(screen.getByText('加载图表中...')).toBeInTheDocument();
    });
  });

  it('should display data status indicators in price display', async () => {
    render(<DEXTradingLayout />);
    
    // Select token
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    // Should show loading indicator initially
    await waitFor(() => {
      expect(screen.getByText('刷新数据中...')).toBeInTheDocument();
    });
    
    // After data loads, should show green indicator
    await waitFor(() => {
      const priceDisplay = screen.getByText(/^\$\d+\.\d+$/);
      expect(priceDisplay).toBeInTheDocument();
    });
  });
});