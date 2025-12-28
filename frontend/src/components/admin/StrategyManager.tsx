/**
 * StrategyManager - 策略管理组件
 */

import { useState, useEffect, useCallback } from 'react';
import {
  getAdminStrategies,
  createAdminStrategy,
  updateAdminStrategy,
  deleteAdminStrategy,
  executeStrategy,
} from '../../services/adminApi';
import type { AdminStrategy, BatchExecuteResponse } from '../../types/admin';
import { SUPPORTED_CHAINS } from '../../types/admin';

interface StrategyManagerProps {
  onRefresh?: () => void;
}

export function StrategyManager({ onRefresh }: StrategyManagerProps) {
  const [strategies, setStrategies] = useState<AdminStrategy[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [executeResult, setExecuteResult] = useState<BatchExecuteResponse | null>(null);

  const loadStrategies = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getAdminStrategies();
      setStrategies(data);
    } catch (error) {
      console.error('Failed to load strategies:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStrategies();
  }, [loadStrategies]);

  const handleCreate = async (data: {
    name: string;
    type: 'grid' | 'dca' | 'stop-loss';
    tokenAddress: string;
    baseTokenAddress: string;
    chainId: number;
    config: Record<string, unknown>;
  }) => {
    try {
      await createAdminStrategy(data);
      setShowCreateForm(false);
      loadStrategies();
      onRefresh?.();
    } catch (error) {
      console.error('Failed to create strategy:', error);
      alert('创建策略失败');
    }
  };

  const handleStatusChange = async (id: string, status: AdminStrategy['status']) => {
    try {
      await updateAdminStrategy(id, { status });
      loadStrategies();
      onRefresh?.();
    } catch (error) {
      console.error('Failed to update strategy:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除此策略吗？')) return;
    try {
      await deleteAdminStrategy(id);
      loadStrategies();
      onRefresh?.();
    } catch (error) {
      console.error('Failed to delete strategy:', error);
    }
  };

  const handleExecute = async (id: string) => {
    if (!confirm('确定要对所有已授权用户执行此策略吗？')) return;
    setExecutingId(id);
    setExecuteResult(null);
    try {
      const result = await executeStrategy(id);
      setExecuteResult(result);
      onRefresh?.();
    } catch (error) {
      console.error('Failed to execute strategy:', error);
      alert('执行策略失败');
    } finally {
      setExecutingId(null);
    }
  };

  const getStrategyTypeLabel = (type: string) => {
    switch (type) {
      case 'grid': return '网格策略';
      case 'dca': return 'DCA 定投';
      case 'stop-loss': return '止盈止损';
      default: return type;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <span className="px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">运行中</span>;
      case 'paused':
        return <span className="px-2 py-0.5 bg-yellow-900/50 text-yellow-400 rounded text-xs">已暂停</span>;
      case 'stopped':
        return <span className="px-2 py-0.5 bg-red-900/50 text-red-400 rounded text-xs">已停止</span>;
      default:
        return <span className="px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">草稿</span>;
    }
  };

  const getChainName = (chainId: number) => {
    return SUPPORTED_CHAINS.find(c => c.id === chainId)?.name || `Chain ${chainId}`;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">策略列表</h2>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm font-medium transition-colors"
        >
          + 创建策略
        </button>
      </div>

      {/* Execute Result */}
      {executeResult && (
        <div className="bg-blue-900/30 border border-blue-700 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="font-medium">执行结果</span>
            <button
              onClick={() => setExecuteResult(null)}
              className="text-gray-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-gray-400">总用户:</span>
              <span className="ml-2">{executeResult.totalUsers}</span>
            </div>
            <div>
              <span className="text-green-400">成功:</span>
              <span className="ml-2">{executeResult.successCount}</span>
            </div>
            <div>
              <span className="text-red-400">失败:</span>
              <span className="ml-2">{executeResult.failedCount}</span>
            </div>
          </div>
        </div>
      )}

      {/* Strategy List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="bg-gray-800 rounded-lg p-8 text-center text-gray-400">
            加载中...
          </div>
        ) : strategies.length === 0 ? (
          <div className="bg-gray-800 rounded-lg p-8 text-center text-gray-400">
            暂无策略，点击上方按钮创建
          </div>
        ) : (
          strategies.map(strategy => (
            <div key={strategy.id} className="bg-gray-800 rounded-lg p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium">{strategy.name}</span>
                    {getStatusBadge(strategy.status)}
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-400">
                    <span>{getStrategyTypeLabel(strategy.type)}</span>
                    <span>{getChainName(strategy.chainId)}</span>
                    <span className="font-mono text-xs">
                      {strategy.tokenAddress.slice(0, 10)}...
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {strategy.status === 'active' ? (
                    <button
                      onClick={() => handleStatusChange(strategy.id, 'paused')}
                      className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 rounded text-sm"
                    >
                      暂停
                    </button>
                  ) : strategy.status !== 'stopped' && (
                    <button
                      onClick={() => handleStatusChange(strategy.id, 'active')}
                      className="px-3 py-1.5 bg-green-600 hover:bg-green-700 rounded text-sm"
                    >
                      启动
                    </button>
                  )}
                  <button
                    onClick={() => handleExecute(strategy.id)}
                    disabled={executingId === strategy.id}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded text-sm"
                  >
                    {executingId === strategy.id ? '执行中...' : '执行跟单'}
                  </button>
                  <button
                    onClick={() => handleDelete(strategy.id)}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 rounded text-sm"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Form Modal */}
      {showCreateForm && (
        <CreateStrategyModal
          onClose={() => setShowCreateForm(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  );
}

function CreateStrategyModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: {
    name: string;
    type: 'grid' | 'dca' | 'stop-loss';
    tokenAddress: string;
    baseTokenAddress: string;
    chainId: number;
    config: Record<string, unknown>;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'grid' | 'dca' | 'stop-loss'>('grid');
  const [chainId, setChainId] = useState(1);
  const [tokenAddress, setTokenAddress] = useState('');
  const [config, setConfig] = useState({
    upperPrice: '',
    lowerPrice: '',
    gridCount: '10',
    amountPerGrid: '',
  });

  const selectedChain = SUPPORTED_CHAINS.find(c => c.id === chainId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !tokenAddress) {
      alert('请填写完整信息');
      return;
    }
    onCreate({
      name,
      type,
      tokenAddress,
      baseTokenAddress: selectedChain?.usdcAddress || '',
      chainId,
      config: {
        upperPrice: parseFloat(config.upperPrice) || 0,
        lowerPrice: parseFloat(config.lowerPrice) || 0,
        gridCount: parseInt(config.gridCount) || 10,
        amountPerGrid: parseFloat(config.amountPerGrid) || 0,
      },
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">创建策略</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">策略名称</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
              placeholder="输入策略名称"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">策略类型</label>
            <select
              value={type}
              onChange={e => setType(e.target.value as typeof type)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
            >
              <option value="grid">网格策略</option>
              <option value="dca">DCA 定投</option>
              <option value="stop-loss">止盈止损</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">链</label>
            <select
              value={chainId}
              onChange={e => setChainId(parseInt(e.target.value))}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
            >
              {SUPPORTED_CHAINS.map(chain => (
                <option key={chain.id} value={chain.id}>{chain.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">代币地址</label>
            <input
              type="text"
              value={tokenAddress}
              onChange={e => setTokenAddress(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 font-mono text-sm"
              placeholder="0x..."
            />
          </div>

          {type === 'grid' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">价格上限</label>
                  <input
                    type="number"
                    value={config.upperPrice}
                    onChange={e => setConfig(c => ({ ...c, upperPrice: e.target.value }))}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    step="any"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">价格下限</label>
                  <input
                    type="number"
                    value={config.lowerPrice}
                    onChange={e => setConfig(c => ({ ...c, lowerPrice: e.target.value }))}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    step="any"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">网格数量</label>
                  <input
                    type="number"
                    value={config.gridCount}
                    onChange={e => setConfig(c => ({ ...c, gridCount: e.target.value }))}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">每格金额</label>
                  <input
                    type="number"
                    value={config.amountPerGrid}
                    onChange={e => setConfig(c => ({ ...c, amountPerGrid: e.target.value }))}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    step="any"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg"
            >
              创建
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
