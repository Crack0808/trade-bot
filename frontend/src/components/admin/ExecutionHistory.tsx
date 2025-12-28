/**
 * ExecutionHistory - 执行历史组件
 */

import { useState, useEffect, useCallback } from 'react';
import { getExecutionHistory, getAdminStrategies } from '../../services/adminApi';
import type { CopyTradeExecution, AdminStrategy } from '../../types/admin';

export function ExecutionHistory() {
  const [executions, setExecutions] = useState<CopyTradeExecution[]>([]);
  const [strategies, setStrategies] = useState<AdminStrategy[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [strategyFilter, setStrategyFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [executionData, strategyData] = await Promise.all([
        getExecutionHistory({
          strategyId: strategyFilter || undefined,
        }),
        getAdminStrategies(),
      ]);
      
      let filtered = executionData;
      if (statusFilter) {
        filtered = filtered.filter(e => e.status === statusFilter);
      }
      
      setExecutions(filtered);
      setStrategies(strategyData);
    } catch (error) {
      console.error('Failed to load execution history:', error);
    } finally {
      setIsLoading(false);
    }
  }, [strategyFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getStrategyName = (strategyId: string) => {
    return strategies.find(s => s.id === strategyId)?.name || strategyId.slice(0, 8);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
        return <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">成功</span>;
      case 'failed':
        return <span className="px-2 py-0.5 bg-red-900/50 text-red-400 rounded text-xs">失败</span>;
      case 'executing':
        return <span className="px-2 py-0.5 bg-blue-900/50 text-blue-400 rounded text-xs">执行中</span>;
      default:
        return <span className="px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">待执行</span>;
    }
  };

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('zh-CN');
  };

  // 统计数据
  const stats = {
    total: executions.length,
    success: executions.filter(e => e.status === 'success').length,
    failed: executions.filter(e => e.status === 'failed').length,
    pending: executions.filter(e => e.status === 'pending' || e.status === 'executing').length,
  };

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-sm text-gray-400">总执行</div>
          <div className="text-xl font-bold">{stats.total}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-sm text-green-400">成功</div>
          <div className="text-xl font-bold text-green-400">{stats.success}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-sm text-red-400">失败</div>
          <div className="text-xl font-bold text-red-400">{stats.failed}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-sm text-blue-400">进行中</div>
          <div className="text-xl font-bold text-blue-400">{stats.pending}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 bg-gray-800 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">策略:</label>
          <select
            value={strategyFilter}
            onChange={e => setStrategyFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm"
          >
            <option value="">全部</option>
            {strategies.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">状态:</label>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm"
          >
            <option value="">全部</option>
            <option value="success">成功</option>
            <option value="failed">失败</option>
            <option value="pending">待执行</option>
            <option value="executing">执行中</option>
          </select>
        </div>

        <div className="flex-1" />

        <button
          onClick={loadData}
          className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm transition-colors"
        >
          🔄 刷新
        </button>
      </div>

      {/* Table */}
      <div className="bg-gray-800 rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-700">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">策略</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">用户地址</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">状态</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">交易哈希</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">执行时间</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  加载中...
                </td>
              </tr>
            ) : executions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  暂无执行记录
                </td>
              </tr>
            ) : (
              executions.map(execution => (
                <tr key={execution.id} className="hover:bg-gray-750">
                  <td className="px-4 py-3">
                    <span className="text-sm">{getStrategyName(execution.adminStrategyId)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-sm">{formatAddress(execution.userAddress)}</span>
                  </td>
                  <td className="px-4 py-3">
                    {getStatusBadge(execution.status)}
                    {execution.errorMessage && (
                      <div className="text-xs text-red-400 mt-1">{execution.errorMessage}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {execution.txHash ? (
                      <span className="font-mono text-xs text-blue-400">
                        {execution.txHash.slice(0, 10)}...
                      </span>
                    ) : (
                      <span className="text-gray-500">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-gray-400">{formatTime(execution.executedAt)}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
