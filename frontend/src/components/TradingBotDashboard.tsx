import { useState, useEffect } from 'react';
import { useAccount, useChainId, usePublicClient } from 'wagmi';
import { TokenApproval } from './TokenApproval';
import { DailyLimitSetting } from './DailyLimitSetting';
import { COMMON_TOKENS, TRADING_BOT_CONTRACT_ADDRESSES, ERC20_ABI } from '../config/tradingBotContract';

interface CustomToken {
  address: `0x${string}`;
  symbol: string;
  decimals: number;
  name?: string;
  isCustom?: boolean;
}

// 本地存储 key
const CUSTOM_TOKENS_KEY = 'trading_bot_custom_tokens';

export function TradingBotDashboard() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient();
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  const [customTokens, setCustomTokens] = useState<CustomToken[]>([]);
  const [activeTab, setActiveTab] = useState<'approval' | 'limits'>('approval');
  const [isAddingToken, setIsAddingToken] = useState(false);
  const [addTokenError, setAddTokenError] = useState<string | null>(null);
  const [showAddToken, setShowAddToken] = useState(false);

  const contractAddress = TRADING_BOT_CONTRACT_ADDRESSES[chainId];
  const tokens = COMMON_TOKENS[chainId] || [];

  // 从本地存储加载自定义代币
  useEffect(() => {
    const stored = localStorage.getItem(`${CUSTOM_TOKENS_KEY}_${chainId}`);
    if (stored) {
      try {
        setCustomTokens(JSON.parse(stored));
      } catch {
        setCustomTokens([]);
      }
    } else {
      setCustomTokens([]);
    }
  }, [chainId]);

  // 保存自定义代币到本地存储
  const saveCustomTokens = (tokens: CustomToken[]) => {
    localStorage.setItem(`${CUSTOM_TOKENS_KEY}_${chainId}`, JSON.stringify(tokens));
    setCustomTokens(tokens);
  };

  const handleAddCustomToken = async () => {
    if (!customTokenAddress || !customTokenAddress.startsWith('0x')) {
      setAddTokenError('请输入有效的合约地址');
      return;
    }

    // 检查是否已存在
    const allTokens = [...tokens, ...customTokens];
    if (allTokens.some(t => t.address.toLowerCase() === customTokenAddress.toLowerCase())) {
      setAddTokenError('该代币已存在');
      return;
    }

    setIsAddingToken(true);
    setAddTokenError(null);

    try {
      // 从链上获取代币信息
      const tokenAddress = customTokenAddress as `0x${string}`;
      
      const [symbol, decimals] = await Promise.all([
        publicClient?.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'symbol',
        }),
        publicClient?.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'decimals',
        }),
      ]);

      const newToken: CustomToken = {
        address: tokenAddress,
        symbol: symbol as string || 'UNKNOWN',
        decimals: Number(decimals) || 18,
        isCustom: true,
      };

      saveCustomTokens([...customTokens, newToken]);
      setCustomTokenAddress('');
      setShowAddToken(false);
    } catch (err) {
      console.error('Failed to fetch token info:', err);
      setAddTokenError('无法获取代币信息，请检查地址是否正确');
    } finally {
      setIsAddingToken(false);
    }
  };

  const handleRemoveCustomToken = (address: string) => {
    const updated = customTokens.filter(t => t.address.toLowerCase() !== address.toLowerCase());
    saveCustomTokens(updated);
  };

  if (!isConnected) {
    return (
      <div className="bg-gray-800 rounded-xl p-4 text-center">
        <p className="text-gray-400 text-sm">请先连接钱包</p>
      </div>
    );
  }

  if (!contractAddress || contractAddress === '0x0000000000000000000000000000000000000000') {
    return (
      <div className="bg-gray-800 rounded-xl p-4 text-center">
        <h3 className="text-white font-semibold mb-2">交易机器人授权</h3>
        <p className="text-yellow-400 text-sm">当前网络暂未部署合约</p>
        <p className="text-gray-500 text-xs mt-1">请切换到支持的网络</p>
      </div>
    );
  }

  const allTokens = [...tokens, ...customTokens];

  return (
    <div className="bg-gray-800 rounded-xl p-4 h-fit sticky top-20">
      <h3 className="text-lg font-bold text-white mb-3">代币授权管理</h3>
      
      {/* Tab Navigation */}
      <div className="flex gap-1 mb-3 bg-gray-900 rounded-lg p-1">
        <button
          onClick={() => setActiveTab('approval')}
          className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
            activeTab === 'approval'
              ? 'bg-blue-600 text-white'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          代币授权
        </button>
        <button
          onClick={() => setActiveTab('limits')}
          className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
            activeTab === 'limits'
              ? 'bg-blue-600 text-white'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          每日限额
        </button>
      </div>
      
      {/* Token List */}
      <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
        {allTokens.length === 0 ? (
          <p className="text-gray-500 text-center py-4 text-sm">暂无代币，请添加</p>
        ) : (
          allTokens.map((token) => (
            <div key={token.address} className="relative group">
              {activeTab === 'approval' ? (
                <TokenApproval
                  tokenAddress={token.address}
                  tokenSymbol={token.symbol}
                  tokenDecimals={token.decimals}
                  chainId={chainId}
                />
              ) : (
                <DailyLimitSetting
                  tokenAddress={token.address}
                  tokenSymbol={token.symbol}
                  tokenDecimals={token.decimals}
                  chainId={chainId}
                />
              )}
              {/* 自定义代币删除按钮 */}
              {(token as CustomToken).isCustom && (
                <button
                  onClick={() => handleRemoveCustomToken(token.address)}
                  className="absolute top-1 right-1 w-5 h-5 bg-red-600 text-white rounded-full text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                  title="移除代币"
                >
                  ✕
                </button>
              )}
            </div>
          ))
        )}
      </div>
      
      {/* Add Custom Token */}
      <div className="mt-3 pt-3 border-t border-gray-700">
        {showAddToken ? (
          <div className="space-y-2">
            <input
              type="text"
              value={customTokenAddress}
              onChange={(e) => {
                setCustomTokenAddress(e.target.value);
                setAddTokenError(null);
              }}
              placeholder="输入代币合约地址 (0x...)"
              className="w-full bg-gray-900 text-white rounded-lg px-3 py-2 text-sm border border-gray-700 focus:border-blue-500 focus:outline-none"
            />
            {addTokenError && (
              <p className="text-red-400 text-xs">{addTokenError}</p>
            )}
            <div className="flex gap-2">
              <button
                onClick={handleAddCustomToken}
                disabled={isAddingToken}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-3 py-1.5 rounded-lg text-sm transition-colors"
              >
                {isAddingToken ? '获取中...' : '添加'}
              </button>
              <button
                onClick={() => {
                  setShowAddToken(false);
                  setCustomTokenAddress('');
                  setAddTokenError(null);
                }}
                className="px-3 py-1.5 bg-gray-700 text-gray-300 rounded-lg text-sm hover:bg-gray-600 transition-colors"
              >
                取消
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowAddToken(true)}
            className="w-full py-2 border border-dashed border-gray-600 text-gray-400 rounded-lg hover:border-gray-500 hover:text-gray-300 text-sm transition-colors"
          >
            + 添加自定义代币
          </button>
        )}
      </div>
      
      {/* Info */}
      <div className="mt-3 p-2 bg-gray-900 rounded-lg">
        <p className="text-gray-500 text-xs">
          💡 授权后机器人可在限额内自动交易
        </p>
      </div>
    </div>
  );
}
