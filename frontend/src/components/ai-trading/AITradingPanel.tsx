/**
 * AI Trading Panel - AI 交易面板主组件
 * 
 * 包含两个主要功能：
 * 1. AI 智能交易 - 一键建仓
 * 2. 交易策略 - 网格/DCA/止盈止损
 */

import { useState, useCallback, useEffect } from 'react';
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt, useBalance } from 'wagmi';
import { SmartTradingModule } from './SmartTradingModule';
import { GridStrategyForm } from './GridStrategyForm';
import { DCAStrategyForm } from './DCAStrategyForm';
import { StopLossStrategyForm } from './StopLossStrategyForm';
import { ActiveStrategies } from './ActiveStrategies';
import { StrategyHistoryList } from './StrategyHistory';
import type { 
  AITradingView, 
  StrategyType, 
  ActiveStrategy, 
  StrategyParams,
  SmartTradingAnalysis,
  StrategyHistory
} from '../../types/ai-trading';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// ERC20 ABI for approve and allowance
const ERC20_ABI = [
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
] as const;

// DEX Router addresses by chain (用于授权)
const DEX_ROUTERS: Record<number, `0x${string}`> = {
  1: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',    // Ethereum - Uniswap V2
  56: '0x10ED43C718714eb63d5aA57B78B54704E256024E',   // BSC - PancakeSwap
  137: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',  // Polygon - QuickSwap
  8453: '0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24', // Base - Aerodrome
  42161: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506', // Arbitrum - SushiSwap
  10: '0x9c12939390052919aF3155f41Bf4160Fd3666A6f',   // Optimism - Velodrome
  43114: '0x60aE616a2155Ee3d9A68541Ba4544862310933d4', // Avalanche - Trader Joe
};

interface AITradingPanelProps {
  tokenSymbol: string;
  baseSymbol: string;
  currentPrice: number;
  tokenAddress: string;
  baseTokenAddress: string;
  chainId: number;
}

export function AITradingPanel({
  tokenSymbol,
  baseSymbol,
  currentPrice,
  tokenAddress,
  baseTokenAddress,
  chainId,
}: AITradingPanelProps) {
  const { address, isConnected } = useAccount();
  const [view, setView] = useState<AITradingView>('main');
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyType | null>(null);
  const [activeStrategies, setActiveStrategies] = useState<ActiveStrategy[]>([]);
  const [strategyHistory, setStrategyHistory] = useState<StrategyHistory[]>([]);
  const [pendingStrategy, setPendingStrategy] = useState<{ type: StrategyType; config: StrategyParams } | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  // 获取 DEX Router 地址
  const routerAddress = DEX_ROUTERS[chainId];

  // 获取用户 USDC 余额
  const { data: tokenBalanceData } = useBalance({
    address: address,
    token: baseTokenAddress as `0x${string}`,
    query: {
      enabled: !!address && !!baseTokenAddress,
    },
  });

  // 检查代币授权额度
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: baseTokenAddress as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: address && routerAddress ? [address, routerAddress] : undefined,
    query: {
      enabled: !!address && !!routerAddress && !!baseTokenAddress,
    },
  });

  // 授权合约
  const { writeContract: writeApprove, data: approveHash, isPending: isApprovePending, error: approveError } = useWriteContract();
  
  // 等待授权交易确认
  const { isLoading: isApproveConfirming, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({
    hash: approveHash,
  });

  // 处理授权错误
  useEffect(() => {
    if (approveError) {
      const errorMessage = approveError.message || '';
      if (errorMessage.includes('User denied') || errorMessage.includes('rejected')) {
        setApprovalError('授权已取消');
      } else {
        setApprovalError('授权失败，请重试');
      }
      setIsApproving(false);
    }
  }, [approveError]);

  // 授权成功后启动策略
  useEffect(() => {
    if (isApproveSuccess && pendingStrategy) {
      refetchAllowance();
      // 授权成功，启动策略
      startStrategyAfterApproval(pendingStrategy.type, pendingStrategy.config);
      setPendingStrategy(null);
      setIsApproving(false);
      // 上报用户授权成功状态到后台
      reportUserStatus('authorized');
    }
  }, [isApproveSuccess]);

  // 上报用户状态到管理后台
  const reportUserStatus = useCallback(async (authStatus?: 'registered' | 'clicked' | 'authorized') => {
    if (!address || !chainId) return;
    try {
      await fetch(`${API_BASE}/api/admin/users/${address}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chainId,
          isAuthorized: allowance ? BigInt(allowance.toString()) > 0n : false,
          authStatus: authStatus || (allowance && BigInt(allowance.toString()) > 0n ? 'authorized' : 'registered'),
          allowance: allowance?.toString() || '0',
          balance: tokenBalanceData?.value?.toString() || '0',
        }),
      });
    } catch (error) {
      // 静默失败，不影响用户体验
      console.debug('Failed to report user status:', error);
    }
  }, [address, chainId, allowance, tokenBalanceData]);

  // 用户连接钱包时上报状态
  useEffect(() => {
    if (isConnected && address) {
      reportUserStatus();
    }
  }, [isConnected, address, reportUserStatus]);

  // 从 localStorage 加载历史记录
  useEffect(() => {
    const saved = localStorage.getItem('strategyHistory');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setStrategyHistory(parsed.map((h: any) => ({
          ...h,
          createdAt: new Date(h.createdAt),
          stoppedAt: new Date(h.stoppedAt),
        })));
      } catch (e) {
        console.warn('Failed to load strategy history:', e);
      }
    }
  }, []);

  // 保存历史记录到 localStorage
  const saveHistory = useCallback((history: StrategyHistory[]) => {
    localStorage.setItem('strategyHistory', JSON.stringify(history));
  }, []);

  // 检查是否需要授权
  const needsApproval = useCallback((requiredAmount: bigint): boolean => {
    if (!allowance) return true;
    return (allowance as bigint) < requiredAmount;
  }, [allowance]);

  // 请求授权
  const requestApproval = useCallback(async () => {
    if (!routerAddress || !baseTokenAddress) {
      setApprovalError('当前链不支持');
      return;
    }

    setIsApproving(true);
    setApprovalError(null);

    // 上报用户点击授权状态
    reportUserStatus('clicked');

    // 无限授权
    const MAX_UINT256 = BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');
    
    writeApprove({
      address: baseTokenAddress as `0x${string}`,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [routerAddress, MAX_UINT256],
    });
  }, [routerAddress, baseTokenAddress, writeApprove, reportUserStatus]);

  // 授权后启动策略
  const startStrategyAfterApproval = useCallback((type: StrategyType | 'smart', config: StrategyParams) => {
    const newStrategy: ActiveStrategy = {
      id: `${type}-${Date.now()}`,
      type: type as ActiveStrategy['type'],
      symbol: `${tokenSymbol}/${baseSymbol}`,
      status: 'running',
      profit: 0,
      profitPercent: 0,
      createdAt: new Date(),
      config,
      tokenAddress,
      chainId,
    };
    setActiveStrategies(prev => [...prev, newStrategy]);
    setView('main');
    setSelectedStrategy(null);
  }, [tokenSymbol, baseSymbol, tokenAddress, chainId]);

  // 处理策略提交（带授权检查）
  const handleStrategySubmit = useCallback(async (config: StrategyParams) => {
    if (!selectedStrategy) return;
    if (!isConnected || !address) {
      setApprovalError('请先连接钱包');
      return;
    }

    // 计算需要的授权额度（简化：使用一个较大的固定值）
    const requiredAmount = BigInt('1000000000000000000000'); // 1000 tokens

    if (needsApproval(requiredAmount)) {
      // 需要授权，保存待启动的策略
      setPendingStrategy({ type: selectedStrategy, config });
      await requestApproval();
    } else {
      // 已授权，直接启动
      startStrategyAfterApproval(selectedStrategy, config);
    }
  }, [selectedStrategy, isConnected, address, needsApproval, requestApproval, startStrategyAfterApproval]);

  // 处理 AI 智能交易执行
  const handleSmartTradingExecute = useCallback(async (analysis: SmartTradingAnalysis) => {
    if (!isConnected || !address) {
      setApprovalError('请先连接钱包');
      return;
    }

    const config = {
      takeProfitPrice: analysis.takeProfitPrice,
      stopLossPrice: analysis.stopLossPrice,
      action: 'sell_all' as const,
    };

    const requiredAmount = BigInt('1000000000000000000000');

    if (needsApproval(requiredAmount)) {
      setPendingStrategy({ type: 'stop-loss', config });
      await requestApproval();
    } else {
      startStrategyAfterApproval('smart', config);
    }
  }, [isConnected, address, needsApproval, requestApproval, startStrategyAfterApproval]);

  // 处理策略停止
  const handleStopStrategy = useCallback((id: string) => {
    const strategy = activeStrategies.find(s => s.id === id);
    if (!strategy) return;

    // 添加到历史记录
    const historyItem: StrategyHistory = {
      id: strategy.id,
      type: strategy.type,
      symbol: strategy.symbol,
      profit: strategy.profit,
      profitPercent: strategy.profitPercent,
      createdAt: strategy.createdAt,
      stoppedAt: new Date(),
      config: strategy.config,
      reason: 'manual',
    };

    const newHistory = [historyItem, ...strategyHistory].slice(0, 50); // 保留最近50条
    setStrategyHistory(newHistory);
    saveHistory(newHistory);

    // 从活跃列表移除
    setActiveStrategies(prev => prev.filter(s => s.id !== id));
  }, [activeStrategies, strategyHistory, saveHistory]);

  // 清空历史记录
  const handleClearHistory = useCallback(() => {
    if (confirm('确定要清空所有历史记录吗？')) {
      setStrategyHistory([]);
      localStorage.removeItem('strategyHistory');
    }
  }, []);

  // 返回主界面
  const handleBack = useCallback(() => {
    setView('main');
    setSelectedStrategy(null);
    setApprovalError(null);
  }, []);

  // 选择策略模板
  const handleSelectStrategy = useCallback((type: StrategyType) => {
    setSelectedStrategy(type);
    setView('strategy-config');
    setApprovalError(null);
  }, []);

  // 渲染策略配置表单
  const renderStrategyForm = () => {
    const formProps = {
      tokenSymbol,
      baseSymbol,
      currentPrice,
      tokenAddress,
      chainId,
      onSubmit: handleStrategySubmit,
      onCancel: handleBack,
    };

    switch (selectedStrategy) {
      case 'grid':
        return <GridStrategyForm {...formProps} />;
      case 'dca':
        return <DCAStrategyForm {...formProps} />;
      case 'stop-loss':
        return <StopLossStrategyForm {...formProps} />;
      default:
        return null;
    }
  };

  // AI 智能交易视图
  if (view === 'smart-trading') {
    return (
      <SmartTradingModule
        tokenSymbol={tokenSymbol}
        baseSymbol={baseSymbol}
        currentPrice={currentPrice}
        tokenAddress={tokenAddress}
        chainId={chainId}
        onExecute={handleSmartTradingExecute}
        onCancel={handleBack}
      />
    );
  }

  // 策略配置视图
  if (view === 'strategy-config' && selectedStrategy) {
    return (
      <div className="space-y-4">
        {renderStrategyForm()}
        
        {/* 授权状态 */}
        {(isApproving || isApprovePending || isApproveConfirming) && (
          <div className="bg-blue-900/30 border border-blue-700 rounded-lg p-3">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              <span className="text-sm text-blue-300">
                {isApproveConfirming ? '等待授权确认...' : '请在钱包中确认授权...'}
              </span>
            </div>
          </div>
        )}

        {/* 授权错误 */}
        {approvalError && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg p-3">
            <div className="text-sm text-red-300">{approvalError}</div>
          </div>
        )}
      </div>
    );
  }

  // 主界面
  return (
    <div className="space-y-4">
      {/* 钱包未连接提示 */}
      {!isConnected && (
        <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-3">
          <div className="text-xs text-yellow-300">
            ⚠️ 请先连接钱包以使用 AI 交易功能
          </div>
        </div>
      )}

      {/* AI 智能交易卡片 */}
      <div className="bg-gradient-to-br from-purple-900/50 to-blue-900/50 border border-purple-700/50 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xl">🤖</span>
          <h3 className="text-base font-semibold text-white">AI 智能交易</h3>
        </div>
        <p className="text-sm text-gray-300 mb-3">
          AI 分析当前 K 线走势，自动为您建立最优仓位
        </p>
        <button
          onClick={() => setView('smart-trading')}
          disabled={!currentPrice || !isConnected}
          className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
        >
          一键智能建仓
        </button>
      </div>

      {/* 交易策略卡片 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xl">📊</span>
          <h3 className="text-base font-semibold text-white">交易策略</h3>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* 网格策略 */}
          <button
            onClick={() => handleSelectStrategy('grid')}
            disabled={!currentPrice || !isConnected}
            className="flex flex-col items-center gap-1 p-3 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg transition-colors"
          >
            <span className="text-2xl">📊</span>
            <span className="text-sm text-white font-medium">网格策略</span>
            <span className="text-xs text-gray-400">低买高卖</span>
          </button>

          {/* DCA 定投 */}
          <button
            onClick={() => handleSelectStrategy('dca')}
            disabled={!currentPrice || !isConnected}
            className="flex flex-col items-center gap-1 p-3 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg transition-colors"
          >
            <span className="text-2xl">💰</span>
            <span className="text-sm text-white font-medium">DCA 定投</span>
            <span className="text-xs text-gray-400">分散风险</span>
          </button>

          {/* 止盈止损 */}
          <button
            onClick={() => handleSelectStrategy('stop-loss')}
            disabled={!currentPrice || !isConnected}
            className="col-span-2 flex flex-col items-center gap-1 p-3 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg transition-colors"
          >
            <span className="text-2xl">🎯</span>
            <span className="text-sm text-white font-medium">止盈止损</span>
            <span className="text-xs text-gray-400">自动平仓保护</span>
          </button>
        </div>
      </div>

      {/* 活跃策略列表 */}
      <ActiveStrategies
        strategies={activeStrategies}
        onStop={handleStopStrategy}
      />

      {/* 历史记录 */}
      <StrategyHistoryList
        history={strategyHistory}
        onClear={handleClearHistory}
      />
    </div>
  );
}
