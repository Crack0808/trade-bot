/**
 * Token Trading Interface
 * 
 * Comprehensive trading interface with token search, K-line charts, and trading functionality
 */

import { useState, useEffect } from 'react';
import { useChainId } from 'wagmi';
import { TokenSearch, type Token } from './TokenSearch';
import { KlineChart } from './KlineChart';

interface TokenTradingInterfaceProps {
  className?: string;
}

export function TokenTradingInterface({ className = "" }: TokenTradingInterfaceProps) {
  const [selectedTokenIn, setSelectedTokenIn] = useState<Token | null>(null);
  const [selectedTokenOut, setSelectedTokenOut] = useState<Token | null>(null);
  const [timeframe, setTimeframe] = useState('1h');
  const [tradeAmount, setTradeAmount] = useState('');
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy');
  const chainId = useChainId();

  // Get default tokens based on chain
  const getDefaultTokenOut = (chainId: number): Token => {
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

  // Initialize default token out when chainId changes
  useEffect(() => {
    if (!selectedTokenOut || selectedTokenOut.chainId !== chainId) {
      setSelectedTokenOut(getDefaultTokenOut(chainId));
    }
  }, [chainId, selectedTokenOut]);

  const handleTokenInSelect = (token: Token) => {
    setSelectedTokenIn(token);
  };

  const handleTokenOutSelect = (token: Token) => {
    setSelectedTokenOut(token);
  };

  const handleTimeframeChange = (newTimeframe: string) => {
    setTimeframe(newTimeframe);
  };

  const handleSwapTokens = () => {
    const temp = selectedTokenIn;
    setSelectedTokenIn(selectedTokenOut);
    setSelectedTokenOut(temp);
  };

  const handleTrade = () => {
    if (!selectedTokenIn || !selectedTokenOut || !tradeAmount) {
      alert('请选择代币并输入交易数量');
      return;
    }

    // TODO: Implement actual trading logic
    alert(`${tradeType === 'buy' ? '买入' : '卖出'} ${tradeAmount} ${selectedTokenIn.symbol}`);
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Token Selection Section */}
      <div className="bg-gray-900 rounded-xl p-6">
        <h2 className="text-xl font-bold text-white mb-4">代币交易</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Token In Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              选择交易代币
            </label>
            <TokenSearch
              onTokenSelect={handleTokenInSelect}
              placeholder="搜索代币 (如: ETH, BTC, UNI...)"
              className="w-full"
            />
            {selectedTokenIn && (
              <div className="mt-2 p-3 bg-gray-800 rounded-lg flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-500 to-blue-600 flex items-center justify-center">
                  <span className="text-xs font-bold text-white">
                    {selectedTokenIn.symbol.slice(0, 2)}
                  </span>
                </div>
                <div>
                  <div className="text-white font-semibold">{selectedTokenIn.symbol}</div>
                  <div className="text-xs text-gray-400">{selectedTokenIn.name}</div>
                </div>
              </div>
            )}
          </div>

          {/* Swap Button */}
          <div className="flex items-end justify-center md:justify-start">
            <button
              onClick={handleSwapTokens}
              disabled={!selectedTokenIn || !selectedTokenOut}
              className="p-2 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              <svg className="w-5 h-5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
              </svg>
            </button>
          </div>

          {/* Token Out Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              交易对
            </label>
            <TokenSearch
              onTokenSelect={handleTokenOutSelect}
              placeholder="搜索基础代币 (如: USDC, USDT...)"
              className="w-full"
            />
            {selectedTokenOut && (
              <div className="mt-2 p-3 bg-gray-800 rounded-lg flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
                  <span className="text-xs font-bold text-white">
                    {selectedTokenOut.symbol.slice(0, 2)}
                  </span>
                </div>
                <div>
                  <div className="text-white font-semibold">{selectedTokenOut.symbol}</div>
                  <div className="text-xs text-gray-400">{selectedTokenOut.name}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* K-line Chart Section */}
      {selectedTokenIn && selectedTokenOut && (
        <div className="bg-gray-900 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">价格图表</h3>
          </div>

          <KlineChart
            tokenIn={selectedTokenIn}
            tokenOut={selectedTokenOut}
            timeframe={timeframe}
            onTimeframeChange={handleTimeframeChange}
            className="h-96"
          />
        </div>
      )}

      {/* Trading Panel */}
      {selectedTokenIn && selectedTokenOut && (
        <div className="bg-gray-900 rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-4">交易面板</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Trade Type Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                交易类型
              </label>
              <div className="flex gap-2">
                <button
                  onClick={() => setTradeType('buy')}
                  className={`flex-1 py-2 px-4 rounded-lg font-medium transition-colors ${
                    tradeType === 'buy'
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  买入
                </button>
                <button
                  onClick={() => setTradeType('sell')}
                  className={`flex-1 py-2 px-4 rounded-lg font-medium transition-colors ${
                    tradeType === 'sell'
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  卖出
                </button>
              </div>
            </div>

            {/* Amount Input */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                数量 ({tradeType === 'buy' ? selectedTokenOut.symbol : selectedTokenIn.symbol})
              </label>
              <input
                type="number"
                value={tradeAmount}
                onChange={(e) => setTradeAmount(e.target.value)}
                placeholder="输入交易数量"
                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Trade Summary */}
          {tradeAmount && (
            <div className="mt-4 p-4 bg-gray-800 rounded-lg">
              <div className="text-sm text-gray-300 space-y-1">
                <div className="flex justify-between">
                  <span>交易对:</span>
                  <span className="text-white">
                    {selectedTokenIn.symbol}/{selectedTokenOut.symbol}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>类型:</span>
                  <span className={tradeType === 'buy' ? 'text-green-400' : 'text-red-400'}>
                    {tradeType === 'buy' ? '买入' : '卖出'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>数量:</span>
                  <span className="text-white">
                    {tradeAmount} {tradeType === 'buy' ? selectedTokenOut.symbol : selectedTokenIn.symbol}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Trade Button */}
          <button
            onClick={handleTrade}
            disabled={!tradeAmount}
            className={`w-full mt-4 py-3 px-6 rounded-lg font-semibold transition-colors ${
              tradeType === 'buy'
                ? 'bg-green-600 hover:bg-green-700 disabled:bg-gray-700'
                : 'bg-red-600 hover:bg-red-700 disabled:bg-gray-700'
            } text-white disabled:cursor-not-allowed`}
          >
            {tradeType === 'buy' ? '买入' : '卖出'} {selectedTokenIn.symbol}
          </button>
        </div>
      )}

      {/* Getting Started Message */}
      {!selectedTokenIn && (
        <div className="bg-gray-900 rounded-xl p-8 text-center">
          <div className="text-4xl mb-4">🔍</div>
          <h3 className="text-xl font-semibold text-white mb-2">开始交易</h3>
          <p className="text-gray-400 mb-4">
            搜索并选择您想要交易的代币，查看实时价格图表并进行交易
          </p>
          <div className="text-sm text-gray-500">
            支持的功能：代币搜索、K线图表、实时价格、交易下单
          </div>
        </div>
      )}
    </div>
  );
}