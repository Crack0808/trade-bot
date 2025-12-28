import { useState } from 'react';
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from 'wagmi';
import { parseUnits, formatUnits } from 'viem';
import { ERC20_ABI, TRADING_BOT_CONTRACT_ADDRESSES } from '../config/tradingBotContract';

interface TokenApprovalProps {
  tokenAddress: `0x${string}`;
  tokenSymbol: string;
  tokenDecimals: number;
  chainId: number;
}

export function TokenApproval({ tokenAddress, tokenSymbol, tokenDecimals, chainId }: TokenApprovalProps) {
  const { address } = useAccount();
  const [approvalAmount, setApprovalAmount] = useState('');
  
  const contractAddress = TRADING_BOT_CONTRACT_ADDRESSES[chainId];
  
  // Read current allowance
  const { data: currentAllowance, refetch: refetchAllowance } = useReadContract({
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: address && contractAddress ? [address, contractAddress] : undefined,
  });

  // Read token balance
  const { data: balance } = useReadContract({
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
  });

  // Write contract for approval
  const { writeContract, data: hash, isPending } = useWriteContract();
  
  // Wait for transaction
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });


  const handleApprove = () => {
    if (!approvalAmount || !contractAddress) return;
    
    const amount = parseUnits(approvalAmount, tokenDecimals);
    
    writeContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [contractAddress, amount],
    });
  };

  const handleMaxApprove = () => {
    if (!contractAddress) return;
    
    // Approve max uint256
    writeContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [contractAddress, BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff')],
    });
  };

  const handleRevokeApproval = () => {
    if (!contractAddress) return;
    
    writeContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [contractAddress, BigInt(0)],
    });
  };

  // Refetch allowance after successful transaction
  if (isSuccess) {
    refetchAllowance();
  }

  const formattedAllowance = currentAllowance 
    ? formatUnits(currentAllowance as bigint, tokenDecimals)
    : '0';
  
  const formattedBalance = balance 
    ? formatUnits(balance as bigint, tokenDecimals)
    : '0';

  const isUnlimited = currentAllowance === BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');

  return (
    <div className="bg-gray-800 rounded-lg p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold text-white">{tokenSymbol} 授权</h3>
        <span className="text-sm text-gray-400">
          余额: {parseFloat(formattedBalance).toFixed(4)} {tokenSymbol}
        </span>
      </div>
      
      <div className="mb-3">
        <p className="text-sm text-gray-400 mb-1">当前授权额度:</p>
        <p className="text-white font-medium">
          {isUnlimited ? '无限制' : `${parseFloat(formattedAllowance).toFixed(4)} ${tokenSymbol}`}
        </p>
      </div>

      <div className="flex gap-2 mb-3">
        <input
          type="number"
          value={approvalAmount}
          onChange={(e) => setApprovalAmount(e.target.value)}
          placeholder="输入授权数量"
          className="flex-1 bg-gray-700 text-white rounded px-3 py-2 text-sm"
        />
        <button
          onClick={handleApprove}
          disabled={isPending || isConfirming || !approvalAmount}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
        >
          {isPending || isConfirming ? '处理中...' : '授权'}
        </button>
      </div>
      
      <div className="flex gap-2">
        <button
          onClick={handleMaxApprove}
          disabled={isPending || isConfirming}
          className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
        >
          无限授权
        </button>
        <button
          onClick={handleRevokeApproval}
          disabled={isPending || isConfirming || currentAllowance === BigInt(0)}
          className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-2 rounded text-sm"
        >
          撤销授权
        </button>
      </div>
      
      {hash && (
        <p className="text-xs text-gray-400 mt-2">
          交易哈希: {hash.slice(0, 10)}...{hash.slice(-8)}
        </p>
      )}
    </div>
  );
}
