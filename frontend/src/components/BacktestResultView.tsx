/**
 * Backtest Result View - Displays backtest results with charts
 * 
 * Requirements: 13.4
 */

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { tradingBotApi } from '../services/tradingBotApi';
import type { Strategy, BacktestResult, BacktestParams } from '../services/tradingBotApi';

interface BacktestResultViewProps {
  strategy: Strategy;
  onClose?: () => void;
}

export function BacktestResultView({ strategy, onClose }: BacktestResultViewProps) {
  const { address } = useAccount();
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'summary' | 'trades' | 'monthly'>('summary');
  
  // Backtest parameters
  const [params, setParams] = useState<BacktestParams>({
    startTime: Date.now() - 30 * 24 * 60 * 60 * 1000, // 30 days ago
    endTime: Date.now(),
    initialBalance: 10000,
    feeRate: 30,
    slippage: 10,
  });

  useEffect(() => {
    if (address) {
      tradingBotApi.setUserId(address);
    }
  }, [address]);

  const runBacktest = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await tradingBotApi.runBacktest(strategy.id, params);
      setResult(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num: number, decimals = 2) => {
    return num.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };

  const formatPercent = (num: number) => {
    const sign = num >= 0 ? '+' : '';
    return `${sign}${formatNumber(num)}%`;
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString();
  };

  const formatDateTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  // Simple equity curve visualization using CSS
  const renderEquityCurve = () => {
    if (!result?.equityCurve.length) return null;
    
    const equities = result.equityCurve.map(p => p.equity);
    const min = Math.min(...equities);
    const max = Math.max(...equities);
    const range = max - min || 1;
    
    return (
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-white font-medium mb-3">净值曲线</h3>
        <div className="h-40 flex items-end gap-px">
          {result.equityCurve.slice(-100).map((point, idx) => {
            const height = ((point.equity - min) / range) * 100;
            const isProfit = point.equity >= (params.initialBalance || 10000);
            return (
              <div
                key={idx}
                className={`flex-1 ${isProfit ? 'bg-green-500' : 'bg-red-500'}`}
                style={{ height: `${Math.max(height, 2)}%` }}
                title={`${formatDateTime(point.timestamp)}: $${formatNumber(point.equity)}`}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-gray-500 text-xs mt-2">
          <span>{formatDate(result.equityCurve[0]?.timestamp || 0)}</span>
          <span>{formatDate(result.equityCurve[result.equityCurve.length - 1]?.timestamp || 0)}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-gray-900 rounded-xl p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">回测结果</h2>
          <p className="text-gray-400 text-sm">{strategy.name}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-white">
          ✕
        </button>
      </div>

      {/* Backtest Parameters */}
      <div className="bg-gray-800 rounded-lg p-4 mb-4">
        <h3 className="text-white font-medium mb-3">回测参数</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-gray-400 text-xs mb-1">开始日期</label>
            <input
              type="date"
              value={new Date(params.startTime).toISOString().split('T')[0]}
              onChange={e => setParams({ ...params, startTime: new Date(e.target.value).getTime() })}
              className="w-full bg-gray-700 text-white rounded px-3 py-1 text-sm"
            />
          </div>
          <div>
            <label className="block text-gray-400 text-xs mb-1">结束日期</label>
            <input
              type="date"
              value={new Date(params.endTime).toISOString().split('T')[0]}
              onChange={e => setParams({ ...params, endTime: new Date(e.target.value).getTime() })}
              className="w-full bg-gray-700 text-white rounded px-3 py-1 text-sm"
            />
          </div>
          <div>
            <label className="block text-gray-400 text-xs mb-1">初始资金</label>
            <input
              type="number"
              value={params.initialBalance}
              onChange={e => setParams({ ...params, initialBalance: parseFloat(e.target.value) })}
              className="w-full bg-gray-700 text-white rounded px-3 py-1 text-sm"
            />
          </div>
          <div>
            <label className="block text-gray-400 text-xs mb-1">手续费 (bps)</label>
            <input
              type="number"
              value={params.feeRate}
              onChange={e => setParams({ ...params, feeRate: parseInt(e.target.value) })}
              className="w-full bg-gray-700 text-white rounded px-3 py-1 text-sm"
            />
          </div>
          <div>
            <label className="block text-gray-400 text-xs mb-1">滑点 (bps)</label>
            <input
              type="number"
              value={params.slippage}
              onChange={e => setParams({ ...params, slippage: parseInt(e.target.value) })}
              className="w-full bg-gray-700 text-white rounded px-3 py-1 text-sm"
            />
          </div>
        </div>
        <button
          onClick={runBacktest}
          disabled={loading}
          className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? '回测中...' : '运行回测'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-center py-8">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <p className="text-gray-400 mt-2">正在运行回测...</p>
        </div>
      )}

      {result && result.status === 'completed' && result.summary && (
        <>
          {/* Tabs */}
          <div className="flex gap-2 mb-4 border-b border-gray-700 pb-2">
            {(['summary', 'trades', 'monthly'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-t text-sm ${
                  activeTab === tab
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tab === 'summary' ? '概览' : tab === 'trades' ? '交易明细' : '月度收益'}
              </button>
            ))}
          </div>

          {/* Summary Tab */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              {/* Key Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-gray-800 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">总收益</p>
                  <p className={`text-2xl font-bold ${result.summary.totalReturn >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    ${formatNumber(result.summary.totalReturn)}
                  </p>
                  <p className={`text-sm ${result.summary.totalReturnPct >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {formatPercent(result.summary.totalReturnPct)}
                  </p>
                </div>
                <div className="bg-gray-800 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">最大回撤</p>
                  <p className="text-2xl font-bold text-red-400">
                    {formatPercent(-result.summary.maxDrawdownPct)}
                  </p>
                  <p className="text-sm text-gray-500">
                    ${formatNumber(result.summary.maxDrawdown)}
                  </p>
                </div>
                <div className="bg-gray-800 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">胜率</p>
                  <p className="text-2xl font-bold text-white">
                    {formatNumber(result.summary.winRate)}%
                  </p>
                  <p className="text-sm text-gray-500">
                    {result.summary.tradeCount} 笔交易
                  </p>
                </div>
                <div className="bg-gray-800 rounded-lg p-4">
                  <p className="text-gray-400 text-sm">盈亏比</p>
                  <p className="text-2xl font-bold text-white">
                    {formatNumber(result.summary.profitFactor)}
                  </p>
                  <p className="text-sm text-gray-500">
                    夏普比率: {formatNumber(result.summary.sharpeRatio)}
                  </p>
                </div>
              </div>

              {/* Equity Curve */}
              {renderEquityCurve()}
            </div>
          )}

          {/* Trades Tab */}
          {activeTab === 'trades' && (
            <div className="bg-gray-800 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-700">
                  <tr>
                    <th className="px-4 py-2 text-left text-gray-300">入场时间</th>
                    <th className="px-4 py-2 text-left text-gray-300">出场时间</th>
                    <th className="px-4 py-2 text-left text-gray-300">方向</th>
                    <th className="px-4 py-2 text-right text-gray-300">入场价</th>
                    <th className="px-4 py-2 text-right text-gray-300">出场价</th>
                    <th className="px-4 py-2 text-right text-gray-300">盈亏</th>
                    <th className="px-4 py-2 text-left text-gray-300">原因</th>
                  </tr>
                </thead>
                <tbody>
                  {result.trades.map((trade, idx) => (
                    <tr key={idx} className="border-t border-gray-700 hover:bg-gray-750">
                      <td className="px-4 py-2 text-gray-300">{formatDateTime(trade.entryTime)}</td>
                      <td className="px-4 py-2 text-gray-300">{formatDateTime(trade.exitTime)}</td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          trade.side === 'BUY' ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'
                        }`}>
                          {trade.side === 'BUY' ? '买入' : '卖出'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right text-gray-300">${formatNumber(trade.entryPrice)}</td>
                      <td className="px-4 py-2 text-right text-gray-300">${formatNumber(trade.exitPrice)}</td>
                      <td className={`px-4 py-2 text-right ${trade.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        ${formatNumber(trade.pnl)} ({formatPercent(trade.pnlPct)})
                      </td>
                      <td className="px-4 py-2 text-gray-400 text-xs truncate max-w-xs" title={trade.exitReason}>
                        {trade.exitReason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {result.trades.length === 0 && (
                <div className="text-center py-8 text-gray-400">
                  无交易记录
                </div>
              )}
            </div>
          )}

          {/* Monthly Returns Tab */}
          {activeTab === 'monthly' && (
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="grid grid-cols-4 md:grid-cols-6 gap-2">
                {result.monthlyReturns.map((mr, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded text-center ${
                      mr.returnPct >= 0 ? 'bg-green-900/30' : 'bg-red-900/30'
                    }`}
                  >
                    <p className="text-gray-400 text-xs">{mr.year}/{mr.month}</p>
                    <p className={`font-medium ${mr.returnPct >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {formatPercent(mr.returnPct)}
                    </p>
                  </div>
                ))}
              </div>
              {result.monthlyReturns.length === 0 && (
                <div className="text-center py-8 text-gray-400">
                  无月度数据
                </div>
              )}
            </div>
          )}
        </>
      )}

      {result && result.status === 'failed' && (
        <div className="text-center py-8">
          <p className="text-red-400">回测失败: {result.error}</p>
        </div>
      )}
    </div>
  );
}
