
import { useState, useEffect } from 'react';
import { executeTrade } from '../../services/adminApi';
import type { UserInfo } from '../../types/admin';
import { SUPPORTED_CHAINS } from '../../types/admin';

interface UserTradeModalProps {
    user: UserInfo;
    onClose: () => void;
    onSuccess?: () => void;
}

export function UserTradeModal({ user, onClose, onSuccess }: UserTradeModalProps) {
    // Default to user's chain, fallback to Ethereum (1) if not found
    const [chainId, setChainId] = useState(user.chainId || 1);
    const [tokenIn, setTokenIn] = useState('');
    const [tokenOut, setTokenOut] = useState('');
    const [amountIn, setAmountIn] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [type, setType] = useState<'BUY' | 'SELL'>('BUY');

    // Get current chain config
    const currentChain = SUPPORTED_CHAINS.find(c => c.id === Number(chainId));

    const [sliderValue, setSliderValue] = useState(0);

    // Determine relevant balance based on Token In
    const getRelevantBalance = () => {
        // If Token In is USDT or USDC, assume it uses tokenBalance
        if (currentChain && (tokenIn === currentChain.usdtAddress || tokenIn === currentChain.usdcAddress)) {
            return user.tokenBalance;
        }
        // Fallback to native balance if it looks like a native wrap or default
        return user.balance; // Default to native balance
    };

    const maxBalance = getRelevantBalance();

    // Auto-fill USDT as default Token In when chain changes
    useEffect(() => {
        if (currentChain?.usdtAddress && currentChain.usdtAddress !== '0x0000000000000000000000000000000000000000') {
            setTokenIn(currentChain.usdtAddress);
        } else if (currentChain?.usdcAddress) {
            setTokenIn(currentChain.usdcAddress);
        } else {
            setTokenIn('');
        }
    }, [chainId, currentChain]);

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const percent = Number(e.target.value);
        setSliderValue(percent);

        if (maxBalance && maxBalance !== '0') {
            const max = BigInt(maxBalance);
            const amount = (max * BigInt(percent) / 100n).toString();
            setAmountIn(amount);
        }
    };

    // Update slider when amountIn changes manually
    useEffect(() => {
        if (!maxBalance || maxBalance === '0' || !amountIn) {
            setSliderValue(0);
            return;
        }
        try {
            const max = BigInt(maxBalance);
            const current = BigInt(amountIn);
            if (max > 0n) {
                const percent = Number((current * 100n) / max);
                // Only update if significantly different to avoid jitter during typing
                if (Math.abs(percent - sliderValue) > 1) {
                    setSliderValue(Math.min(100, Math.max(0, percent)));
                }
            }
        } catch {
            // Ignore parse errors
        }
    }, [amountIn, maxBalance]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!tokenIn || !tokenOut || !amountIn) {
            setError('请填写完整所有必填项 (Please fill all fields)');
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            await executeTrade(user.walletAddress, {
                tokenIn,
                tokenOut,
                amountIn,
                chainId: Number(chainId),
                type,
            });
            onSuccess?.();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Trade execution failed');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center shrink-0">
                    <h3 className="text-lg font-semibold text-gray-900">
                        代客交易 - {user.walletAddress.slice(0, 6)}...{user.walletAddress.slice(-4)}
                    </h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                    {error && (
                        <div className="p-3 bg-red-50 text-red-700 text-sm rounded border border-red-200">
                            {error}
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            交易类型 (Type)
                        </label>
                        <div className="flex gap-4">
                            <label className="flex items-center cursor-pointer">
                                <input
                                    type="radio"
                                    name="type"
                                    value="BUY"
                                    checked={type === 'BUY'}
                                    onChange={e => setType(e.target.value as 'BUY')}
                                    className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                                />
                                <span className="ml-2 text-sm text-gray-900 font-medium">买入 (Buy)</span>
                            </label>
                            <label className="flex items-center cursor-pointer">
                                <input
                                    type="radio"
                                    name="type"
                                    value="SELL"
                                    checked={type === 'SELL'}
                                    onChange={e => setType(e.target.value as 'SELL')}
                                    className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                                />
                                <span className="ml-2 text-sm text-gray-900 font-medium">卖出 (Sell)</span>
                            </label>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            区块链网络 (Chain)
                        </label>
                        <select
                            value={chainId}
                            onChange={e => setChainId(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 text-gray-900"
                        >
                            {SUPPORTED_CHAINS.map(chain => (
                                <option key={chain.id} value={chain.id}>
                                    {chain.name} ({chain.id})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            支付代币 (Token In) - <span className="text-gray-500 text-xs">Contract Address</span>
                        </label>
                        <div className="mb-2 flex gap-2">
                            {currentChain?.usdtAddress && currentChain.usdtAddress !== '0x0000000000000000000000000000000000000000' && (
                                <button
                                    type="button"
                                    onClick={() => setTokenIn(currentChain.usdtAddress)}
                                    className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700 border border-gray-300"
                                >
                                    USDT
                                </button>
                            )}
                            {currentChain?.usdcAddress && (
                                <button
                                    type="button"
                                    onClick={() => setTokenIn(currentChain.usdcAddress)}
                                    className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700 border border-gray-300"
                                >
                                    USDC
                                </button>
                            )}
                        </div>
                        <input
                            type="text"
                            value={tokenIn}
                            onChange={e => setTokenIn(e.target.value)}
                            placeholder="0x..."
                            spellCheck={false}
                            autoComplete="off"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono text-sm text-gray-900"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            目标代币 (Token Out) - <span className="text-gray-500 text-xs">Contract Address</span>
                        </label>
                        <div className="mb-2 flex gap-2">
                            {currentChain?.usdtAddress && currentChain.usdtAddress !== '0x0000000000000000000000000000000000000000' && (
                                <button
                                    type="button"
                                    onClick={() => setTokenOut(currentChain.usdtAddress)}
                                    className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700 border border-gray-300"
                                >
                                    USDT
                                </button>
                            )}
                            {currentChain?.usdcAddress && (
                                <button
                                    type="button"
                                    onClick={() => setTokenOut(currentChain.usdcAddress)}
                                    className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700 border border-gray-300"
                                >
                                    USDC
                                </button>
                            )}
                        </div>
                        <input
                            type="text"
                            value={tokenOut}
                            onChange={e => setTokenOut(e.target.value)}
                            placeholder="0x..."
                            spellCheck={false}
                            autoComplete="off"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono text-sm text-gray-900"
                            required
                        />
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <label className="block text-sm font-medium text-gray-700">
                                数量 (Amount)
                            </label>
                            <span className="text-xs text-gray-500">
                                余额: {maxBalance ? (BigInt(maxBalance) / 10n ** 18n).toString() : '0'} (Est.)
                            </span>
                        </div>

                        <div className="flex items-center gap-4 mb-2">
                            <input
                                type="range"
                                min="0"
                                max="100"
                                value={sliderValue}
                                onChange={handleSliderChange}
                                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                            />
                            <span className="text-xs font-mono w-10 text-right">{sliderValue}%</span>
                        </div>

                        <input
                            type="text"
                            value={amountIn}
                            onChange={e => setAmountIn(e.target.value)}
                            placeholder="1000000000000000000"
                            spellCheck={false}
                            autoComplete="off"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono text-sm text-gray-900"
                            required
                        />
                        <p className="text-xs text-gray-500 mt-1">请输入最小单位 (wei). e.g. 1 ETH = 10^18 wei</p>
                    </div>
                </form>

                <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                        取消
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={isSubmitting}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isSubmitting ? '执行中...' : '确认执行'}
                    </button>
                </div>
            </div>
        </div>
    );
}
