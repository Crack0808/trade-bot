import { useState } from 'react';
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from 'wagmi';
import { parseUnits, formatUnits } from 'viem';
import { TRADING_BOT_CONTRACT_ABI, TRADING_BOT_CONTRACT_ADDRESSES } from '../config/tradingBotContract';

interface DailyLimitSettingProps {
  tokenAddress: `0x${string}`;
  tokenSymbol: string;
  tokenDecimals: number;
  chainId: number;
}

export function DailyLimitSetting({ tokenAddress, tokenSymbol, tokenDecimals, chainId }: DailyLimitSettingProps) {
  const { address } = useAccount();
  const [limitAmount, setLimitAmount] = useState('');
  
  const contractAddress = TRADING_BOT_CONTRACT_ADDRESSES[chainId];
  
  // Read current daily limit
  const { data: currentLimit, refetch: refetchLimit } = useReadContract({
    address: contractAddress,
    abi: TRADING_BOT_CONTRACT_ABI,
    functionName: 'getDailyLimit',
    args: address ? [address, tokenAddress] : undefined,
  });

  // Read daily usage
  const { data: dailyUsage } = useReadContract({
    address: contractAddress,
    abi: TRADING_BOT_CONTRACT_ABI,
    functionName: 'getDailyUsage',
    args: address ? [address, tokenAddress] : undefined,
  });

  // Read remaining limit
  const { data: remainingLimit } = useReadContract({
    address: contractAddress,
    abi: TRADING_BOT_CONTRACT_ABI,
    functionName: 'getRemainingDailyLimit',
    args: address ? [address, tokenAddress] : undefined,
  });

  // Read revocation status
  const { data: isRevoked, refetch: refetchRevoked } = useReadContract({
    address: contractAddress,
    abi: TRADING_BOT_CONTRACT_ABI,
    functionName: 'isRevoked',
    args: address ? [address, tokenAddress] : undefined,
  });


  // Write contract
  const { writeContract, data: hash, isPending } = useWriteContract();
  
  // Wait for transaction
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const handleSetLimit = () => {
    if (!limitAmount || !contractAddress) return;
    
    const amount = parseUnits(limitAmount, tokenDecimals);
    
    writeContract({
      address: contractAddress,
      abi: TRADING_BOT_CONTRACT_ABI,
      functionName: 'setDailyLimit',
      args: [tokenAddress, amount],
    });
  };

  const handleRemoveLimit = () => {
    if (!contractAddress) return;
    
    writeContract({
      address: contractAddress,
      abi: TRADING_BOT_CONTRACT_ABI,
      functionName: 'setDailyLimit',
      args: [tokenAddress, BigInt(0)],
    });
  };

  const handleRevokeAuth = () => {
    if (!contractAddress) return;
    
    writeContract({
      address: contractAddress,
      abi: TRADING_BOT_CONTRACT_ABI,
      functionName: 'revokeAuthorization',
      args: [tokenAddress],
    });
  };

  const handleReauthorize = () => {
    if (!contractAddress) return;
    
    writeContract({
      address: contractAddress,
      abi: TRADING_BOT_CONTRACT_ABI,
      functionName: 'reauthorize',
      args: [tokenAddress],
    });
  };

  // Refetch after successful transaction
  if (isSuccess) {
    refetchLimit();
    refetchRevoked();
  }

  const formattedLimit = currentLimit 
    ? formatUnits(currentLimit as bigint, tokenDecimals)
    : '0';
  
  const formattedUsage = dailyUsage 
    ? formatUnits(dailyUsage as bigint, tokenDecimals)
    : '0';

  const formattedRemaining = remainingLimit 
    ? (remainingLimit === BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff')
        ? '无限制'
        : formatUnits(remainingLimit as bigint, tokenDecimals))
    : '0';

  const hasLimit = currentLimit && currentLimit !== BigInt(0);


  return (
    <div className="bg-gray-800 rounded-lg p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold text-white">{tokenSymbol} 每日限额</h3>
        {isRevoked && (
          <span className="bg-red-600 text-white text-xs px-2 py-1 rounded">已撤销</span>
        )}
      </div>
      
      <div className="grid grid-cols-3 gap-4 mb-4">
        <div>
          <p className="text-sm text-gray-400 mb-1">每日限额</p>
          <p className="text-white font-medium">
            {hasLimit ? `${parseFloat(formattedLimit).toFixed(4)} ${tokenSymbol}` : '未设置'}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-400 mb-1">今日已用</p>
          <p className="text-white font-medium">
            {parseFloat(formattedUsage).toFixed(4)} {tokenSymbol}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-400 mb-1">剩余额度</p>
          <p className="text-white font-medium">
            {typeof formattedRemaining === 'string' && formattedRemaining === '无限制' 
              ? formattedRemaining 
              : `${parseFloat(formattedRemaining as string).toFixed(4)} ${tokenSymbol}`}
          </p>
        </div>
      </div>
      
      <div className="flex gap-2 mb-3">
        <input
          type="number"
          value={limitAmount}
          onChange={(e) => setLimitAmount(e.target.value)}
          placeholder="输入每日限额"
          className="flex-1 bg-gray-700 text-white rounded px-3 py-2 text-sm"
        />
        <button
          onClick={handleSetLimit}
          disabled={isPending || isConfirming || !limitAmount}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
        >
          {isPending || isConfirming ? '处理中...' : '设置限额'}
        </button>
      </div>
      
      <div className="flex gap-2">
        <button
          onClick={handleRemoveLimit}
          disabled={isPending || isConfirming || !hasLimit}
          className="flex-1 bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
        >
          移除限额
        </button>
        {isRevoked ? (
          <button
            onClick={handleReauthorize}
            disabled={isPending || isConfirming}
            className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
          >
            重新授权
          </button>
        ) : (
          <button
            onClick={handleRevokeAuth}
            disabled={isPending || isConfirming}
            className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
          >
            撤销授权
          </button>
        )}
      </div>
      
      {hash && (
        <p className="text-xs text-gray-400 mt-2">
          交易哈希: {hash.slice(0, 10)}...{hash.slice(-8)}
        </p>
      )}
    </div>
  );
}
