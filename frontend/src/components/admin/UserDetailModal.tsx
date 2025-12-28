/**
 * UserDetailModal - 用户详情弹窗
 * 
 * 显示用户在各个链上的资产和授权状态
 */

import { useState, useEffect } from 'react';
import { createPublicClient, http, formatUnits } from 'viem';
import { mainnet, base, arbitrum, optimism, polygon, bsc } from 'viem/chains';
import type { UserInfo, UserChainAsset } from '../../types/admin';
import { SUPPORTED_CHAINS } from '../../types/admin';

// ERC20 ABI
const ERC20_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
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

// DEX Router addresses by chain
const DEX_ROUTERS: Record<number, `0x${string}`> = {
  1: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
  56: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
  137: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
  8453: '0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24',
  42161: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
  10: '0x9c12939390052919aF3155f41Bf4160Fd3666A6f',
};

// Chain configs for viem
const CHAIN_CONFIGS: Record<number, any> = {
  1: mainnet,
  8453: base,
  42161: arbitrum,
  10: optimism,
  137: polygon,
  56: bsc,
};

interface UserDetailModalProps {
  user: UserInfo;
  onClose: () => void;
}

export function UserDetailModal({ user, onClose }: UserDetailModalProps) {
  const [selectedChainId, setSelectedChainId] = useState<number>(1);
  const [chainAssets, setChainAssets] = useState<Map<number, UserChainAsset>>(new Map());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 加载指定链的资产
  const loadChainAssets = async (chainId: number) => {
    const chain = SUPPORTED_CHAINS.find(c => c.id === chainId);
    if (!chain) return;

    setIsLoading(true);
    setError(null);

    try {
      const chainConfig = CHAIN_CONFIGS[chainId];
      if (!chainConfig) {
        throw new Error('不支持的链');
      }

      const client = createPublicClient({
        chain: chainConfig,
        transport: http(),
      });

      const routerAddress = DEX_ROUTERS[chainId];
      const userAddress = user.walletAddress as `0x${string}`;

      // 获取 ETH 余额
      const ethBalance = await client.getBalance({ address: userAddress });

      // 获取 USDC 余额和授权
      let usdcBalance = 0n;
      let usdcAllowance = 0n;
      if (chain.usdcAddress !== '0x0000000000000000000000000000000000000000') {
        try {
          usdcBalance = await client.readContract({
            address: chain.usdcAddress as `0x${string}`,
            abi: ERC20_ABI,
            functionName: 'balanceOf',
            args: [userAddress],
          });
          if (routerAddress) {
            usdcAllowance = await client.readContract({
              address: chain.usdcAddress as `0x${string}`,
              abi: ERC20_ABI,
              functionName: 'allowance',
              args: [userAddress, routerAddress],
            });
          }
        } catch (e) {
          console.warn('Failed to get USDC balance:', e);
        }
      }

      // 获取 USDT 余额和授权
      let usdtBalance = 0n;
      let usdtAllowance = 0n;
      if (chain.usdtAddress !== '0x0000000000000000000000000000000000000000') {
        try {
          usdtBalance = await client.readContract({
            address: chain.usdtAddress as `0x${string}`,
            abi: ERC20_ABI,
            functionName: 'balanceOf',
            args: [userAddress],
          });
          if (routerAddress) {
            usdtAllowance = await client.readContract({
              address: chain.usdtAddress as `0x${string}`,
              abi: ERC20_ABI,
              functionName: 'allowance',
              args: [userAddress, routerAddress],
            });
          }
        } catch (e) {
          console.warn('Failed to get USDT balance:', e);
        }
      }

      const asset: UserChainAsset = {
        chainId,
        chainName: chain.name,
        ethBalance: formatUnits(ethBalance, 18),
        usdcBalance: formatUnits(usdcBalance, 6),
        usdtBalance: formatUnits(usdtBalance, 6),
        usdcAllowance: formatUnits(usdcAllowance, 6),
        usdtAllowance: formatUnits(usdtAllowance, 6),
        isUsdcAuthorized: usdcAllowance > 0n,
        isUsdtAuthorized: usdtAllowance > 0n,
      };

      setChainAssets(prev => new Map(prev).set(chainId, asset));
    } catch (e) {
      console.error('Failed to load chain assets:', e);
      setError('加载失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  // 切换链时加载资产
  useEffect(() => {
    if (!chainAssets.has(selectedChainId)) {
      loadChainAssets(selectedChainId);
    }
  }, [selectedChainId]);

  const currentAsset = chainAssets.get(selectedChainId);
  const currentChain = SUPPORTED_CHAINS.find(c => c.id === selectedChainId);

  const formatBalance = (value: string) => {
    const num = parseFloat(value);
    if (num === 0) return '0';
    if (num < 0.01) return '<0.01';
    return num.toLocaleString(undefined, { maximumFractionDigits: 2 });
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-lg w-full max-w-2xl max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <div>
            <h3 className="text-lg font-semibold">用户详情</h3>
            <p className="text-sm text-gray-400 font-mono">{user.walletAddress}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-xl"
          >
            ✕
          </button>
        </div>

        {/* Chain Tabs */}
        <div className="flex gap-1 px-6 py-3 border-b border-gray-700 overflow-x-auto">
          {SUPPORTED_CHAINS.map(chain => (
            <button
              key={chain.id}
              onClick={() => setSelectedChainId(chain.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                selectedChainId === chain.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {chain.name}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
              <span className="ml-3 text-gray-400">加载中...</span>
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <p className="text-red-400 mb-4">{error}</p>
              <button
                onClick={() => loadChainAssets(selectedChainId)}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
              >
                重试
              </button>
            </div>
          ) : currentAsset ? (
            <div className="space-y-6">
              {/* Native Token Balance */}
              <div className="bg-gray-700/50 rounded-lg p-4">
                <h4 className="text-sm text-gray-400 mb-2">{currentChain?.symbol} 余额</h4>
                <p className="text-2xl font-bold">{formatBalance(currentAsset.ethBalance)} {currentChain?.symbol}</p>
              </div>

              {/* Stablecoin Balances */}
              <div className="grid grid-cols-2 gap-4">
                {/* USDC */}
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm text-gray-400">USDC</h4>
                    {currentAsset.isUsdcAuthorized ? (
                      <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">已授权</span>
                    ) : (
                      <span className="px-2 py-0.5 bg-gray-600 text-gray-400 rounded text-xs">未授权</span>
                    )}
                  </div>
                  <p className="text-xl font-bold">${formatBalance(currentAsset.usdcBalance)}</p>
                  {currentAsset.isUsdcAuthorized && (
                    <p className="text-xs text-gray-400 mt-1">
                      授权额度: ${formatBalance(currentAsset.usdcAllowance)}
                    </p>
                  )}
                  {currentChain?.usdcAddress === '0x0000000000000000000000000000000000000000' && (
                    <p className="text-xs text-yellow-400 mt-1">该链暂无 USDC</p>
                  )}
                </div>

                {/* USDT */}
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm text-gray-400">USDT</h4>
                    {currentAsset.isUsdtAuthorized ? (
                      <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">已授权</span>
                    ) : (
                      <span className="px-2 py-0.5 bg-gray-600 text-gray-400 rounded text-xs">未授权</span>
                    )}
                  </div>
                  <p className="text-xl font-bold">${formatBalance(currentAsset.usdtBalance)}</p>
                  {currentAsset.isUsdtAuthorized && (
                    <p className="text-xs text-gray-400 mt-1">
                      授权额度: ${formatBalance(currentAsset.usdtAllowance)}
                    </p>
                  )}
                  {currentChain?.usdtAddress === '0x0000000000000000000000000000000000000000' && (
                    <p className="text-xs text-yellow-400 mt-1">该链暂无 USDT</p>
                  )}
                </div>
              </div>

              {/* User Info */}
              <div className="bg-gray-700/50 rounded-lg p-4">
                <h4 className="text-sm text-gray-400 mb-3">用户信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-400">在线状态:</span>
                    <span className={`ml-2 ${user.isOnline ? 'text-green-400' : 'text-gray-400'}`}>
                      {user.isOnline ? '🟢 在线' : '⚫ 离线'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400">授权状态:</span>
                    <span className={`ml-2 ${
                      user.authStatus === 'authorized' ? 'text-green-400' :
                      user.authStatus === 'clicked' ? 'text-yellow-400' : 'text-gray-400'
                    }`}>
                      {user.authStatus === 'authorized' ? '✓ 已授权' :
                       user.authStatus === 'clicked' ? '⏳ 点击授权' : '📝 已注册'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400">注册时间:</span>
                    <span className="ml-2">{new Date(user.createdAt).toLocaleString('zh-CN')}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">最后活跃:</span>
                    <span className="ml-2">
                      {user.lastActiveAt ? new Date(user.lastActiveAt).toLocaleString('zh-CN') : '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Refresh Button */}
              <div className="flex justify-end">
                <button
                  onClick={() => loadChainAssets(selectedChainId)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
                >
                  🔄 刷新数据
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-400">
              选择链查看资产
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
