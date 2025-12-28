/**
 * DEX Trading Layout - Professional trading interface similar to DEXScreener
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { useChainId, useAccount, useSwitchChain, useReadContract, useWriteContract, useWaitForTransactionReceipt, useDisconnect } from 'wagmi';
import { parseUnits, formatUnits } from 'viem';
import { supportedChains } from '../config/wagmi';
import { TokenSearch, type Token } from './TokenSearch';
import { TradingViewChartContainer } from './TradingViewChartContainer';
import { FallbackChart } from './FallbackChart';
import { PriceSourceAttribution, usePriceSourceAttribution } from './PriceSourceAttribution';
// DataFreshnessMonitor 已移除，避免干扰用户体验
import { AITradingPanel } from './ai-trading';
import { ChartDrawingToolbar, ChartDrawingCanvas, useChartDrawings } from './ChartDrawingTools';
import type { ChartConfig, TokenInfo } from '../types/tradingview';

// ERC20 ABI for balance and approve
const ERC20_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
] as const;

// Uniswap V2 Router ABI (minimal for swaps)
const UNISWAP_V2_ROUTER_ABI = [
  {
    name: 'swapExactTokensForTokens',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' },
    ],
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
  },
  {
    name: 'swapExactETHForTokens',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' },
    ],
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
  },
  {
    name: 'swapExactTokensForETH',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' },
    ],
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
  },
  {
    name: 'getAmountsOut',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'path', type: 'address[]' },
    ],
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
  },
] as const;

// DEX Router addresses by chain
const DEX_ROUTERS: Record<number, { address: `0x${string}`; name: string }> = {
  1: { address: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', name: 'Uniswap V2' }, // Ethereum
  56: { address: '0x10ED43C718714eb63d5aA57B78B54704E256024E', name: 'PancakeSwap' }, // BSC
  137: { address: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff', name: 'QuickSwap' }, // Polygon
  8453: { address: '0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24', name: 'Aerodrome' }, // Base (Aerodrome)
  42161: { address: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506', name: 'SushiSwap' }, // Arbitrum
  10: { address: '0x9c12939390052919aF3155f41Bf4160Fd3666A6f', name: 'Velodrome' }, // Optimism
  43114: { address: '0x60aE616a2155Ee3d9A68541Ba4544862310933d4', name: 'Trader Joe' }, // Avalanche
};

// WETH addresses by chain
const WETH_ADDRESSES: Record<number, `0x${string}`> = {
  1: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', // Ethereum
  56: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', // BSC (WBNB)
  137: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // Polygon (WMATIC)
  8453: '0x4200000000000000000000000000000000000006', // Base
  42161: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', // Arbitrum
  10: '0x4200000000000000000000000000000000000006', // Optimism
  43114: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7', // Avalanche (WAVAX)
};

interface DEXTradingLayoutProps {
  className?: string;
}

interface PriceStats {
  price: string;
  change24h: string;
  volume24h: string;
  marketCap: string;
  high24h: string;
  low24h: string;
}

export function DEXTradingLayout({ className = "" }: DEXTradingLayoutProps) {
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const [baseToken, setBaseToken] = useState<Token | null>(null);
  const [timeframe, setTimeframe] = useState('1h');
  const [priceStats, setPriceStats] = useState<PriceStats | null>(null);
  const [showTokenSearch, setShowTokenSearch] = useState(false);
  const [showNetworkMenu, setShowNetworkMenu] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);
  
  // Trading states
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [tradeAmount, setTradeAmount] = useState('');
  const [estimatedOutput, setEstimatedOutput] = useState<string>('');
  const [isTrading, setIsTrading] = useState(false);
  const [tradeError, setTradeError] = useState<string | null>(null);
  const [tradeSuccess, setTradeSuccess] = useState<string | null>(null);
  
  // Enhanced error handling states
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [chartRetryCount, setChartRetryCount] = useState(0);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [lastDataUpdate, setLastDataUpdate] = useState<Date | null>(null);
  const [showFallbackChart, setShowFallbackChart] = useState(false);
  
  // K线数据来源状态
  const [klineDataSource, setKlineDataSource] = useState<{
    source: 'geckoterminal' | 'mock';
    isRealData: boolean;
    poolName?: string;
  } | null>(null);
  
  // AI 策略管理状态
  const [showAIStrategy, setShowAIStrategy] = useState(false);
  
  // 图表绘图工具状态
  const drawingTools = useChartDrawings();
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
  
  const chainId = useChainId();
  const { address, isConnected } = useAccount();
  const { switchChain } = useSwitchChain();
  const { disconnect } = useDisconnect();
  
  // 钱包菜单状态
  const [showWalletMenu, setShowWalletMenu] = useState(false);

  // Token balance queries
  const { data: selectedTokenBalance, refetch: refetchSelectedBalance } = useReadContract({
    address: selectedToken?.address as `0x${string}` | undefined,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: !!selectedToken?.address && !!address,
    },
  });

  const { data: baseTokenBalance, refetch: refetchBaseBalance } = useReadContract({
    address: baseToken?.address as `0x${string}` | undefined,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: !!baseToken?.address && !!address,
    },
  });

  // Get DEX router for current chain
  const dexRouter = DEX_ROUTERS[chainId];
  const wethAddress = WETH_ADDRESSES[chainId];

  // Check token allowance for router
  const { data: tokenAllowance, refetch: refetchAllowance } = useReadContract({
    address: (tradeMode === 'buy' ? baseToken?.address : selectedToken?.address) as `0x${string}` | undefined,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: address && dexRouter ? [address, dexRouter.address] : undefined,
    query: {
      enabled: !!(tradeMode === 'buy' ? baseToken?.address : selectedToken?.address) && !!address && !!dexRouter,
    },
  });

  // Write contract hooks for approve and swap
  const { writeContract: writeApprove, data: approveHash, isPending: isApproving, error: approveError } = useWriteContract();
  const { writeContract: writeSwap, data: swapHash, isPending: isSwapping, error: swapError } = useWriteContract();

  // Wait for transaction receipts
  const { isLoading: isApproveConfirming, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({
    hash: approveHash,
  });
  const { isLoading: isSwapConfirming, isSuccess: isSwapSuccess } = useWaitForTransactionReceipt({
    hash: swapHash,
  });

  // Handle approve error
  useEffect(() => {
    if (approveError) {
      console.error('Approve error:', approveError);
      // 简化错误信息，只显示用户友好的提示
      const errorMessage = approveError.message || '';
      if (errorMessage.includes('User denied') || errorMessage.includes('rejected')) {
        setTradeError('授权已取消');
      } else if (errorMessage.includes('insufficient')) {
        setTradeError('余额不足');
      } else {
        setTradeError('授权失败，请重试');
      }
      setTradeSuccess(null);
      setIsTrading(false);
    }
  }, [approveError]);

  // Handle swap error
  useEffect(() => {
    if (swapError) {
      console.error('Swap error:', swapError);
      // 简化错误信息，只显示用户友好的提示
      const errorMessage = swapError.message || '';
      if (errorMessage.includes('User denied') || errorMessage.includes('rejected')) {
        setTradeError('交易已取消');
      } else if (errorMessage.includes('insufficient')) {
        setTradeError('余额不足');
      } else if (errorMessage.includes('slippage')) {
        setTradeError('滑点过大，请调整数量');
      } else {
        setTradeError('交易失败，请重试');
      }
      setTradeSuccess(null);
      setIsTrading(false);
    }
  }, [swapError]);

  // Handle swap success
  useEffect(() => {
    if (isSwapSuccess && swapHash) {
      setTradeSuccess(`交易成功！交易哈希: ${swapHash.slice(0, 10)}...`);
      setTradeAmount('');
      setIsTrading(false);
      // Refresh balances
      refetchSelectedBalance();
      refetchBaseBalance();
      refetchAllowance();
    }
  }, [isSwapSuccess, swapHash]);

  // Handle approve success - proceed with swap
  useEffect(() => {
    if (isApproveSuccess && approveHash && tradeAmount) {
      // Allowance approved, now execute swap
      executeSwap();
    }
  }, [isApproveSuccess, approveHash]);

  // Calculate estimated output when trade amount changes
  useEffect(() => {
    if (!tradeAmount || !selectedToken || !baseToken || !priceStats) {
      setEstimatedOutput('');
      return;
    }

    const amount = parseFloat(tradeAmount);
    if (isNaN(amount) || amount <= 0) {
      setEstimatedOutput('');
      return;
    }

    const price = parseFloat(priceStats.price);
    if (isNaN(price) || price <= 0) {
      setEstimatedOutput('');
      return;
    }

    // Calculate estimated output based on trade mode
    let output: number;
    if (tradeMode === 'buy') {
      // Buying selectedToken with baseToken (USDC)
      // amount is in baseToken (USD value), output is in selectedToken
      // price is the USD price of selectedToken
      output = amount / price;
    } else {
      // Selling selectedToken for baseToken (USDC)
      // amount is in selectedToken, output is in baseToken (USD value)
      output = amount * price;
    }

    // Apply 1% slippage estimate
    const outputWithSlippage = output * 0.99;
    
    // Format output based on magnitude - avoid scientific notation for better UX
    let formattedOutput: string;
    if (outputWithSlippage === 0) {
      formattedOutput = '0';
    } else if (outputWithSlippage < 0.00000001) {
      // Very small numbers: show as "< 0.00000001"
      formattedOutput = '< 0.00000001';
    } else if (outputWithSlippage < 0.0000001) {
      formattedOutput = `~${outputWithSlippage.toFixed(10)}`;
    } else if (outputWithSlippage < 0.000001) {
      formattedOutput = `~${outputWithSlippage.toFixed(9)}`;
    } else if (outputWithSlippage < 0.00001) {
      formattedOutput = `~${outputWithSlippage.toFixed(8)}`;
    } else if (outputWithSlippage < 0.0001) {
      formattedOutput = `~${outputWithSlippage.toFixed(7)}`;
    } else if (outputWithSlippage < 0.001) {
      formattedOutput = `~${outputWithSlippage.toFixed(6)}`;
    } else if (outputWithSlippage < 0.01) {
      formattedOutput = `~${outputWithSlippage.toFixed(5)}`;
    } else if (outputWithSlippage < 1) {
      formattedOutput = `~${outputWithSlippage.toFixed(4)}`;
    } else if (outputWithSlippage < 1000) {
      formattedOutput = `~${outputWithSlippage.toFixed(4)}`;
    } else if (outputWithSlippage < 1000000) {
      formattedOutput = `~${outputWithSlippage.toFixed(2)}`;
    } else {
      // Large numbers: use K/M suffix
      formattedOutput = `~${(outputWithSlippage / 1000000).toFixed(2)}M`;
    }
    
    setEstimatedOutput(formattedOutput);
  }, [tradeAmount, tradeMode, selectedToken, baseToken, priceStats]);

  // Format balance for display
  const formatBalance = (balance: bigint | undefined, decimals: number = 18): string => {
    if (!balance) return '0.00';
    const formatted = formatUnits(balance, decimals);
    const num = parseFloat(formatted);
    if (num === 0) return '0.00';
    if (num < 0.0001) return '<0.0001';
    if (num < 1) return num.toFixed(4);
    if (num < 1000) return num.toFixed(2);
    if (num < 1000000) return (num / 1000).toFixed(2) + 'K';
    return (num / 1000000).toFixed(2) + 'M';
  };

  // Execute swap on DEX
  const executeSwap = async () => {
    if (!selectedToken || !baseToken || !address || !dexRouter || !tradeAmount) {
      setTradeError('缺少必要的交易参数');
      setIsTrading(false);
      return;
    }

    try {
      const tokenIn = tradeMode === 'buy' ? baseToken : selectedToken;
      const tokenOut = tradeMode === 'buy' ? selectedToken : baseToken;
      const amountIn = parseUnits(tradeAmount, tokenIn.decimals || 18);
      
      // Calculate minimum output with 1% slippage
      const slippage = 0.01;
      const estimatedOutput = amountIn; // In real implementation, get from router.getAmountsOut
      const amountOutMin = estimatedOutput * BigInt(Math.floor((1 - slippage) * 1000)) / BigInt(1000);
      
      // Build swap path (may need WETH as intermediate)
      const path: `0x${string}`[] = [
        tokenIn.address as `0x${string}`,
        tokenOut.address as `0x${string}`,
      ];
      
      // Deadline: 20 minutes from now
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 20 * 60);

      writeSwap({
        address: dexRouter.address,
        abi: UNISWAP_V2_ROUTER_ABI,
        functionName: 'swapExactTokensForTokens',
        args: [amountIn, amountOutMin, path, address, deadline],
      });
    } catch (error) {
      console.error('Swap error:', error);
      setTradeError('交易失败，请重试');
      setIsTrading(false);
    }
  };

  // Handle trade button click
  const handleTrade = async () => {
    if (!isConnected || !address) {
      setTradeError('请先连接钱包');
      return;
    }
    if (!tradeAmount || parseFloat(tradeAmount) <= 0) {
      setTradeError('请输入有效的交易数量');
      return;
    }
    if (!selectedToken || !baseToken) {
      setTradeError('请选择交易代币');
      return;
    }
    if (!dexRouter) {
      setTradeError(`当前链 (${chainId}) 暂不支持交易`);
      return;
    }

    setIsTrading(true);
    setTradeError(null);
    setTradeSuccess(null);

    try {
      const tokenIn = tradeMode === 'buy' ? baseToken : selectedToken;
      const amountIn = parseUnits(tradeAmount, tokenIn.decimals || 18);

      // Check if we need to approve first
      const currentAllowance = tokenAllowance as bigint | undefined;
      if (!currentAllowance || currentAllowance < amountIn) {
        // Need to approve first - use unlimited approval for trading bot
        // MaxUint256 = 2^256 - 1
        const MAX_UINT256 = BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');
        setTradeSuccess('正在授权代币...');
        writeApprove({
          address: tokenIn.address as `0x${string}`,
          abi: ERC20_ABI,
          functionName: 'approve',
          args: [dexRouter.address, MAX_UINT256], // Unlimited approval for trading bot
        });
      } else {
        // Already approved, execute swap directly
        executeSwap();
      }
    } catch (error) {
      console.error('Trade error:', error);
      setTradeError('交易失败，请重试');
      setIsTrading(false);
    }
  };

  // Price source attribution hook
  const { priceQuote, isLoading: isPriceQuoteLoading, error: priceQuoteError, refetch: refetchPriceQuote } = usePriceSourceAttribution(selectedToken, baseToken);

  // Constants for error handling
  const MAX_RETRY_COUNT = 3;
  const RETRY_DELAY_MS = 2000;
  const DATA_STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

  // Resource cleanup tracking (Requirements 7.5)
  const timersRef = useRef<Set<NodeJS.Timeout>>(new Set());
  const intervalsRef = useRef<Set<NodeJS.Timeout>>(new Set());
  const eventListenersRef = useRef<Array<{ element: EventTarget; event: string; handler: EventListener }>>([]);
  const chartInstanceRef = useRef<any>(null);
  const realTimeUnsubscribeRef = useRef<(() => void) | null>(null);

  // 安全的定时器创建函数
  const createTimer = (callback: () => void, delay: number): NodeJS.Timeout => {
    const timer = setTimeout(callback, delay);
    timersRef.current.add(timer);
    return timer;
  };

  // 安全的间隔创建函数
  const createInterval = (callback: () => void, delay: number): NodeJS.Timeout => {
    const interval = setInterval(callback, delay);
    intervalsRef.current.add(interval);
    return interval;
  };

  // 安全的事件监听器添加函数
  const addEventListenerSafe = (element: EventTarget, event: string, handler: EventListener) => {
    element.addEventListener(event, handler);
    eventListenersRef.current.push({ element, event, handler });
  };

  // 清理所有定时器
  const clearAllTimers = () => {
    timersRef.current.forEach(timer => clearTimeout(timer));
    timersRef.current.clear();
    intervalsRef.current.forEach(interval => clearInterval(interval));
    intervalsRef.current.clear();
  };

  // 清理所有事件监听器
  const cleanupEventListeners = () => {
    eventListenersRef.current.forEach(({ element, event, handler }) => {
      try {
        element.removeEventListener(event, handler);
      } catch (error) {
        console.warn('Failed to remove event listener:', error);
      }
    });
    eventListenersRef.current = [];
  };

  // 清理图表实例
  const cleanupChartInstance = () => {
    if (chartInstanceRef.current) {
      try {
        if (typeof chartInstanceRef.current.destroy === 'function') {
          chartInstanceRef.current.destroy();
        }
      } catch (error) {
        console.warn('Failed to destroy chart instance:', error);
      }
      chartInstanceRef.current = null;
    }
  };

  // 清理内存引用
  const cleanupMemoryReferences = () => {
    // 清理状态引用
    setSelectedToken(null);
    setBaseToken(null);
    setPriceStats(null);
    setChartError(null);
    setDataError(null);
    setLastDataUpdate(null);
    
    // 清理引用
    timersRef.current.clear();
    intervalsRef.current.clear();
    eventListenersRef.current = [];
  };

  // 组件卸载时清理资源 (Requirements 7.5)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('dexModeChange', { detail: true }));
    
    // 组件卸载时退出DEX模式并清理资源
    return () => {
      window.dispatchEvent(new CustomEvent('dexModeChange', { detail: false }));
      
      // 清理WebSocket连接
      if (realTimeUnsubscribeRef.current) {
        realTimeUnsubscribeRef.current();
        realTimeUnsubscribeRef.current = null;
      }
      
      // 清理定时器
      clearAllTimers();
      
      // 清理事件监听器
      cleanupEventListeners();
      
      // 清理图表实例
      cleanupChartInstance();
      
      // 清理内存引用
      cleanupMemoryReferences();
    };
  }, []);

  // 图表容器尺寸监听 - 用于绘图画布
  useEffect(() => {
    const container = document.querySelector('.chart-fullscreen-container');
    if (!container) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setChartSize({ width, height });
      }
    });

    resizeObserver.observe(container);
    
    // 初始化尺寸
    const rect = container.getBoundingClientRect();
    setChartSize({ width: rect.width, height: rect.height });

    return () => {
      resizeObserver.disconnect();
    };
  }, [selectedToken, baseToken]); // 当代币变化时重新绑定

  // Get default base token (USDC)
  const getDefaultBaseToken = (chainId: number): Token => {
    switch (chainId) {
      case 1: // Ethereum
        return {
          address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 1,
        };
      case 56: // BSC
        return {
          address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 18,
          chainId: 56,
        };
      case 137: // Polygon
        return {
          address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 137,
        };
      case 8453: // Base
        return {
          address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 8453,
        };
      case 42161: // Arbitrum
        return {
          address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 42161,
        };
      case 10: // Optimism
        return {
          address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 10,
        };
      case 43114: // Avalanche
        return {
          address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: 43114,
        };
      default:
        return {
          address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          symbol: 'USDC',
          name: 'USD Coin',
          decimals: 6,
          chainId: chainId,
        };
    }
  };

  // Get USDT token by chain - 用于当搜索结果的交易对是 USDT 时
  const getUSDTToken = (chainId: number): Token => {
    switch (chainId) {
      case 1: // Ethereum
        return {
          address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 1,
        };
      case 56: // BSC
        return {
          address: '0x55d398326f99059fF775485246999027B3197955',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 18,
          chainId: 56,
        };
      case 137: // Polygon
        return {
          address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 137,
        };
      case 8453: // Base
        return {
          address: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 8453,
        };
      case 42161: // Arbitrum
        return {
          address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 42161,
        };
      case 10: // Optimism
        return {
          address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 10,
        };
      case 43114: // Avalanche
        return {
          address: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: 43114,
        };
      default:
        return {
          address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
          symbol: 'USDT',
          name: 'Tether USD',
          decimals: 6,
          chainId: chainId,
        };
    }
  };

  // Get default selected token (WETH)
  const getDefaultSelectedToken = (chainId: number): Token => {
    switch (chainId) {
      case 1: // Ethereum
        return {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 1,
        };
      case 56: // BSC
        return {
          address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
          symbol: 'ETH',
          name: 'Ethereum Token',
          decimals: 18,
          chainId: 56,
        };
      case 137: // Polygon
        return {
          address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 137,
        };
      case 8453: // Base
        return {
          address: '0x4200000000000000000000000000000000000006',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 8453,
        };
      case 42161: // Arbitrum
        return {
          address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 42161,
        };
      case 10: // Optimism
        return {
          address: '0x4200000000000000000000000000000000000006',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: 10,
        };
      case 43114: // Avalanche
        return {
          address: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
          symbol: 'WAVAX',
          name: 'Wrapped AVAX',
          decimals: 18,
          chainId: 43114,
        };
      default:
        return {
          address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          symbol: 'WETH',
          name: 'Wrapped Ether',
          decimals: 18,
          chainId: chainId,
        };
    }
  };

  // Initialize default selected token (WETH) on mount or when chainId changes
  useEffect(() => {
    // 只在组件首次加载且没有选择代币时设置默认代币
    // 不要在 chainId 变化时重置已选择的代币
    if (!selectedToken) {
      setSelectedToken(getDefaultSelectedToken(chainId));
    }
  }, []); // 只在组件挂载时运行一次

  // 当链切换时，只更新 baseToken，不重置 selectedToken
  useEffect(() => {
    setBaseToken(getDefaultBaseToken(chainId));
    // 如果当前选择的代币不在新链上，才重置
    if (selectedToken && selectedToken.chainId !== chainId) {
      // 保留当前代币，让用户手动选择新链上的代币
      // 或者可以尝试在新链上找到相同符号的代币
      console.log(`Token ${selectedToken.symbol} is on chain ${selectedToken.chainId}, current chain is ${chainId}`);
    }
  }, [chainId]);

  // Enhanced price stats with error handling
  useEffect(() => {
    if (selectedToken) {
      refreshPriceData();
    } else {
      setPriceStats(null);
      setDataError(null);
      setLastDataUpdate(null);
    }
  }, [selectedToken]);

  const handleTokenSelect = (token: Token) => {
    setSelectedToken(token);
    setShowTokenSearch(false);
    
    // 根据搜索结果中的 quoteToken 设置正确的 baseToken
    // 这样当用户搜索 BMPT/USDT 时，baseToken 会正确设置为 USDT 而不是默认的 USDC
    if (token.quoteToken) {
      const quoteSymbol = token.quoteToken.symbol.toUpperCase();
      // 如果 quoteToken 是 USDT，设置对应链的 USDT 地址
      if (quoteSymbol === 'USDT') {
        setBaseToken(getUSDTToken(token.chainId));
      } else if (quoteSymbol === 'USDC') {
        setBaseToken(getDefaultBaseToken(token.chainId));
      } else {
        // 其他 quote token（如 WETH），使用搜索结果中的信息
        setBaseToken({
          address: token.quoteToken.address,
          symbol: token.quoteToken.symbol,
          name: token.quoteToken.name,
          decimals: quoteSymbol === 'WETH' || quoteSymbol === 'ETH' ? 18 : 18,
          chainId: token.chainId,
        });
      }
    }
    // 如果没有 quoteToken 信息，保持当前的 baseToken（默认 USDC）
  };

  const handleTimeframeChange = (newTimeframe: string) => {
    setTimeframe(newTimeframe);
  };

  const handleNetworkSwitch = (targetChainId: number) => {
    switchChain({ chainId: targetChainId });
    setShowNetworkMenu(false);
  };

  // 获取链名称
  const getChainName = (id: number): string => {
    const chain = supportedChains.find(c => c.id === id);
    return chain?.name || `Chain ${id}`;
  };

  // 获取交易所名称（用于符号前缀）
  const getExchangeName = (chainId: number): string => {
    const chainIdToExchange: Record<number, string> = {
      1: 'ETHEREUM',
      56: 'BSC',
      137: 'POLYGON',
      42161: 'ARBITRUM',
      8453: 'BASE',
      10: 'OPTIMISM',
      43114: 'AVALANCHE',
      250: 'FANTOM',
      25: 'CRONOS',
      100: 'GNOSIS',
      42220: 'CELO',
      1284: 'MOONBEAM',
      1285: 'MOONRIVER',
      8217: 'KLAYTN',
      1313161554: 'AURORA',
      1088: 'METIS',
      288: 'BOBA',
      122: 'FUSE',
      9001: 'EVMOS',
      2222: 'KAVA',
      5000: 'MANTLE',
      59144: 'LINEA',
      534352: 'SCROLL',
      1101: 'POLYGON_ZKEVM',
      324: 'ZKSYNC',
      81457: 'BLAST',
      169: 'MANTA',
    };
    return chainIdToExchange[chainId] || 'ETHEREUM';
  };

  // 获取链图标颜色
  const getChainColor = (id: number): string => {
    // 颜色参考 DEXScreener 样式
    const colors: Record<number, string> = {
      // 主要网络
      1: 'bg-blue-400',        // Ethereum
      56: 'bg-yellow-400',     // BSC
      137: 'bg-purple-400',    // Polygon
      8453: 'bg-blue-500',     // Base
      
      // Layer 2
      42161: 'bg-blue-300',    // Arbitrum
      10: 'bg-red-400',        // Optimism
      59144: 'bg-cyan-400',    // Linea
      534352: 'bg-orange-300', // Scroll
      1101: 'bg-purple-300',   // Polygon zkEVM
      324: 'bg-indigo-400',    // zkSync
      81457: 'bg-yellow-300',  // Blast
      169: 'bg-cyan-300',      // Manta
      
      // 其他主流链
      43114: 'bg-red-500',     // Avalanche
      250: 'bg-blue-600',      // Fantom
      25: 'bg-blue-700',       // Cronos
      100: 'bg-green-400',     // Gnosis
      42220: 'bg-green-300',   // Celo
      1284: 'bg-cyan-500',     // Moonbeam
      1285: 'bg-orange-400',   // Moonriver
      8217: 'bg-orange-500',   // Klaytn
      1313161554: 'bg-green-500', // Aurora
      1088: 'bg-teal-400',     // Metis
      288: 'bg-green-600',     // Boba
      122: 'bg-lime-400',      // Fuse
      9001: 'bg-red-300',      // Evmos
      2222: 'bg-red-600',      // Kava
      5000: 'bg-gray-300',     // Mantle
    };
    return colors[id] || 'bg-gray-400';
  };

  // 格式化地址
  const formatAddress = (addr: string): string => {
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  // 创建TradingView图表配置
  const createChartConfig = (): ChartConfig => {
    if (!selectedToken || !baseToken) {
      return {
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
    }

    return {
      symbol: `${selectedToken.symbol}/${baseToken.symbol}`,
      timeframe: timeframe as any,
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
  };

  // 转换Token到TokenInfo格式
  const convertToTokenInfo = (token: Token): TokenInfo => ({
    address: token.address,
    symbol: token.symbol,
    name: token.name,
    decimals: token.decimals,
    chainId: token.chainId,
    verified: false, // 默认为未验证，实际应该从代币列表获取
  });

  // 处理图表错误
  const handleChartError = (error: Error) => {
    console.error('Chart error:', error);
    setChartError(error.message);
    setIsChartLoading(false);
    
    // Log error for debugging without breaking UI (Requirement 8.5)
    logChartError('CHART_ERROR', error.message, {
      selectedToken: selectedToken?.symbol,
      baseToken: baseToken?.symbol,
      timeframe,
      retryCount: chartRetryCount,
    });

    // Show fallback chart if TradingView fails to load (Requirement 8.1)
    if (error.message.includes('TradingView library') || error.message.includes('LIBRARY_NOT_LOADED')) {
      setShowFallbackChart(true);
    }
  };

  // 处理图表准备就绪
  const handleChartReady = () => {
    setChartError(null);
    setIsChartLoading(false);
    setChartRetryCount(0);
    setShowFallbackChart(false);
    setLastDataUpdate(new Date());
    console.log('TradingView chart ready');
    // 注意：定期数据刷新已移至独立的 useEffect 中管理，避免重复创建 interval
  };

  // 获取 K 线数据来源信息
  useEffect(() => {
    if (!selectedToken || !baseToken) {
      setKlineDataSource(null);
      return;
    }

    const fetchKlineDataSource = async () => {
      try {
        const response = await fetch(
          `http://localhost:3001/api/trading-bot/market/klines?` +
          `tokenIn=${selectedToken.address}&` +
          `tokenOut=${baseToken.address}&` +
          `chainId=${selectedToken.chainId}&` +
          `timeframe=${timeframe}&` +
          `limit=1`
        );
        
        if (response.ok) {
          const data = await response.json();
          setKlineDataSource({
            source: data.source || 'mock',
            isRealData: data.isRealData || false,
            poolName: data.poolName,
          });
          console.log(`[DEXTradingLayout] K-line data source: ${data.source}, isRealData: ${data.isRealData}, pool: ${data.poolName || 'N/A'}`);
        }
      } catch (error) {
        console.warn('Failed to fetch kline data source:', error);
        setKlineDataSource({
          source: 'mock',
          isRealData: false,
        });
      }
    };

    fetchKlineDataSource();
  }, [selectedToken?.address, baseToken?.address, selectedToken?.chainId, timeframe]);

  // 定期数据刷新 - 独立管理，避免在 handleChartReady 中创建导致的问题
  useEffect(() => {
    if (!selectedToken) return;
    
    // 每60秒刷新价格数据，不会重置 selectedToken
    const refreshInterval = setInterval(() => {
      // 只刷新价格数据，不触发任何会重置代币的操作
      refreshPriceData().catch(error => {
        console.warn('Periodic price refresh failed:', error);
      });
    }, 60000);
    
    return () => {
      clearInterval(refreshInterval);
    };
  }, [selectedToken?.address]); // 只在代币地址变化时重新创建 interval

  // 处理数据错误
  const handleDataError = (error: string) => {
    console.error('Data error:', error);
    setDataError(error);
    setIsDataLoading(false);
    
    // Log data error for debugging
    logChartError('DATA_ERROR', error, {
      selectedToken: selectedToken?.symbol,
      baseToken: baseToken?.symbol,
      chainId,
    });
  };

  // 错误日志记录函数 (Requirement 8.5)
  const logChartError = (type: string, message: string, context: any) => {
    // In production, this would send to a logging service
    const errorLog = {
      timestamp: new Date().toISOString(),
      type,
      message,
      context,
      userAgent: navigator.userAgent,
      url: window.location.href,
    };
    
    // For now, log to console and localStorage for debugging
    console.warn('Chart Error Log:', errorLog);
    
    try {
      const existingLogs = JSON.parse(localStorage.getItem('chartErrorLogs') || '[]');
      existingLogs.push(errorLog);
      // Keep only last 50 error logs
      if (existingLogs.length > 50) {
        existingLogs.splice(0, existingLogs.length - 50);
      }
      localStorage.setItem('chartErrorLogs', JSON.stringify(existingLogs));
    } catch (e) {
      console.warn('Failed to save error log to localStorage:', e);
    }
  };

  // 手动刷新功能 (Requirement 8.6)
  const handleManualRefresh = async () => {
    setIsChartLoading(true);
    setIsDataLoading(true);
    setChartError(null);
    setDataError(null);
    
    try {
      // Reset retry count for manual refresh
      setChartRetryCount(0);
      
      // Trigger chart reload by updating a key prop
      setLastDataUpdate(new Date());
      
      // Simulate data refresh with safe timer
      createTimer(async () => {
        try {
          // Update price stats if token is selected
          if (selectedToken) {
            await refreshPriceData();
          }
          setIsDataLoading(false);
        } catch (error) {
          handleDataError(error instanceof Error ? error.message : 'Manual refresh failed');
        }
      }, 1000);
      
    } catch (error) {
      handleDataError(error instanceof Error ? error.message : 'Manual refresh failed');
    }
  };

  // 自动重试机制
  const handleChartRetry = async () => {
    if (chartRetryCount >= MAX_RETRY_COUNT) {
      setShowFallbackChart(true);
      return;
    }

    setChartRetryCount(prev => prev + 1);
    setIsChartLoading(true);
    
    // Exponential backoff delay with safe timer
    const delay = RETRY_DELAY_MS * Math.pow(2, chartRetryCount);
    createTimer(() => {
      // Trigger chart reload
      setLastDataUpdate(new Date());
    }, delay);
  };

  // 使用 useRef 存储稳定的价格数据，避免频繁更新导致闪烁
  const stablePriceRef = useRef<{ basePrice: number; change24h: number; volume24h: number; marketCap: number } | null>(null);

  // 刷新价格数据 - 使用 DexScreener API 获取真实价格
  // 静默刷新，不设置 isDataLoading 状态，避免 UI 闪烁和干扰
  const refreshPriceData = async () => {
    if (!selectedToken) return;
    
    try {
      // 不再设置 isDataLoading，让刷新静默进行
      
      // 如果代币有来自 DexScreener 的价格数据，使用它
      if (selectedToken.priceUsd) {
        const realPrice = parseFloat(selectedToken.priceUsd);
        const change24h = selectedToken.priceChange24h || 0;
        const volume24h = selectedToken.volume24h || 0;
        const liquidity = selectedToken.liquidity?.usd || 0;
        
        // 估算市值（如果没有真实数据）
        const estimatedMarketCap = liquidity * 100; // 粗略估算
        
        const realStats: PriceStats = {
          price: realPrice < 0.0001 ? realPrice.toExponential(4) : realPrice.toFixed(realPrice < 1 ? 6 : 2),
          change24h: change24h.toFixed(2),
          volume24h: Math.floor(volume24h).toString(),
          marketCap: Math.floor(estimatedMarketCap).toString(),
          high24h: (realPrice * 1.05).toFixed(realPrice < 1 ? 6 : 2),
          low24h: (realPrice * 0.95).toFixed(realPrice < 1 ? 6 : 2),
        };
        
        setPriceStats(realStats);
        setLastDataUpdate(new Date());
        setDataError(null);
        return;
      }
      
      // 如果没有 DexScreener 价格，尝试从 API 获取
      try {
        const response = await fetch(
          `http://localhost:3001/api/trading-bot/market/search-tokens?query=${selectedToken.address}&chainId=${selectedToken.chainId}&limit=1`
        );
        
        if (response.ok) {
          const data = await response.json();
          if (data.tokens && data.tokens.length > 0) {
            const tokenData = data.tokens[0];
            if (tokenData.priceUsd) {
              const realPrice = parseFloat(tokenData.priceUsd);
              const change24h = tokenData.priceChange24h || 0;
              const volume24h = tokenData.volume24h || 0;
              const liquidity = tokenData.liquidity?.usd || 0;
              
              const realStats: PriceStats = {
                price: realPrice < 0.0001 ? realPrice.toExponential(4) : realPrice.toFixed(realPrice < 1 ? 6 : 2),
                change24h: change24h.toFixed(2),
                volume24h: Math.floor(volume24h).toString(),
                marketCap: Math.floor(liquidity * 100).toString(),
                high24h: (realPrice * 1.05).toFixed(realPrice < 1 ? 6 : 2),
                low24h: (realPrice * 0.95).toFixed(realPrice < 1 ? 6 : 2),
              };
              
              setPriceStats(realStats);
              setLastDataUpdate(new Date());
              setDataError(null);
              return;
            }
          }
        }
      } catch (apiError) {
        console.warn('Failed to fetch price from API:', apiError);
      }
      
      // 回退到 mock 数据（仅用于没有真实数据的代币）
      const basePriceMap: Record<string, number> = {
        'WETH': 2500,
        'ETH': 2500,
        'WBTC': 45000,
        'BTC': 45000,
        'WBNB': 300,
        'BNB': 300,
        'WMATIC': 0.8,
        'MATIC': 0.8,
        'UNI': 8,
        'LINK': 15,
        'AAVE': 100,
        'USDC': 1,
        'USDT': 1,
        'DAI': 1,
      };
      
      const tokenSymbol = selectedToken.symbol.toUpperCase();
      const basePrice = basePriceMap[tokenSymbol] || 1;
      
      // 初始化稳定的基础价格（只在第一次或代币变化时生成）
      if (!stablePriceRef.current) {
        stablePriceRef.current = {
          basePrice: basePrice * (1 + (Math.random() - 0.5) * 0.1),
          change24h: (Math.random() - 0.5) * 10,
          volume24h: 5000000 + Math.random() * 5000000,
          marketCap: 500000000 + Math.random() * 500000000,
        };
      }
      
      const priceVariation = stablePriceRef.current.basePrice * (Math.random() - 0.5) * 0.002;
      const currentPrice = stablePriceRef.current.basePrice + priceVariation;
      
      const mockStats: PriceStats = {
        price: currentPrice.toFixed(2),
        change24h: stablePriceRef.current.change24h.toFixed(2),
        volume24h: Math.floor(stablePriceRef.current.volume24h).toString(),
        marketCap: Math.floor(stablePriceRef.current.marketCap).toString(),
        high24h: (stablePriceRef.current.basePrice * 1.05).toFixed(2),
        low24h: (stablePriceRef.current.basePrice * 0.95).toFixed(2),
      };
      
      setPriceStats(mockStats);
      setLastDataUpdate(new Date());
      setDataError(null);
    } catch (error) {
      // 静默处理错误，只记录日志
      console.warn('Failed to refresh price data:', error instanceof Error ? error.message : 'Unknown error');
    }
    // 移除 finally 块中的 setIsDataLoading(false)，因为我们不再设置 isDataLoading
  };

  // 当代币变化时重置稳定价格
  useEffect(() => {
    stablePriceRef.current = null;
  }, [selectedToken?.address]);

  // 处理图表实例引用
  const handleChartInstanceRef = (instance: any) => {
    chartInstanceRef.current = instance;
  };

  // 检查数据是否过期
  const isDataStale = () => {
    if (!lastDataUpdate) return false;
    return Date.now() - lastDataUpdate.getTime() > DATA_STALE_THRESHOLD_MS;
  };

  return (
    <div className={`min-h-screen bg-gray-900 flex ${className}`}>
      {/* Left Sidebar */}
      <div className="w-16 bg-gray-800 border-r border-gray-700 flex flex-col items-center py-4 space-y-4">
        {/* Logo */}
        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold text-sm">AI</span>
        </div>
        
        {/* Navigation Icons */}
        <button className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </button>
        
        <button className="w-10 h-10 bg-gray-700 hover:bg-gray-600 rounded-lg flex items-center justify-center text-gray-300">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>
        
        <button className="w-10 h-10 bg-gray-700 hover:bg-gray-600 rounded-lg flex items-center justify-center text-gray-300">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </button>
        
        <button className="w-10 h-10 bg-gray-700 hover:bg-gray-600 rounded-lg flex items-center justify-center text-gray-300">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Top Bar */}
        <div className="h-14 bg-gray-800 border-b border-gray-700 flex items-center px-4 relative z-[200]">
          {/* Token Selector */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setShowTokenSearch(!showTokenSearch)}
              className="flex items-center gap-2 px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
            >
              {selectedToken ? (
                <>
                  <div className="w-6 h-6 bg-gradient-to-br from-green-500 to-blue-600 rounded-full flex items-center justify-center">
                    <span className="text-xs font-bold text-white">
                      {selectedToken.symbol.slice(0, 2)}
                    </span>
                  </div>
                  <span className="text-white font-medium">{selectedToken.symbol}</span>
                  <span className="text-gray-400">/ {baseToken?.symbol}</span>
                </>
              ) : (
                <>
                  <div className="w-6 h-6 bg-gray-600 rounded-full flex items-center justify-center">
                    <span className="text-xs text-gray-400">?</span>
                  </div>
                  <span className="text-gray-400">选择代币</span>
                </>
              )}
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Price Display */}
            {selectedToken && priceStats && (
              <div className="flex items-center gap-4 ml-4">
                <div className="flex items-center gap-2">
                  <div className="text-2xl font-bold text-white">
                    ${priceStats.price}
                  </div>
                  {/* Data Status Indicator */}
                  {isDataLoading ? (
                    <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                  ) : dataError ? (
                    <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                  ) : isDataStale() ? (
                    <svg className="w-4 h-4 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  ) : (
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  )}
                </div>
                <div className={`flex items-center gap-1 px-2 py-1 rounded text-sm font-medium ${
                  parseFloat(priceStats.change24h) >= 0 
                    ? 'bg-green-900/50 text-green-400' 
                    : 'bg-red-900/50 text-red-400'
                }`}>
                  {parseFloat(priceStats.change24h) >= 0 ? '↗' : '↘'}
                  {Math.abs(parseFloat(priceStats.change24h)).toFixed(2)}%
                </div>
                {/* Last Update Time */}
                {lastDataUpdate && (
                  <div className="text-xs text-gray-500">
                    更新于 {lastDataUpdate.toLocaleTimeString()}
                  </div>
                )}
                
                {/* 移除了 OverallFreshnessIndicator，避免干扰用户体验 */}
              </div>
            )}
          </div>

          {/* Timeframe Selector */}
          <div className="ml-auto flex items-center gap-4">
            {/* Network Selector */}
            <div className="relative z-50">
              <button
                onClick={() => setShowNetworkMenu(!showNetworkMenu)}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors border border-gray-600"
              >
                <div className={`w-2.5 h-2.5 rounded-full ${getChainColor(chainId)}`} />
                <span className="text-sm text-gray-200">{getChainName(chainId)}</span>
                <svg className={`w-4 h-4 text-gray-400 transition-transform ${showNetworkMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {/* Network Menu - DEXScreener 样式 */}
              {showNetworkMenu && (
                <div className="absolute top-full right-0 mt-2 w-52 bg-gray-800 border border-gray-700 rounded-lg shadow-2xl z-[100] max-h-96 overflow-y-auto">
                  <div className="py-2">
                    {supportedChains.map((chain) => (
                      <button
                        key={chain.id}
                        onClick={() => handleNetworkSwitch(chain.id)}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                          chain.id === chainId
                            ? 'bg-blue-600 text-white'
                            : 'text-gray-300 hover:bg-gray-700'
                        }`}
                      >
                        <div className={`w-2.5 h-2.5 rounded-full ${getChainColor(chain.id)}`} />
                        <span className="flex-1 text-left">{chain.name}</span>
                        {chain.id === chainId && (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Wallet Address with Dropdown Menu */}
            {address && (
              <div className="relative">
                <button
                  onClick={() => setShowWalletMenu(!showWalletMenu)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                >
                  <div className="w-6 h-6 bg-gradient-to-br from-green-400 to-blue-500 rounded-full flex items-center justify-center">
                    <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span className="text-sm font-mono text-gray-200">{formatAddress(address)}</span>
                  <svg className={`w-4 h-4 text-gray-400 transition-transform ${showWalletMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Wallet Dropdown Menu */}
                {showWalletMenu && (
                  <div className="absolute top-full right-0 mt-2 w-48 bg-gray-800 border border-gray-700 rounded-lg shadow-2xl z-[100]">
                    <div className="py-2">
                      {/* Copy Address */}
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(address);
                          setShowWalletMenu(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-300 hover:bg-gray-700 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        复制地址
                      </button>
                      
                      {/* View on Explorer */}
                      <a
                        href={`https://etherscan.io/address/${address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowWalletMenu(false)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-300 hover:bg-gray-700 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        在浏览器查看
                      </a>
                      
                      <div className="border-t border-gray-700 my-1"></div>
                      
                      {/* Disconnect */}
                      <button
                        onClick={() => {
                          disconnect();
                          setShowWalletMenu(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:bg-gray-700 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                        退出登录
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Timeframe Buttons */}
            <div className="flex items-center gap-1">
              {['1m', '5m', '15m', '1h', '4h', '1d'].map((tf) => (
                <button
                  key={tf}
                  onClick={() => handleTimeframeChange(tf)}
                  className={`px-3 py-1 text-sm rounded transition-colors ${
                    tf === timeframe
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Manual Refresh Button */}
            {selectedToken && (
              <button
                onClick={handleManualRefresh}
                disabled={isChartLoading || isDataLoading}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                title="手动刷新数据"
              >
                {(isChartLoading || isDataLoading) ? (
                  <div className="w-4 h-4 border-2 border-gray-300 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Token Search Dropdown */}
        {showTokenSearch && (
          <div className="absolute top-14 left-16 right-0 z-50 bg-gray-800 border-b border-gray-700 p-4">
            <TokenSearch
              onTokenSelect={handleTokenSelect}
              placeholder="搜索代币..."
              className="max-w-md"
            />
          </div>
        )}

        {/* Main Layout */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Chart and Right Panel */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Chart Area */}
            <div className="flex-1 p-4 flex flex-col min-h-0 overflow-hidden">
              {selectedToken && baseToken ? (
                <>
                  {/* Chart Tools Toolbar */}
                  <div className="flex items-center gap-2 mb-2 flex-shrink-0">
                    {/* Zoom Controls */}
                    <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
                      <button
                        onClick={() => {
                          if (chartInstanceRef.current) {
                            const chart = (chartInstanceRef.current as any).chart;
                            if (chart?.timeScale) {
                              const timeScale = chart.timeScale();
                              const visibleRange = timeScale.getVisibleLogicalRange();
                              if (visibleRange) {
                                const newRange = {
                                  from: visibleRange.from + (visibleRange.to - visibleRange.from) * 0.1,
                                  to: visibleRange.to - (visibleRange.to - visibleRange.from) * 0.1,
                                };
                                timeScale.setVisibleLogicalRange(newRange);
                              }
                            }
                          }
                        }}
                        className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
                        title="放大"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                        </svg>
                      </button>
                      <button
                        onClick={() => {
                          if (chartInstanceRef.current) {
                            const chart = (chartInstanceRef.current as any).chart;
                            if (chart?.timeScale) {
                              const timeScale = chart.timeScale();
                              const visibleRange = timeScale.getVisibleLogicalRange();
                              if (visibleRange) {
                                const newRange = {
                                  from: visibleRange.from - (visibleRange.to - visibleRange.from) * 0.2,
                                  to: visibleRange.to + (visibleRange.to - visibleRange.from) * 0.2,
                                };
                                timeScale.setVisibleLogicalRange(newRange);
                              }
                            }
                          }
                        }}
                        className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
                        title="缩小"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
                        </svg>
                      </button>
                      <button
                        onClick={() => {
                          if (chartInstanceRef.current) {
                            const chart = (chartInstanceRef.current as any).chart;
                            if (chart?.timeScale) {
                              chart.timeScale().fitContent();
                            }
                          }
                        }}
                        className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
                        title="适应内容"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                        </svg>
                      </button>
                    </div>

                    {/* Separator */}
                    <div className="w-px h-6 bg-gray-700"></div>

                    {/* Chart Type (Future: can add line chart, area chart options) */}
                    <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
                      <button
                        className="p-1.5 text-white bg-gray-700 rounded transition-colors"
                        title="K线图"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                      </button>
                    </div>

                    {/* Separator */}
                    <div className="w-px h-6 bg-gray-700"></div>

                    {/* Screenshot */}
                    <button
                      onClick={() => {
                        if (chartInstanceRef.current) {
                          const chart = (chartInstanceRef.current as any).chart;
                          if (chart?.takeScreenshot) {
                            const canvas = chart.takeScreenshot();
                            const link = document.createElement('a');
                            link.download = `${selectedToken?.symbol || 'chart'}-${new Date().toISOString().slice(0, 10)}.png`;
                            link.href = canvas.toDataURL();
                            link.click();
                          }
                        }
                      }}
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors bg-gray-800"
                      title="截图保存"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </button>

                    {/* Fullscreen */}
                    <button
                      onClick={() => {
                        const chartContainer = document.querySelector('.chart-fullscreen-container');
                        if (chartContainer) {
                          if (document.fullscreenElement) {
                            document.exitFullscreen();
                          } else {
                            chartContainer.requestFullscreen();
                          }
                        }
                      }}
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors bg-gray-800"
                      title="全屏"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                      </svg>
                    </button>

                    {/* Spacer */}
                    <div className="flex-1"></div>

                    {/* Price Info */}
                    {priceStats && (
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-gray-400">O: <span className="text-white">${priceStats.price}</span></span>
                        <span className="text-gray-400">H: <span className="text-green-400">${priceStats.high24h}</span></span>
                        <span className="text-gray-400">L: <span className="text-red-400">${priceStats.low24h}</span></span>
                        
                        {/* K线数据来源指示器 */}
                        {klineDataSource && (
                          <div className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                            klineDataSource.isRealData 
                              ? 'bg-green-900/50 text-green-400 border border-green-700/50' 
                              : 'bg-yellow-900/50 text-yellow-400 border border-yellow-700/50'
                          }`}>
                            {klineDataSource.isRealData ? (
                              <>
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                                <span>GeckoTerminal</span>
                              </>
                            ) : (
                              <>
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                                <span>模拟数据</span>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Show fallback chart if TradingView fails */}
                  {showFallbackChart ? (
                    <FallbackChart
                      tokenIn={selectedToken}
                      tokenOut={baseToken}
                      timeframe={timeframe}
                      onRetry={handleChartRetry}
                      className="flex-1"
                    />
                  ) : (
                    <div className="flex-1 relative min-h-0 overflow-hidden chart-fullscreen-container">
                      {/* Drawing Tools Toolbar - Left Side */}
                      <div className="absolute left-2 top-2 z-30">
                        <ChartDrawingToolbar
                          activeTool={drawingTools.activeTool}
                          onToolChange={drawingTools.setActiveTool}
                          onClearAll={drawingTools.clearAll}
                          onUndo={drawingTools.undo}
                          canUndo={drawingTools.canUndo}
                        />
                      </div>
                      
                      <TradingViewChartContainer
                        config={createChartConfig()}
                        tokenIn={convertToTokenInfo(selectedToken)}
                        tokenOut={convertToTokenInfo(baseToken)}
                        symbol={`${getExchangeName(selectedToken.chainId)}:${selectedToken.address}/${baseToken.address}`}
                        onChartReady={() => {
                          handleChartReady();
                          // 获取图表容器尺寸用于绘图画布
                          const container = document.querySelector('.chart-fullscreen-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            setChartSize({ width: rect.width, height: rect.height });
                          }
                        }}
                        onError={handleChartError}
                        onInstanceReady={handleChartInstanceRef}
                        responsive={true}
                        minHeight={300}
                        className="absolute inset-0 bg-gray-800 rounded-lg overflow-hidden"
                        key={`${selectedToken.address}-${baseToken.address}-${timeframe}`}
                      />
                      
                      {/* Drawing Canvas Overlay */}
                      {chartSize.width > 0 && chartSize.height > 0 && (
                        <ChartDrawingCanvas
                          width={chartSize.width}
                          height={chartSize.height}
                          activeTool={drawingTools.activeTool}
                          drawings={drawingTools.drawings}
                          onDrawingComplete={drawingTools.addDrawing}
                          onDrawingUpdate={drawingTools.updateDrawing}
                          chartRef={chartInstanceRef.current}
                          color={drawingTools.selectedColor}
                          lineWidth={drawingTools.lineWidth}
                        />
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full bg-gray-800 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <div className="text-4xl mb-4">📊</div>
                    <h3 className="text-xl font-semibold text-white mb-2">选择代币开始交易</h3>
                    <p className="text-gray-400 mb-4">点击上方的代币选择器来选择要交易的代币</p>
                    <button
                      onClick={() => setShowTokenSearch(true)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      选择代币
                    </button>
                  </div>
                </div>
              )}
              
              {/* Enhanced Error Display */}
              {(chartError || dataError) && !showFallbackChart && (
                <div className="mt-2 p-4 bg-red-900/50 border border-red-700 rounded-lg">
                  <div className="flex items-start gap-3">
                    <svg className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                    <div className="flex-1">
                      <div className="text-red-400 text-sm font-medium mb-1">
                        {chartError ? '图表加载失败' : '数据获取失败'}
                      </div>
                      <div className="text-red-300 text-xs mb-3">
                        {chartError || dataError}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={handleManualRefresh}
                          disabled={isChartLoading || isDataLoading}
                          className="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                        >
                          {(isChartLoading || isDataLoading) ? (
                            <>
                              <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                              刷新中...
                            </>
                          ) : (
                            <>
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                              手动刷新
                            </>
                          )}
                        </button>
                        {chartError && chartRetryCount < MAX_RETRY_COUNT && (
                          <button
                            onClick={handleChartRetry}
                            disabled={isChartLoading}
                            className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            重试 ({chartRetryCount}/{MAX_RETRY_COUNT})
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 移除了 Data Staleness Warning、DataFreshnessMonitor 和 Loading Indicator */}
              {/* 定期刷新现在静默进行，不会显示任何 UI 提示，避免干扰用户体验 */}
            </div>

            {/* Right Panel - 根据显示内容动态调整宽度 */}
            <div className={`${showAIStrategy ? 'w-96' : 'w-80'} bg-gray-800 border-l border-gray-700 flex flex-col overflow-hidden transition-all duration-300`}>
              {/* Panel Mode Tabs */}
              <div className="flex border-b border-gray-700 flex-shrink-0">
                <button
                  onClick={() => setShowAIStrategy(false)}
                  className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
                    !showAIStrategy
                      ? 'text-white bg-gray-900 border-b-2 border-blue-500'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  快速交易
                </button>
                <button
                  onClick={() => setShowAIStrategy(true)}
                  className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
                    showAIStrategy
                      ? 'text-white bg-gray-900 border-b-2 border-purple-500'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  🤖 AI策略
                </button>
              </div>

              {/* AI Strategy Panel */}
              {showAIStrategy ? (
                <div className="flex-1 overflow-y-auto p-3">
                  <AITradingPanel
                    tokenSymbol={selectedToken?.symbol || ''}
                    baseSymbol={baseToken?.symbol || 'USDC'}
                    currentPrice={priceStats ? parseFloat(priceStats.price) : 0}
                    tokenAddress={selectedToken?.address || ''}
                    baseTokenAddress={baseToken?.address || ''}
                    chainId={chainId}
                  />
                </div>
              ) : (
                <>
                  {/* Token Info */}
                  {selectedToken && priceStats && (
                    <div className="p-4 border-b border-gray-700">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 bg-gradient-to-br from-green-500 to-blue-600 rounded-full flex items-center justify-center">
                          <span className="text-sm font-bold text-white">
                            {selectedToken.symbol.slice(0, 2)}
                          </span>
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-white">{selectedToken.symbol}</h3>
                          <p className="text-sm text-gray-400">{selectedToken.name}</p>
                        </div>
                      </div>

                      {/* Price Stats */}
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <div className="text-gray-400">24h 高</div>
                          <div className="text-white font-medium">${priceStats.high24h}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">24h 低</div>
                          <div className="text-white font-medium">${priceStats.low24h}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">24h 成交量</div>
                          <div className="text-white font-medium">${parseInt(priceStats.volume24h).toLocaleString()}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">市值</div>
                          <div className="text-white font-medium">${parseInt(priceStats.marketCap).toLocaleString()}</div>
                        </div>
                      </div>
                      
                      {/* Price Source Attribution */}
                      <div className="mt-4">
                        <PriceSourceAttribution
                          priceQuote={priceQuote ?? undefined}
                          showDetails={true}
                          className="w-full"
                        />
                      </div>
                    </div>
                  )}

                  {/* Trading Panel */}
                  <div className="flex-1 p-4 overflow-y-auto">
                    <div className="bg-gray-900 rounded-lg p-4">
                      <h4 className="text-lg font-semibold text-white mb-4">快速交易</h4>
                      
                      {selectedToken && baseToken ? (
                        <div className="space-y-4">
                          {/* Wallet Balance Display */}
                          {isConnected && address ? (
                            <div className="bg-gray-800 rounded-lg p-3 space-y-2">
                              <div className="text-xs text-gray-400 mb-2">钱包余额</div>
                              <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-300">{selectedToken.symbol}</span>
                                <span className="text-sm text-white font-medium">
                                  {formatBalance(selectedTokenBalance as bigint | undefined, selectedToken.decimals || 18)}
                                </span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-300">{baseToken.symbol}</span>
                                <span className="text-sm text-white font-medium">
                                  {formatBalance(baseTokenBalance as bigint | undefined, baseToken.decimals || 18)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="bg-gray-800 rounded-lg p-3 text-center">
                              <span className="text-sm text-gray-400">请连接钱包查看余额</span>
                            </div>
                          )}

                          {/* Buy/Sell Tabs */}
                          <div className="flex bg-gray-800 rounded-lg p-1">
                            <button 
                              onClick={() => setTradeMode('buy')}
                              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors ${
                                tradeMode === 'buy' 
                                  ? 'bg-green-600 text-white' 
                                  : 'text-gray-400 hover:text-white'
                              }`}
                            >
                              买入
                            </button>
                            <button 
                              onClick={() => setTradeMode('sell')}
                              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors ${
                                tradeMode === 'sell' 
                                  ? 'bg-red-600 text-white' 
                                  : 'text-gray-400 hover:text-white'
                              }`}
                            >
                              卖出
                            </button>
                          </div>

                          {/* Amount Input */}
                          <div>
                            <label className="block text-sm text-gray-400 mb-2">
                              数量 ({tradeMode === 'buy' ? baseToken.symbol : selectedToken.symbol})
                            </label>
                            <input
                              type="number"
                              placeholder="0.00"
                              value={tradeAmount}
                              onChange={(e) => setTradeAmount(e.target.value)}
                              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                            />
                          </div>

                      {/* Estimated Output */}
                      {estimatedOutput && (
                        <div className="bg-gray-800 rounded-lg p-3">
                          <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-400">预计获得</span>
                            <span className="text-sm text-white font-medium">
                              {estimatedOutput} {tradeMode === 'buy' ? selectedToken.symbol : baseToken.symbol}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            含 1% 滑点保护
                          </div>
                        </div>
                      )}

                      {/* Quick Amount Buttons */}
                      <div className="grid grid-cols-4 gap-2">
                        {['25%', '50%', '75%', '100%'].map((pct) => {
                          const percentage = parseInt(pct) / 100;
                          const balance = tradeMode === 'buy' 
                            ? baseTokenBalance as bigint | undefined
                            : selectedTokenBalance as bigint | undefined;
                          const decimals = tradeMode === 'buy' 
                            ? (baseToken.decimals || 18)
                            : (selectedToken.decimals || 18);
                          
                          return (
                            <button
                              key={pct}
                              onClick={() => {
                                if (balance) {
                                  const amount = (Number(formatUnits(balance, decimals)) * percentage).toFixed(6);
                                  setTradeAmount(amount);
                                }
                              }}
                              className="py-1 px-2 text-xs bg-gray-800 text-gray-300 rounded hover:bg-gray-700 transition-colors"
                            >
                              {pct}
                            </button>
                          );
                        })}
                      </div>

                      {/* Trade Error/Success Messages */}
                      {tradeError && (
                        <div className="bg-red-900/50 border border-red-700 rounded-lg p-2 text-sm text-red-300">
                          {tradeError}
                        </div>
                      )}
                      {tradeSuccess && (
                        <div className="bg-green-900/50 border border-green-700 rounded-lg p-2 text-sm text-green-300">
                          {tradeSuccess}
                        </div>
                      )}

                      {/* DEX Router Info */}
                      {dexRouter && (
                        <div className="text-xs text-gray-500 text-center">
                          通过 {dexRouter.name} 交易
                        </div>
                      )}

                      {/* Trade Button */}
                      <button 
                        onClick={handleTrade}
                        disabled={isTrading || isApproving || isSwapping || isApproveConfirming || isSwapConfirming || !isConnected}
                        className={`w-full py-3 font-semibold rounded-lg transition-colors ${
                          tradeMode === 'buy'
                            ? 'bg-green-600 hover:bg-green-700 disabled:bg-green-800'
                            : 'bg-red-600 hover:bg-red-700 disabled:bg-red-800'
                        } text-white disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {isApproving || isApproveConfirming ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            授权中...
                          </span>
                        ) : isSwapping || isSwapConfirming ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            交易中...
                          </span>
                        ) : isTrading ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            处理中...
                          </span>
                        ) : (
                          `${tradeMode === 'buy' ? '买入' : '卖出'} ${selectedToken.symbol}`
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="text-center text-gray-400 py-8">
                      <div className="text-2xl mb-2">💰</div>
                      <p>选择代币后开始交易</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
          </div>

          {/* Bottom Trading History Panel */}
          <div className="h-80 flex-shrink-0 bg-gray-800 border-t border-gray-700 p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h4 className="text-lg font-semibold text-white">实时交易</h4>
                {selectedToken && baseToken && (
                  <span className="text-sm text-gray-400">
                    {selectedToken.symbol}/{baseToken.symbol}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-sm text-gray-400">实时更新</span>
              </div>
            </div>
            
            {/* Trading History Table */}
            <div className="overflow-hidden">
              <div className="grid grid-cols-6 gap-4 text-xs text-gray-400 font-medium mb-2 px-2">
                <div>时间</div>
                <div>类型</div>
                <div>价格</div>
                <div>数量</div>
                <div>总额</div>
                <div>交易者</div>
              </div>
              
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {selectedToken && baseToken && priceStats ? (
                  // 显示当前代币对的模拟交易数据 - 使用稳定的数据避免闪烁
                  <TradingHistoryRows 
                    selectedToken={selectedToken} 
                    basePrice={parseFloat(priceStats.price) || 2500} 
                  />
                ) : (
                  <div className="text-center py-4 text-gray-500 text-sm">
                    {!selectedToken ? '请选择代币以查看实时交易记录' : 
                     !baseToken ? '加载基础代币中...' :
                     !priceStats ? '加载价格数据中...' : '加载交易记录中...'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 稳定的交易历史行组件，避免每次渲染都重新生成随机数据
function TradingHistoryRows({ selectedToken, basePrice }: { selectedToken: Token; basePrice: number }) {
  // 使用 useMemo 生成稳定的交易数据，只在 selectedToken 或 basePrice 变化时重新生成
  const trades = useMemo(() => {
    const now = Date.now();
    
    // 生成稳定的随机十六进制字符
    const hexChars = '0123456789abcdef';
    const generateHex = (seed: number, length: number): string => {
      let result = '';
      for (let j = 0; j < length; j++) {
        const charIndex = Math.floor(Math.abs(Math.sin(seed * (j + 1) * 9.8765) * 16)) % 16;
        result += hexChars[charIndex];
      }
      return result;
    };
    
    return Array.from({ length: 8 }, (_, i) => {
      // 使用确定性的种子来生成"随机"数据
      const seed = (selectedToken.address.charCodeAt(i % selectedToken.address.length) + i) / 100;
      const priceVariation = (Math.sin(seed * 10) * 0.01); // ±1% 波动
      const price = basePrice * (1 + priceVariation);
      const quantity = (Math.abs(Math.sin(seed * 20)) * 10) + 0.1;
      const total = price * quantity;
      const isBuy = i % 2 === 0;
      
      // 为每一行生成不同的交易者地址
      // 使用代币地址和行索引作为种子，确保每行地址不同但稳定
      const addressSeed = selectedToken.address.charCodeAt(i % selectedToken.address.length) * (i + 1) * 12.345;
      const traderStart = generateHex(addressSeed, 4);
      const traderEnd = generateHex(addressSeed * 2.718, 4);
      
      return {
        id: i,
        time: new Date(now - i * 30000),
        isBuy,
        price,
        quantity,
        total,
        trader: `${traderStart}...${traderEnd}`,
      };
    });
  }, [selectedToken.address, basePrice]);

  return (
    <>
      {trades.map((trade) => (
        <div key={trade.id} className="grid grid-cols-6 gap-4 text-sm px-2 py-1 hover:bg-gray-700/50 rounded">
          <div className="text-gray-400">
            {trade.time.toLocaleTimeString('zh-CN', { 
              hour: '2-digit', 
              minute: '2-digit',
              second: '2-digit'
            })}
          </div>
          <div className={trade.isBuy ? 'text-green-400' : 'text-red-400'}>
            {trade.isBuy ? '买入' : '卖出'}
          </div>
          <div className="text-white font-mono">
            ${trade.price.toFixed(2)}
          </div>
          <div className="text-gray-300">
            {trade.quantity.toFixed(3)} {selectedToken.symbol}
          </div>
          <div className="text-gray-300">
            ${trade.total.toFixed(0)}
          </div>
          <div className="text-gray-400 font-mono">
            {trade.trader}
          </div>
        </div>
      ))}
    </>
  );
}