/**
 * Strategy History - 策略历史记录
 */

import type { StrategyHistory } from '../../types/ai-trading';

interface StrategyHistoryProps {
  history: StrategyHistory[];
  onClear: () => void;
}

const STRATEGY_LABELS: Record<StrategyHistory['type'], { icon: string; label: string }> = {
  smart: { icon: '🤖', label: 'AI 智能' },
  grid: { icon: '📊', label: '网格' },
  dca: { icon: '💰', label: 'DCA' },
  'stop-loss': { icon: '🎯', label: '止盈止损' },
};

const REASON_LABELS: Record<StrategyHistory['reason'], string> = {
  manual: '手动停止',
  completed: '已完成',
  'stop-loss': '触发止损',
  'take-profit': '触发止盈',
};

export function StrategyHistoryList({ history, onClear }: StrategyHistoryProps) {
  if (history.length === 0) {
    return null;
  }

  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium text-white">
          📜 历史记录 ({history.length})
        </h4>
        <button
          onClick={onClear}
          className="text-xs text-gray-400 hover:text-red-400 transition-colors"
        >
          清空
        </button>
      </div>

      <div className="space-y-2 max-h-48 overflow-y-auto">
        {history.map(item => {
          const { icon, label } = STRATEGY_LABELS[item.type];
          const isProfit = item.profit >= 0;

          return (
            <div
              key={item.id}
              className="bg-gray-900 rounded-lg p-2"
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{icon}</span>
                  <span className="text-xs text-white">{label}</span>
                  <span className="text-xs text-gray-400">{item.symbol}</span>
                </div>
                <span className={`text-xs px-1.5 py-0.5 rounded ${
                  item.reason === 'take-profit' ? 'bg-green-900/50 text-green-400' :
                  item.reason === 'stop-loss' ? 'bg-red-900/50 text-red-400' :
                  'bg-gray-700 text-gray-400'
                }`}>
                  {REASON_LABELS[item.reason]}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">
                  {new Date(item.stoppedAt).toLocaleDateString()} {new Date(item.stoppedAt).toLocaleTimeString()}
                </span>
                <span className={isProfit ? 'text-green-400' : 'text-red-400'}>
                  {isProfit ? '+' : ''}{item.profit.toFixed(2)} ({isProfit ? '+' : ''}{item.profitPercent.toFixed(2)}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
