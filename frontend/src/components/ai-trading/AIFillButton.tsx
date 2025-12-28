/**
 * AI Fill Button - AI 自动填写策略参数按钮
 */

import { useState } from 'react';
import type { AIFillButtonProps, StrategyParams, GridConfig, DCAConfig, StopLossConfig } from '../../types/ai-trading';

export function AIFillButton({
  strategyType,
  currentPrice,
  onFillComplete,
  disabled = false,
}: AIFillButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  // Mock AI 分析函数 - 后续可替换为真实 API
  const generateAIParams = (): { params: StrategyParams; reason: string } => {
    switch (strategyType) {
      case 'grid': {
        const volatility = 0.05; // 假设 5% 波动率
        const gridConfig: GridConfig = {
          upperPrice: currentPrice * (1 + volatility * 2),
          lowerPrice: currentPrice * (1 - volatility * 2),
          gridCount: 8,
          amountPerGrid: 100,
        };
        return {
          params: gridConfig,
          reason: `基于当前价格 $${currentPrice.toFixed(2)} 和近期 5% 波动率，建议设置 ±10% 的价格区间，8 格网格可以有效捕捉震荡行情。`,
        };
      }
      case 'dca': {
        const dcaConfig: DCAConfig = {
          amountPerPeriod: 100,
          period: 'daily',
          totalLimit: 3000,
        };
        return {
          params: dcaConfig,
          reason: `建议每日定投 $100，总投入上限 $3000，约 30 天完成。定投策略可以有效分散入场风险，降低平均成本。`,
        };
      }
      case 'stop-loss': {
        const stopLossConfig: StopLossConfig = {
          takeProfitPrice: currentPrice * 1.1,
          stopLossPrice: currentPrice * 0.95,
          action: 'sell_all',
        };
        return {
          params: stopLossConfig,
          reason: `基于当前市场波动，建议止盈 +10%，止损 -5%，风险收益比 1:2。这是较为保守的设置，适合震荡市场。`,
        };
      }
      default:
        throw new Error('Unknown strategy type');
    }
  };

  const handleClick = async () => {
    setIsLoading(true);
    try {
      // 模拟 API 延迟
      await new Promise(resolve => setTimeout(resolve, 1500));
      const { params, reason } = generateAIParams();
      onFillComplete(params, reason);
    } catch (error) {
      console.error('AI fill error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || isLoading}
      className="flex items-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 disabled:opacity-50 text-white text-sm rounded-lg transition-colors"
    >
      {isLoading ? (
        <>
          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          <span>AI 分析中...</span>
        </>
      ) : (
        <>
          <span>🤖</span>
          <span>AI 填写</span>
        </>
      )}
    </button>
  );
}
