/**
 * AdminDashboard - 管理员后台主面板
 */

import { useState, useEffect } from 'react';
import { UserList } from './UserList';
import { StrategyManager } from './StrategyManager';
import { ExecutionHistory } from './ExecutionHistory';
import { getAdminStats } from '../../services/adminApi';
import type { AdminStats } from '../../types/admin';

type AdminTab = 'users' | 'strategies' | 'history';

interface AdminDashboardProps {
  onLogout?: () => void;
}

export function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to load stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: string }[] = [
    { id: 'users', label: '用户管理', icon: '👥' },
    { id: 'strategies', label: '策略管理', icon: '📊' },
    { id: 'history', label: '执行历史', icon: '📜' },
  ];

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🔐</span>
            <h1 className="text-xl font-bold">管理员后台</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-400">
              跟单管理系统
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                className="px-3 py-1.5 bg-red-600/20 text-red-400 hover:bg-red-600/30 rounded border border-red-600/30 text-sm transition-colors flex items-center gap-2"
              >
                <span>🚪</span> 退出登录
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Stats Cards */}
      <div className="px-6 py-4">
        <div className="grid grid-cols-7 gap-3">
          <StatCard
            icon="👥"
            label="总用户数"
            value={stats?.totalUsers ?? '-'}
            loading={isLoading}
          />
          <StatCard
            icon="🟢"
            label="在线用户"
            value={stats?.onlineUsers ?? '-'}
            loading={isLoading}
            color="green"
          />
          <StatCard
            icon="📝"
            label="注册用户"
            value={stats?.registeredUsers ?? '-'}
            loading={isLoading}
            color="gray"
          />
          <StatCard
            icon="👆"
            label="点击授权"
            value={stats?.clickedUsers ?? '-'}
            loading={isLoading}
            color="yellow"
          />
          <StatCard
            icon="✅"
            label="授权成功"
            value={stats?.authorizedUsers ?? '-'}
            loading={isLoading}
            highlight
          />
          <StatCard
            icon="📊"
            label="活跃策略"
            value={stats?.activeStrategies ?? '-'}
            loading={isLoading}
          />
          <StatCard
            icon="🔄"
            label="执行次数"
            value={stats?.totalExecutions ?? '-'}
            loading={isLoading}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 border-b border-gray-700">
        <div className="flex gap-1">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-sm font-medium transition-colors ${activeTab === tab.id
                  ? 'text-purple-400 border-b-2 border-purple-400'
                  : 'text-gray-400 hover:text-white'
                }`}
            >
              <span className="mr-2">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === 'users' && <UserList onRefresh={loadStats} />}
        {activeTab === 'strategies' && <StrategyManager onRefresh={loadStats} />}
        {activeTab === 'history' && <ExecutionHistory />}
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  loading,
  highlight,
  color,
}: {
  icon: string;
  label: string;
  value: number | string;
  loading?: boolean;
  highlight?: boolean;
  color?: 'gray' | 'yellow' | 'green' | 'blue';
}) {
  const bgClass = highlight
    ? 'bg-purple-900/30 border border-purple-700'
    : color === 'yellow'
      ? 'bg-yellow-900/20 border border-yellow-700/50'
      : color === 'green'
        ? 'bg-green-900/20 border border-green-700/50'
        : 'bg-gray-800';

  return (
    <div className={`rounded-lg p-4 ${bgClass}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{icon}</span>
        <span className="text-sm text-gray-400">{label}</span>
      </div>
      <div className="text-2xl font-bold">
        {loading ? (
          <div className="w-12 h-6 bg-gray-700 rounded animate-pulse" />
        ) : (
          value
        )}
      </div>
    </div>
  );
}
