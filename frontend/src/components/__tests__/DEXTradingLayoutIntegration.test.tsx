/**
 * DEX Trading Layout Integration Tests
 * 
 * Tests the integration of TradingView Chart Container with DEX Trading Layout
 * Validates Task 10.1: Update DEXTradingLayout component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { DEXTradingLayout } from '../DEXTradingLayout';

// Mock wagmi hooks
vi.mock('wagmi', () => ({
  useChainId: () => 1,
  useAccount: () => ({ address: '0x1234567890123456789012345678901234567890' }),
  useSwitchChain: () => ({ switchChain: vi.fn() }),
}));

// Mock TradingView Chart Container
vi.mock('../TradingViewChartContainer', () => ({
  TradingViewChartContainer: ({ onChartReady, onError, tokenIn, tokenOut, symbol }: any) => (
    <div data-testid="tradingview-chart">
      <div data-testid="chart-symbol">{symbol}</div>
      <div data-testid="chart-token-in">{tokenIn?.symbol}</div>
      <div data-testid="chart-token-out">{tokenOut?.symbol}</div>
      <button 
        onClick={() => onChartReady?.()}
        data-testid="chart-ready-trigger"
      >
        Chart Ready
      </button>
      <button 
        onClick={() => onError?.(new Error('Test chart error'))}
        data-testid="chart-error-trigger"
      >
        Chart Error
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

describe('DEXTradingLayout Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render without TradingView chart when no token is selected', () => {
    render(<DEXTradingLayout />);
    
    // Should show token selection prompt
    expect(screen.getByText('选择代币开始交易')).toBeInTheDocument();
    expect(screen.getByText('点击上方的代币选择器来选择要交易的代币')).toBeInTheDocument();
    
    // Should not render TradingView chart
    expect(screen.queryByTestId('tradingview-chart')).not.toBeInTheDocument();
  });

  it('should render TradingView chart when token is selected', async () => {
    render(<DEXTradingLayout />);
    
    // Open token search
    fireEvent.click(screen.getByText('选择代币'));
    
    // Select WETH token
    fireEvent.click(screen.getByTestId('select-weth'));
    
    // Should render TradingView chart
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Should display correct symbol
    expect(screen.getByTestId('chart-symbol')).toHaveTextContent('WETH/USDC');
    expect(screen.getByTestId('chart-token-in')).toHaveTextContent('WETH');
    expect(screen.getByTestId('chart-token-out')).toHaveTextContent('USDC');
  });

  it('should handle chart ready event', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart ready
    fireEvent.click(screen.getByTestId('chart-ready-trigger'));
    
    // Should not show any error
    expect(screen.queryByText(/图表加载失败/)).not.toBeInTheDocument();
  });

  it('should handle chart error and display error message', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Trigger chart error
    fireEvent.click(screen.getByTestId('chart-error-trigger'));
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText(/图表加载失败: Test chart error/)).toBeInTheDocument();
    });
  });

  it('should pass correct chart configuration', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Verify chart receives correct props
    expect(screen.getByTestId('chart-symbol')).toHaveTextContent('WETH/USDC');
    expect(screen.getByTestId('chart-token-in')).toHaveTextContent('WETH');
    expect(screen.getByTestId('chart-token-out')).toHaveTextContent('USDC');
  });

  it('should maintain existing layout and interaction logic', () => {
    render(<DEXTradingLayout />);
    
    // Should have left sidebar
    expect(screen.getByTitle('返回传统布局')).toBeInTheDocument();
    
    // Should have top bar with network selector
    expect(screen.getByText('Ethereum')).toBeInTheDocument();
    
    // Should have timeframe selector
    expect(screen.getByText('1H')).toBeInTheDocument();
    expect(screen.getByText('4H')).toBeInTheDocument();
    expect(screen.getByText('1D')).toBeInTheDocument();
    
    // Should have right panel
    expect(screen.getByText('快速交易')).toBeInTheDocument();
    
    // Should have bottom trading history panel
    expect(screen.getByText('实时交易')).toBeInTheDocument();
  });

  it('should handle timeframe changes', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      expect(screen.getByTestId('tradingview-chart')).toBeInTheDocument();
    });
    
    // Change timeframe
    fireEvent.click(screen.getByText('4H'));
    
    // Should update active timeframe button
    expect(screen.getByText('4H')).toHaveClass('bg-blue-600');
  });

  it('should preserve responsive design', async () => {
    render(<DEXTradingLayout />);
    
    // Select token to show chart
    fireEvent.click(screen.getByText('选择代币'));
    fireEvent.click(screen.getByTestId('select-weth'));
    
    await waitFor(() => {
      const chart = screen.getByTestId('tradingview-chart');
      expect(chart).toBeInTheDocument();
      
      // Should have responsive classes
      expect(chart.closest('.flex-1')).toBeInTheDocument();
    });
  });
});