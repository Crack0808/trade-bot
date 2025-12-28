/**
 * Strategy List Page - Displays user's trading strategies
 * Optimized for narrow panel display in DEX Trading Layout
 * 
 * Requirements: 13.1
 */

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { tradingBotApi } from '../services/tradingBotApi';
import type { Strategy, StrategyRun } from '../services/tradingBotApi';

interface StrategyListPageProps {
  onEditStrategy?: (strategy: Strategy) => void;
  onViewBacktest?: (strategy: Strategy) => void;
}

export function StrategyListPage({ onEditStrategy, onViewBacktest }: StrategyListPageProps) {
  const { address } = useAccount();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [runs, setRuns] = useState<Map<string, StrategyRun>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'draft' | 'paper' | 'live'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (address) {
      tradingBotApi.setUserId(address);
      loadStrategies();
    }
  }, [address]);

  const loadStrategies = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await tradingBotApi.getStrategies();
      setStrategies(data);
      
      // Load active runs
      const runsData = await tradingBotApi.getStrategyRuns({ status: 'running' });
      const runsMap = new Map<string, StrategyRun>();
      runsData.forEach(run => runsMap.set(run.strategyId, run));
      setRuns(runsMap);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartPaper = async (strategy: Strategy) => {
    try {
      await tradingBotApi.startPaperTrading(strategy.id, 10000);
      await loadStrategies();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleStartLive = async (strategy: Strategy) => {
    if (!confirm('确定要启动实盘交易吗？这将使用真实资金进行交易。')) return;
    try {
      await tradingBotApi.startLiveTrading(strategy.id);
      await loadStrategies();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleStop = async (strategy: Strategy) => {
    const run = runs.get(strategy.id);
    if (!run) return;
    try {
      await tradingBotApi.stopStrategyRun(run.id);
      await loadStrategies();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (strategy: Strategy) => {
    if (!confirm(`确定要删除策略 "${strategy.name}" 吗？`)) return;
    try {
      await tradingBotApi.deleteStrategy(strategy.id);
      await loadStrategies();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const filteredStrategies = strategies.filter(s => {
    if (filter === 'all') return true;
    if (filter === 'draft') return s.status === 'draft' || s.status === 'stopped';
    return s.status === filter;
  });

  const getStatusBadge = (status: Strategy['status']) => {
    const styles: Record<string, string> = {
      draft: 'bg-gray-600 text-gray-200',
      backtest: 'bg-blue-600 text-blue-200',
      paper: 'bg-yellow-600 text-yellow-200',
      live: 'bg-green-600 text-green-200',
      paused: 'bg-orange-600 text-orange-200',
      stopped: 'bg-red-600 text-red-200',
    };
    const labels: Record<string, string> = {
      draft: '草稿',
      backtest: '回测',
      paper: '模拟',
      live: '实盘',
      paused: '暂停',
      stopped: '停止',
    };
    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${styles[status]}`}>
        {labels[status]}
      </span>
    );
  };

  if (!address) {
    return (
      <div className="bg-gray-900 rounded-lg p-4 text-center">
        <p className="text-gray-400 text-sm">请先连接钱包</p>
      </div>
    );
  }

  return (
    <div className="bg-gray-900 rounded-lg">
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-base font-bold text-white">我的策略</h2>
        <button
          onClick={() => onEditStrategy?.(null as any)}
          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
        >
          + 新建
        </button>
      </div>

      {/* Filter Tabs - 使用 grid 布局适应窄面板 */}
      <div className="grid grid-cols-4 gap-1 mb-3">
        {(['all', 'draft', 'paper', 'live'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-2 py-1.5 rounded text-xs text-center ${
              filter === f
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {f === 'all' ? '全部' : f === 'draft' ? '草稿' : f === 'paper' ? '模拟' : '实盘'}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-3 p-2 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-xs">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-6">
          <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <p className="text-gray-400 mt-2 text-sm">加载中...</p>
        </div>
      ) : filteredStrategies.length === 0 ? (
        <div className="text-center py-6">
          <div className="text-3xl mb-2">📋</div>
          <p className="text-gray-400 text-sm">暂无策略</p>
          <p className="text-gray-500 text-xs mt-1">点击"新建"开始创建</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredStrategies.map(strategy => {
            const isExpanded = expandedId === strategy.id;
            return (
              <div
                key={strategy.id}
                className="bg-gray-800 rounded-lg overflow-hidden"
              >
                {/* Strategy Header - 点击展开/收起 */}
                <div 
                  className="p-3 cursor-pointer hover:bg-gray-750 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : strategy.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <h3 className="text-white font-medium text-sm truncate">{strategy.name}</h3>
                      {getStatusBadge(strategy.status)}
                    </div>
                    <svg 
                      className={`w-4 h-4 text-gray-400 transition-transform flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`} 
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                  <div className="text-gray-400 text-xs mt-1">
                    {strategy.config.symbol} · {strategy.config.timeframe}
                  </div>
                </div>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="px-3 pb-3 border-t border-gray-700">
                    {/* Strategy Details */}
                    <div className="text-xs text-gray-400 py-2 space-y-1">
                      <p>指标: {Object.keys(strategy.config.indicators).join(', ') || '无'}</p>
                      <p className="text-gray-500">
                        更新: {new Date(strategy.updatedAt).toLocaleDateString()}
                      </p>
                    </div>

                    {/* Action Buttons - 垂直排列适应窄面板 */}
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      {(strategy.status === 'draft' || strategy.status === 'stopped') && (
                        <>
                          <button
                            onClick={(e) => { e.stopPropagation(); onEditStrategy?.(strategy); }}
                            className="px-2 py-1.5 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 text-xs"
                          >
                            ✏️ 编辑
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); onViewBacktest?.(strategy); }}
                            className="px-2 py-1.5 bg-blue-700 text-blue-200 rounded hover:bg-blue-600 text-xs"
                          >
                            📊 回测
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleStartPaper(strategy); }}
                            className="px-2 py-1.5 bg-yellow-700 text-yellow-200 rounded hover:bg-yellow-600 text-xs"
                          >
                            🎮 模拟盘
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(strategy); }}
                            className="px-2 py-1.5 bg-red-700 text-red-200 rounded hover:bg-red-600 text-xs"
                          >
                            🗑️ 删除
                          </button>
                        </>
                      )}
                      {strategy.status === 'paper' && (
                        <>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleStartLive(strategy); }}
                            className="px-2 py-1.5 bg-green-700 text-green-200 rounded hover:bg-green-600 text-xs"
                          >
                            🚀 转实盘
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleStop(strategy); }}
                            className="px-2 py-1.5 bg-red-700 text-red-200 rounded hover:bg-red-600 text-xs"
                          >
                            ⏹️ 停止
                          </button>
                        </>
                      )}
                      {strategy.status === 'live' && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleStop(strategy); }}
                          className="col-span-2 px-2 py-1.5 bg-red-700 text-red-200 rounded hover:bg-red-600 text-xs"
                        >
                          ⏹️ 停止实盘
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
