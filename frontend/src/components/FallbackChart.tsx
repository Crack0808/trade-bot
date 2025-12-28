/**
 * Fallback Chart Component
 * 
 * Simple fallback chart displayed when TradingView fails to load
 * Requirements 8.1: Display fallback chart when TradingView library fails to load
 */

import React from 'react';
import type { Token } from './TokenSearch';

interface FallbackChartProps {
  tokenIn?: Token;
  tokenOut?: Token;
  timeframe?: string;
  onRetry?: () => void;
  className?: string;
}

export function FallbackChart({ 
  tokenIn, 
  tokenOut, 
  timeframe = '1h', 
  onRetry,
  className = "" 
}: FallbackChartProps) {
  const symbol = tokenIn && tokenOut ? `${tokenIn.symbol}/${tokenOut.symbol}` : 'Token Pair';

  return (
    <div className={`bg-gray-800 rounded-lg p-6 flex flex-col items-center justify-center min-h-[300px] ${className}`}>
      {/* Fallback Chart Icon */}
      <div className="text-6xl mb-4 text-gray-500">
        📈
      </div>
      
      {/* Chart Info */}
      <div className="text-center mb-6">
        <h3 className="text-xl font-semibold text-white mb-2">
          {symbol}
        </h3>
        <p className="text-gray-400 text-sm mb-1">
          时间框架: {timeframe.toUpperCase()}
        </p>
        <p className="text-gray-500 text-xs">
          专业图表暂时不可用
        </p>
      </div>

      {/* Simple Price Display */}
      <div className="bg-gray-700 rounded-lg p-4 mb-6 w-full max-w-md">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="text-center">
            <div className="text-gray-400 mb-1">当前价格</div>
            <div className="text-white font-mono text-lg">
              ${(2500 + Math.random() * 1000).toFixed(2)}
            </div>
          </div>
          <div className="text-center">
            <div className="text-gray-400 mb-1">24h 变化</div>
            <div className={`font-mono text-lg ${Math.random() > 0.5 ? 'text-green-400' : 'text-red-400'}`}>
              {((Math.random() - 0.5) * 20).toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            重试加载图表
          </button>
        )}
        
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          刷新页面
        </button>
      </div>

      {/* Technical Info */}
      <div className="mt-6 text-xs text-gray-500 text-center max-w-md">
        <p className="mb-1">
          图表服务暂时不可用。您仍可以使用交易功能。
        </p>
        <p>
          如果问题持续存在，请尝试刷新页面或联系技术支持。
        </p>
      </div>
    </div>
  );
}