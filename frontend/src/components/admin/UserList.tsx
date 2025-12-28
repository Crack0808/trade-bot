/**
 * UserList - 用户列表组件
 */

import { useState, useEffect, useCallback } from 'react';
import { getUserList } from '../../services/adminApi';
import type { UserInfo, UserListResponse } from '../../types/admin';
import { SUPPORTED_CHAINS } from '../../types/admin';
import { UserDetailModal } from './UserDetailModal';
import { UserTradeModal } from './UserTradeModal';

interface UserListProps {
  onRefresh?: () => void;
}

export function UserList({ onRefresh }: UserListProps) {
  const [data, setData] = useState<UserListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [chainFilter, setChainFilter] = useState<number | undefined>();
  const [authFilter, setAuthFilter] = useState<boolean | undefined>();
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [detailUser, setDetailUser] = useState<UserInfo | null>(null);
  const [tradeUser, setTradeUser] = useState<UserInfo | null>(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getUserList({
        page,
        pageSize: 20,
        chainId: chainFilter,
        isAuthorized: authFilter,
        sortBy: 'lastActiveAt',
        sortOrder: 'desc',
      });
      setData(result);
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setIsLoading(false);
    }
  }, [page, chainFilter, authFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleSelectAll = () => {
    if (!data) return;
    if (selectedUsers.size === data.users.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(data.users.map(u => u.walletAddress)));
    }
  };

  const handleSelectUser = (address: string) => {
    const newSelected = new Set(selectedUsers);
    if (newSelected.has(address)) {
      newSelected.delete(address);
    } else {
      newSelected.add(address);
    }
    setSelectedUsers(newSelected);
  };

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const getChainName = (chainId: number) => {
    return SUPPORTED_CHAINS.find(c => c.id === chainId)?.name || `Chain ${chainId}`;
  };

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-4 bg-gray-800 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">链:</label>
          <select
            value={chainFilter ?? ''}
            onChange={e => setChainFilter(e.target.value ? parseInt(e.target.value) : undefined)}
            className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm"
          >
            <option value="">全部</option>
            {SUPPORTED_CHAINS.map(chain => (
              <option key={chain.id} value={chain.id}>{chain.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-400">授权状态:</label>
          <select
            value={authFilter === undefined ? '' : authFilter.toString()}
            onChange={e => setAuthFilter(e.target.value === '' ? undefined : e.target.value === 'true')}
            className="bg-gray-700 border border-gray-600 rounded px-3 py-1.5 text-sm"
          >
            <option value="">全部</option>
            <option value="true">已授权</option>
            <option value="false">未授权</option>
          </select>
        </div>

        <div className="flex-1" />

        <button
          onClick={() => { loadUsers(); onRefresh?.(); }}
          className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm transition-colors"
        >
          🔄 刷新
        </button>

        {selectedUsers.size > 0 && (
          <span className="text-sm text-purple-400">
            已选择 {selectedUsers.size} 个用户
          </span>
        )}
      </div>

      {/* Table */}
      <div className="bg-gray-800 rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-700">
            <tr>
              <th className="px-4 py-3 text-left">
                <input
                  type="checkbox"
                  checked={data?.users.length ? selectedUsers.size === data.users.length : false}
                  onChange={handleSelectAll}
                  className="rounded"
                />
              </th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">状态</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">钱包地址</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">链</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">授权状态</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">最后活跃</th>
              <th className="px-4 py-3 text-center text-sm font-medium text-gray-300">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                  加载中...
                </td>
              </tr>
            ) : data?.users.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                  暂无用户数据
                </td>
              </tr>
            ) : (
              data?.users.map(user => (
                <UserRow
                  key={user.walletAddress}
                  user={user}
                  selected={selectedUsers.has(user.walletAddress)}
                  onSelect={() => handleSelectUser(user.walletAddress)}
                  onViewDetail={() => setDetailUser(user)}
                  onTrade={() => setTradeUser(user)}
                  formatAddress={formatAddress}
                  getChainName={getChainName}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-400">
            共 {data?.total} 个用户
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded text-sm"
            >
              上一页
            </button>
            <span className="text-sm text-gray-400">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded text-sm"
            >
              下一页
            </button>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {detailUser && (
        <UserDetailModal
          user={detailUser}
          onClose={() => setDetailUser(null)}
        />
      )}

      {/* User Trade Modal */}
      {tradeUser && (
        <UserTradeModal
          user={tradeUser}
          onClose={() => setTradeUser(null)}
          onSuccess={() => {
            alert('交易指令已发送');
            loadUsers();
          }}
        />
      )}
    </div>
  );
}

function UserRow({
  user,
  selected,
  onSelect,
  onViewDetail,
  onTrade,
  formatAddress,
  getChainName,
}: {
  user: UserInfo;
  selected: boolean;
  onSelect: () => void;
  onViewDetail: () => void;
  onTrade: () => void;
  formatAddress: (address: string) => string;
  getChainName: (chainId: number) => string;
}) {
  const lastActive = user.lastActiveAt
    ? new Date(user.lastActiveAt).toLocaleString('zh-CN')
    : '-';

  const getAuthStatusBadge = () => {
    const status = user.authStatus || (user.isAuthorized ? 'authorized' : 'registered');
    switch (status) {
      case 'authorized':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">
            ✓ 授权成功
          </span>
        );
      case 'clicked':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-yellow-900/50 text-yellow-400 rounded text-xs">
            ⏳ 点击授权
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">
            📝 已注册
          </span>
        );
    }
  };

  return (
    <tr className="hover:bg-gray-750">
      <td className="px-4 py-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          className="rounded"
        />
      </td>
      <td className="px-4 py-3">
        {user.isOnline ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-900/50 text-green-400 rounded text-xs">
            🟢 在线
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-700 text-gray-400 rounded text-xs">
            ⚫ 离线
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <span className="font-mono text-sm">{formatAddress(user.walletAddress)}</span>
      </td>
      <td className="px-4 py-3">
        <span className="text-sm">{getChainName(user.chainId)}</span>
      </td>
      <td className="px-4 py-3">
        {getAuthStatusBadge()}
      </td>
      <td className="px-4 py-3">
        <span className="text-sm text-gray-400">{lastActive}</span>
      </td>
      <td className="px-4 py-3 text-center">
        <button
          onClick={onViewDetail}
          className="px-3 py-1 bg-purple-600 hover:bg-purple-700 rounded text-xs font-medium transition-colors"
        >
          详情
        </button>
        {user.isAuthorized && (
          <button
            onClick={onTrade}
            className="ml-2 px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-xs font-medium transition-colors"
          >
            交易
          </button>
        )}
      </td>
    </tr>
  );
}
