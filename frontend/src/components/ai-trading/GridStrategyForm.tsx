/**
 * Grid Strategy Form - 网格策略配置表单
 */

import { useState, useEffect, useMemo } from 'react';
import { AIFillButton } from './AIFillButton';
import type { StrategyFormProps, GridConfig, StrategyParams } from '../../types/ai-trading';

export function GridStrategyForm({
  tokenSymbol,
  baseSymbol,
  currentPrice,
  tokenAddress,
  chainId,
  onSubmit,
  onCancel,
}: StrategyFormProps) {
  const [config, setConfig] = useState<GridConfig>({
    upperPrice: currentPrice * 1.1,
    lowerPrice: currentPrice * 0.9,
    gridCount: 8,
    amountPerGrid: 100,
  });
  const [aiReason, setAiReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 计算百分比
  const upperPercent = useMemo(() => {
    return ((config.upperPrice - currentPrice) / currentPrice * 100);
  }, [config.upperPrice, currentPrice]);

  const lowerPercent = useMemo(() => {
    return ((currentPrice - config.lowerPrice) / currentPrice * 100);
  }, [config.lowerPrice, currentPrice]);

  // 计算网格信息
  const gridInfo = useMemo(() => {
    if (config.upperPrice <= config.lowerPrice) return null;
    const priceRange = config.upperPrice - config.lowerPrice;
    const gridSpacing = priceRange / config.gridCount;
    const totalInvestment = config.amountPerGrid * config.gridCount;
    const gridLines = Array.from({ length: config.gridCount + 1 }, (_, i) => 
      config.lowerPrice + gridSpacing * i
    );
    return { gridSpacing, totalInvestment, gridLines };
  }, [config]);

  // 验证配置
  useEffect(() => {
    if (config.upperPrice <= config.lowerPrice) {
      setError('价格上限必须大于价格下限');
    } else if (config.gridCount < 2 || config.gridCount > 50) {
      setError('网格数量必须在 2-50 之间');
    } else if (config.amountPerGrid < 10) {
      setError('每格投入金额至少 $10');
    } else {
      setError(null);
    }
  }, [config]);

  const handleAIFill = (params: StrategyParams, reason: string) => {
    setConfig(params as GridConfig);
    setAiReason(reason);
  };

  const handleSubmit = () => {
    if (error) return;
    onSubmit(config);
  };

  // 快捷设置百分比
  const setUpperByPercent = (percent: number) => {
    setConfig({ ...config, upperPrice: currentPrice * (1 + percent / 100) });
  };

  const setLowerByPercent = (percent: number) => {
    setConfig({ ...config, lowerPrice: currentPrice * (1 - percent / 100) });
  };

  // 同时设置上下限百分比（对称）
  const setSymmetricPercent = (percent: number) => {
    setConfig({
      ...config,
      upperPrice: currentPrice * (1 + percent / 100),
      lowerPrice: currentPrice * (1 - percent / 100),
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>📊</span>
          <span>网格策略</span>
        </h3>
        <button onClick={onCancel} className="text-gray-400 hover:text-white">
          ✕
        </button>
      </div>

      <div className="text-sm text-gray-400">
        {tokenSymbol}/{baseSymbol} · 当前价格: ${currentPrice.toFixed(2)}
      </div>

      {/* 快捷百分比设置 */}
      <div className="bg-gray-800 rounded-lg p-3">
        <div className="text-xs text-gray-400 mb-2">快捷设置区间 (对称)</div>
        <div className="flex gap-2">
          {[5, 10, 15, 20, 30].map(pct => (
            <button
              key={pct}
              onClick={() => setSymmetricPercent(pct)}
              className="flex-1 py-1.5 text-xs bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors"
            >
              ±{pct}%
            </button>
          ))}
        </div>
      </div>

      {/* Form Fields */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-gray-400">价格上限</label>
              <span className="text-xs text-green-400">+{upperPercent.toFixed(1)}%</span>
            </div>
            <div className="relative">
              <input
                type="number"
                value={config.upperPrice}
                onChange={e => setConfig({ ...config, upperPrice: parseFloat(e.target.value) || 0 })}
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
                  onClick={() => setUpperByPercent(pct)}
                  className="flex-1 py-0.5 text-xs bg-gray-700 text-gray-400 rounded hover:bg-gray-600"
                >
                  +{pct}%
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-gray-400">价格下限</label>
              <span className="text-xs text-red-400">-{lowerPercent.toFixed(1)}%</span>
            </div>
            <div className="relative">
              <input
                type="number"
                value={config.lowerPrice}
                onChange={e => setConfig({ ...config, lowerPrice: parseFloat(e.target.value) || 0 })}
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
                  onClick={() => setLowerByPercent(pct)}
                  className="flex-1 py-0.5 text-xs bg-gray-700 text-gray-400 rounded hover:bg-gray-600"
                >
                  -{pct}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">网格数量</label>
            <input
              type="number"
              value={config.gridCount}
              onChange={e => setConfig({ ...config, gridCount: parseInt(e.target.value) || 2 })}
              min={2}
              max={50}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">每格投入</label>
            <div className="relative">
              <input
                type="number"
                value={config.amountPerGrid}
                onChange={e => setConfig({ ...config, amountPerGrid: parseFloat(e.target.value) || 0 })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm pr-12"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                {baseSymbol}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* AI Fill Button */}
      <AIFillButton
        strategyType="grid"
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

      {/* Grid Preview */}
      {gridInfo && (
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-xs text-gray-400 mb-2">网格预览</div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {gridInfo.gridLines.slice().reverse().map((price, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="flex-1 h-px bg-gray-600" />
                <span className={`text-xs font-mono ${
                  price > currentPrice ? 'text-green-400' : 
                  price < currentPrice ? 'text-red-400' : 'text-yellow-400'
                }`}>
                  ${price.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-gray-700 text-xs text-gray-400">
            <div className="flex justify-between">
              <span>每格价差</span>
              <span>${gridInfo.gridSpacing.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>总投入</span>
              <span>${gridInfo.totalInvestment.toFixed(0)}</span>
            </div>
          </div>
        </div>
      )}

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
