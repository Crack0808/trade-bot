/**
 * DCA Strategy Form - DCA 定投策略配置表单
 */

import { useState, useEffect, useMemo } from 'react';
import { AIFillButton } from './AIFillButton';
import type { StrategyFormProps, DCAConfig, StrategyParams } from '../../types/ai-trading';

const PERIOD_OPTIONS = [
  { value: 'hourly', label: '每小时' },
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
] as const;

export function DCAStrategyForm({
  tokenSymbol,
  baseSymbol,
  currentPrice,
  tokenAddress,
  chainId,
  onSubmit,
  onCancel,
}: StrategyFormProps) {
  const [config, setConfig] = useState<DCAConfig>({
    amountPerPeriod: 100,
    period: 'daily',
    totalLimit: 3000,
  });
  const [aiReason, setAiReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 计算定投信息
  const dcaInfo = useMemo(() => {
    const periodsNeeded = Math.ceil(config.totalLimit / config.amountPerPeriod);
    const periodLabels = { hourly: '小时', daily: '天', weekly: '周' };
    const estimatedTokens = config.totalLimit / currentPrice;
    return {
      periodsNeeded,
      periodLabel: periodLabels[config.period],
      estimatedTokens,
    };
  }, [config, currentPrice]);

  // 验证配置
  useEffect(() => {
    if (config.amountPerPeriod < 10) {
      setError('每期投入金额至少 $10');
    } else if (config.totalLimit < config.amountPerPeriod) {
      setError('总投入上限必须大于每期投入金额');
    } else {
      setError(null);
    }
  }, [config]);

  const handleAIFill = (params: StrategyParams, reason: string) => {
    setConfig(params as DCAConfig);
    setAiReason(reason);
  };

  const handleSubmit = () => {
    if (error) return;
    onSubmit(config);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>💰</span>
          <span>DCA 定投策略</span>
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
        <div>
          <label className="block text-xs text-gray-400 mb-1">每期投入金额</label>
          <div className="relative">
            <input
              type="number"
              value={config.amountPerPeriod}
              onChange={e => setConfig({ ...config, amountPerPeriod: parseFloat(e.target.value) || 0 })}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm pr-12"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
              {baseSymbol}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">定投周期</label>
          <select
            value={config.period}
            onChange={e => setConfig({ ...config, period: e.target.value as DCAConfig['period'] })}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
          >
            {PERIOD_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">总投入上限</label>
          <div className="relative">
            <input
              type="number"
              value={config.totalLimit}
              onChange={e => setConfig({ ...config, totalLimit: parseFloat(e.target.value) || 0 })}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm pr-12"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
              {baseSymbol}
            </span>
          </div>
        </div>
      </div>

      {/* AI Fill Button */}
      <AIFillButton
        strategyType="dca"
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

      {/* DCA Preview */}
      <div className="bg-gray-800 rounded-lg p-3">
        <div className="text-xs text-gray-400 mb-2">预计效果</div>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">每{dcaInfo.periodLabel}投入</span>
            <span className="text-white">${config.amountPerPeriod}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">预计完成时间</span>
            <span className="text-white">{dcaInfo.periodsNeeded} {dcaInfo.periodLabel}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">预计获得</span>
            <span className="text-green-400">~{dcaInfo.estimatedTokens.toFixed(4)} {tokenSymbol}</span>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-gray-700">
          <div className="text-xs text-gray-500">
            💡 定投策略通过分散入场时间，有效降低平均成本，减少择时风险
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
