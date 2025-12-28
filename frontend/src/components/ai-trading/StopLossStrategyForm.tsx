/**
 * Stop Loss Strategy Form - 止盈止损策略配置表单
 */

import { useState, useEffect, useMemo } from 'react';
import { AIFillButton } from './AIFillButton';
import type { StrategyFormProps, StopLossConfig, StrategyParams } from '../../types/ai-trading';

export function StopLossStrategyForm({
  tokenSymbol,
  baseSymbol,
  currentPrice,
  tokenAddress,
  chainId,
  onSubmit,
  onCancel,
}: StrategyFormProps) {
  const [config, setConfig] = useState<StopLossConfig>({
    takeProfitPrice: currentPrice * 1.1,
    stopLossPrice: currentPrice * 0.95,
    action: 'sell_all',
  });
  const [aiReason, setAiReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 计算风险收益信息
  const riskInfo = useMemo(() => {
    const takeProfitPercent = ((config.takeProfitPrice - currentPrice) / currentPrice) * 100;
    const stopLossPercent = ((currentPrice - config.stopLossPrice) / currentPrice) * 100;
    const riskRewardRatio = stopLossPercent > 0 ? takeProfitPercent / stopLossPercent : 0;
    return {
      takeProfitPercent,
      stopLossPercent,
      riskRewardRatio,
    };
  }, [config, currentPrice]);

  // 验证配置
  useEffect(() => {
    if (config.takeProfitPrice <= currentPrice) {
      setError('止盈价格必须高于当前价格');
    } else if (config.stopLossPrice >= currentPrice) {
      setError('止损价格必须低于当前价格');
    } else if (config.stopLossPrice <= 0) {
      setError('止损价格必须大于 0');
    } else {
      setError(null);
    }
  }, [config, currentPrice]);

  const handleAIFill = (params: StrategyParams, reason: string) => {
    setConfig(params as StopLossConfig);
    setAiReason(reason);
  };

  const handleSubmit = () => {
    if (error) return;
    onSubmit(config);
  };

  // 快捷设置百分比
  const setQuickPercent = (type: 'tp' | 'sl', percent: number) => {
    if (type === 'tp') {
      setConfig({ ...config, takeProfitPrice: currentPrice * (1 + percent / 100) });
    } else {
      setConfig({ ...config, stopLossPrice: currentPrice * (1 - percent / 100) });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>🎯</span>
          <span>止盈止损策略</span>
        </h3>
        <button onClick={onCancel} className="text-gray-400 hover:text-white">
          ✕
        </button>
      </div>

      <div className="text-sm text-gray-400">
        {tokenSymbol}/{baseSymbol} · 当前价格: ${currentPrice.toFixed(2)}
      </div>

      {/* Form Fields */}
      <div className="space-y-3">
        {/* Take Profit */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs text-gray-400">止盈价格</label>
            <span className="text-xs text-green-400">+{riskInfo.takeProfitPercent.toFixed(1)}%</span>
          </div>
          <div className="relative">
            <input
              type="number"
              value={config.takeProfitPrice}
              onChange={e => setConfig({ ...config, takeProfitPrice: parseFloat(e.target.value) || 0 })}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm pr-12"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
              {baseSymbol}
            </span>
          </div>
          <div className="flex gap-1 mt-1">
            {[5, 10, 15, 20].map(pct => (
              <button
                key={pct}
                onClick={() => setQuickPercent('tp', pct)}
                className="flex-1 py-1 text-xs bg-gray-700 text-gray-300 rounded hover:bg-gray-600"
              >
                +{pct}%
              </button>
            ))}
          </div>
        </div>

        {/* Stop Loss */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs text-gray-400">止损价格</label>
            <span className="text-xs text-red-400">-{riskInfo.stopLossPercent.toFixed(1)}%</span>
          </div>
          <div className="relative">
            <input
              type="number"
              value={config.stopLossPrice}
              onChange={e => setConfig({ ...config, stopLossPrice: parseFloat(e.target.value) || 0 })}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm pr-12"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
              {baseSymbol}
            </span>
          </div>
          <div className="flex gap-1 mt-1">
            {[3, 5, 8, 10].map(pct => (
              <button
                key={pct}
                onClick={() => setQuickPercent('sl', pct)}
                className="flex-1 py-1 text-xs bg-gray-700 text-gray-300 rounded hover:bg-gray-600"
              >
                -{pct}%
              </button>
            ))}
          </div>
        </div>

        {/* Action */}
        <div>
          <label className="block text-xs text-gray-400 mb-1">触发后操作</label>
          <select
            value={config.action}
            onChange={e => setConfig({ ...config, action: e.target.value as StopLossConfig['action'] })}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
          >
            <option value="sell_all">卖出全部</option>
            <option value="sell_half">卖出一半</option>
          </select>
        </div>
      </div>

      {/* AI Fill Button */}
      <AIFillButton
        strategyType="stop-loss"
        tokenAddress={tokenAddress}
        chainId={chainId}
        currentPrice={currentPrice}
        onFillComplete={handleAIFill}
      />

      {/* AI Reason */}
      {aiReason && (
        <div className="bg-purple-900/30 border border-purple-700 rounded-lg p-3">
          <div className="text-xs text-purple-300 font-medium mb-1">🤖 AI 分析</div>
          <div className="text-xs text-purple-200">{aiReason}</div>
        </div>
      )}

      {/* Risk Info */}
      <div className="bg-gray-800 rounded-lg p-3">
        <div className="text-xs text-gray-400 mb-2">风险分析</div>
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">止盈距离</span>
            <span className="text-green-400">+{riskInfo.takeProfitPercent.toFixed(1)}%</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">止损距离</span>
            <span className="text-red-400">-{riskInfo.stopLossPercent.toFixed(1)}%</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">风险收益比</span>
            <span className={`font-medium ${riskInfo.riskRewardRatio >= 2 ? 'text-green-400' : riskInfo.riskRewardRatio >= 1 ? 'text-yellow-400' : 'text-red-400'}`}>
              1:{riskInfo.riskRewardRatio.toFixed(1)}
            </span>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-gray-700">
          <div className="text-xs text-gray-500">
            {riskInfo.riskRewardRatio >= 2 
              ? '✅ 风险收益比良好，建议执行' 
              : riskInfo.riskRewardRatio >= 1 
                ? '⚠️ 风险收益比一般，请谨慎' 
                : '❌ 风险收益比较差，建议调整'}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="text-xs text-red-400 bg-red-900/30 rounded-lg p-2">
          {error}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-2">
        <button
          onClick={onCancel}
          className="flex-1 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm"
        >
          返回
        </button>
        <button
          onClick={handleSubmit}
          disabled={!!error}
          className="flex-1 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
        >
          启动策略
        </button>
      </div>
    </div>
  );
}
