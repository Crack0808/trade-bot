/**
 * Active Strategies - 活跃策略列表
 */

import type { ActiveStrategy } from '../../types/ai-trading';

interface ActiveStrategiesProps {
  strategies: ActiveStrategy[];
  onStop: (id: string) => void;
}

const STRATEGY_LABELS: Record<ActiveStrategy['type'], { icon: string; label: string }> = {
  smart: { icon: '🤖', label: 'AI 智能' },
  grid: { icon: '📊', label: '网格' },
  dca: { icon: '💰', label: 'DCA' },
  'stop-loss': { icon: '🎯', label: '止盈止损' },
};

export function ActiveStrategies({ strategies, onStop }: ActiveStrategiesProps) {
  if (strategies.length === 0) {
    return null;
  }

  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium text-white">
          📋 运行中的策略 ({strategies.length})
        </h4>
      </div>

      <div className="space-y-2">
        {strategies.map(strategy => {
          const { icon, label } = STRATEGY_LABELS[strategy.type];
          const isProfit = strategy.profit >= 0;

          return (
            <div
              key={strategy.id}
              className="flex items-center justify-between bg-gray-900 rounded-lg p-2"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-sm">{icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-white truncate">
                    {label} · {strategy.symbol}
                  </div>
                  <div className={`text-xs ${isProfit ? 'text-green-400' : 'text-red-400'}`}>
                    {isProfit ? '+' : ''}{strategy.profit.toFixed(2)} ({isProfit ? '+' : ''}{strategy.profitPercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
              <button
                onClick={() => onStop(strategy.id)}
                className="px-2 py-1 text-xs bg-red-600 hover:bg-red-700 text-white rounded transition-colors"
              >
                停止
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
