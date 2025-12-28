/**
 * Data Freshness Monitor Component
 * 
 * Monitors data freshness and provides user alerts for stale data
 * Task 11.2: Implement data freshness monitoring
 * Requirements 10.6
 */

import React, { useState, useEffect, useCallback } from 'react';

interface DataFreshnessMonitorProps {
  lastUpdate?: Date | null;
  staleThresholdMs?: number;
  onStaleData?: (isStale: boolean) => void;
  onRefreshRequest?: () => void;
  className?: string;
  showAlways?: boolean;
}

interface FreshnessStatus {
  isStale: boolean;
  isCritical: boolean;
  timeAgo: string;
  severity: 'fresh' | 'warning' | 'stale' | 'critical';
}

export function DataFreshnessMonitor({
  lastUpdate,
  staleThresholdMs = 5 * 60 * 1000, // 5 minutes default
  onStaleData,
  onRefreshRequest,
  className = "",
  showAlways = false
}: DataFreshnessMonitorProps) {
  const [freshnessStatus, setFreshnessStatus] = useState<FreshnessStatus>({
    isStale: false,
    isCritical: false,
    timeAgo: '',
    severity: 'fresh'
  });
  const [isVisible, setIsVisible] = useState(false);
  const [autoRefreshAttempts, setAutoRefreshAttempts] = useState(0);

  // Calculate freshness status
  const calculateFreshness = useCallback((): FreshnessStatus => {
    if (!lastUpdate) {
      return {
        isStale: true,
        isCritical: true,
        timeAgo: '无数据',
        severity: 'critical'
      };
    }

    const now = Date.now();
    const updateTime = lastUpdate.getTime();
    const ageMs = now - updateTime;
    
    // Calculate time ago string
    const timeAgo = formatTimeAgo(ageMs);
    
    // Determine severity levels
    const isStale = ageMs > staleThresholdMs;
    const isCritical = ageMs > (staleThresholdMs * 2); // Critical after 2x threshold
    
    let severity: FreshnessStatus['severity'] = 'fresh';
    if (isCritical) {
      severity = 'critical';
    } else if (isStale) {
      severity = 'stale';
    } else if (ageMs > (staleThresholdMs * 0.7)) {
      severity = 'warning'; // Warning at 70% of threshold
    }

    return {
      isStale,
      isCritical,
      timeAgo,
      severity
    };
  }, [lastUpdate, staleThresholdMs]);

  // Format time ago string
  const formatTimeAgo = (ageMs: number): string => {
    const seconds = Math.floor(ageMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}天前`;
    if (hours > 0) return `${hours}小时前`;
    if (minutes > 0) return `${minutes}分钟前`;
    if (seconds > 30) return `${seconds}秒前`;
    return '刚刚';
  };

  // Update freshness status periodically
  useEffect(() => {
    const updateStatus = () => {
      const newStatus = calculateFreshness();
      setFreshnessStatus(newStatus);
      
      // Show/hide based on staleness and showAlways prop
      setIsVisible(showAlways || newStatus.isStale);
      
      // Notify parent of staleness change
      if (onStaleData && newStatus.isStale !== freshnessStatus.isStale) {
        onStaleData(newStatus.isStale);
      }
    };

    // Update immediately
    updateStatus();

    // Update every 30 seconds
    const interval = setInterval(updateStatus, 30000);

    return () => clearInterval(interval);
  }, [lastUpdate, staleThresholdMs, calculateFreshness, onStaleData, freshnessStatus.isStale, showAlways]);

  // Auto-refresh for critical staleness
  useEffect(() => {
    if (freshnessStatus.isCritical && autoRefreshAttempts < 3 && onRefreshRequest) {
      const timeout = setTimeout(() => {
        console.log('Auto-refreshing stale data...');
        onRefreshRequest();
        setAutoRefreshAttempts(prev => prev + 1);
      }, 2000); // Wait 2 seconds before auto-refresh

      return () => clearTimeout(timeout);
    }
  }, [freshnessStatus.isCritical, autoRefreshAttempts, onRefreshRequest]);

  // Reset auto-refresh attempts when data is fresh
  useEffect(() => {
    if (!freshnessStatus.isStale) {
      setAutoRefreshAttempts(0);
    }
  }, [freshnessStatus.isStale]);

  // Don't render if not visible
  if (!isVisible) {
    return null;
  }

  // Get styling based on severity
  const getSeverityStyles = (severity: FreshnessStatus['severity']) => {
    switch (severity) {
      case 'fresh':
        return {
          bg: 'bg-green-900/50',
          border: 'border-green-700',
          text: 'text-green-400',
          icon: '✓'
        };
      case 'warning':
        return {
          bg: 'bg-yellow-900/50',
          border: 'border-yellow-700',
          text: 'text-yellow-400',
          icon: '⚠'
        };
      case 'stale':
        return {
          bg: 'bg-orange-900/50',
          border: 'border-orange-700',
          text: 'text-orange-400',
          icon: '⏰'
        };
      case 'critical':
        return {
          bg: 'bg-red-900/50',
          border: 'border-red-700',
          text: 'text-red-400',
          icon: '🚨'
        };
      default:
        return {
          bg: 'bg-gray-900/50',
          border: 'border-gray-700',
          text: 'text-gray-400',
          icon: '?'
        };
    }
  };

  const styles = getSeverityStyles(freshnessStatus.severity);

  return (
    <div className={`${styles.bg} ${styles.border} border rounded-lg p-3 ${className}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm">{styles.icon}</span>
          <div>
            <div className={`text-sm font-medium ${styles.text}`}>
              {freshnessStatus.severity === 'fresh' && '数据最新'}
              {freshnessStatus.severity === 'warning' && '数据即将过期'}
              {freshnessStatus.severity === 'stale' && '数据已过期'}
              {freshnessStatus.severity === 'critical' && '数据严重过期'}
            </div>
            <div className="text-xs text-gray-500">
              {freshnessStatus.timeAgo}更新
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Auto-refresh indicator */}
          {freshnessStatus.isCritical && autoRefreshAttempts > 0 && autoRefreshAttempts < 3 && (
            <div className="flex items-center gap-1 text-xs text-blue-400">
              <div className="w-3 h-3 border border-blue-400 border-t-transparent rounded-full animate-spin"></div>
              <span>自动刷新中...</span>
            </div>
          )}

          {/* Manual refresh button */}
          {onRefreshRequest && (
            <button
              onClick={onRefreshRequest}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                freshnessStatus.isCritical
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : freshnessStatus.isStale
                  ? 'bg-orange-600 text-white hover:bg-orange-700'
                  : 'bg-gray-600 text-gray-200 hover:bg-gray-700'
              }`}
              title="手动刷新数据"
            >
              刷新
            </button>
          )}
        </div>
      </div>

      {/* Additional info for stale/critical data */}
      {(freshnessStatus.isStale || freshnessStatus.isCritical) && (
        <div className="mt-2 pt-2 border-t border-gray-700">
          <div className="text-xs text-gray-400">
            {freshnessStatus.isCritical ? (
              <>
                数据已严重过期，可能影响交易决策。
                {autoRefreshAttempts >= 3 && ' 自动刷新已达上限，请手动刷新。'}
              </>
            ) : (
              '数据可能不是最新的，建议刷新获取最新价格。'
            )}
          </div>
          
          {/* Freshness threshold info */}
          <div className="text-xs text-gray-500 mt-1">
            数据新鲜度阈值: {Math.floor(staleThresholdMs / 60000)}分钟
          </div>
        </div>
      )}
    </div>
  );
}

// Hook for managing data freshness across multiple data sources
export function useDataFreshnessMonitor(dataSources: Array<{ name: string; lastUpdate?: Date | null }>) {
  const [overallFreshness, setOverallFreshness] = useState<{
    isStale: boolean;
    staleSources: string[];
    freshSources: string[];
    oldestUpdate?: Date;
  }>({
    isStale: false,
    staleSources: [],
    freshSources: [],
  });

  useEffect(() => {
    const staleThreshold = 5 * 60 * 1000; // 5 minutes
    const now = Date.now();
    
    const staleSources: string[] = [];
    const freshSources: string[] = [];
    let oldestUpdate: Date | undefined;

    dataSources.forEach(source => {
      if (!source.lastUpdate) {
        staleSources.push(source.name);
        return;
      }

      const age = now - source.lastUpdate.getTime();
      if (age > staleThreshold) {
        staleSources.push(source.name);
      } else {
        freshSources.push(source.name);
      }

      if (!oldestUpdate || source.lastUpdate < oldestUpdate) {
        oldestUpdate = source.lastUpdate;
      }
    });

    setOverallFreshness({
      isStale: staleSources.length > 0,
      staleSources,
      freshSources,
      oldestUpdate,
    });
  }, [dataSources]);

  return overallFreshness;
}

// Component for displaying overall freshness status
export function OverallFreshnessIndicator({ 
  dataSources, 
  className = "" 
}: { 
  dataSources: Array<{ name: string; lastUpdate?: Date | null }>;
  className?: string;
}) {
  const freshness = useDataFreshnessMonitor(dataSources);

  if (!freshness.isStale) {
    return (
      <div className={`flex items-center gap-1 text-xs text-green-400 ${className}`}>
        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
        <span>所有数据最新</span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-1 text-xs text-orange-400 ${className}`}>
      <div className="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></div>
      <span>{freshness.staleSources.length}个数据源过期</span>
    </div>
  );
}