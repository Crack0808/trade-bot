/**
 * Error Message Component
 * 
 * User-friendly error messages with recovery actions
 * Task 12.3: User experience optimization - error message improvements
 * Requirements 8.2: User-friendly error messages
 */

import React from 'react';

interface ErrorMessageProps {
  type?: 'chart' | 'data' | 'network' | 'general';
  title?: string;
  message: string;
  details?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  retryLabel?: string;
  showDetails?: boolean;
  className?: string;
}

export function ErrorMessage({
  type = 'general',
  title,
  message,
  details,
  onRetry,
  onDismiss,
  retryLabel = '重试',
  showDetails = false,
  className = '',
}: ErrorMessageProps) {
  const [showDetailedInfo, setShowDetailedInfo] = React.useState(false);

  const typeConfig = {
    chart: {
      icon: '📊',
      color: 'red',
      defaultTitle: '图表加载失败',
      suggestions: [
        '检查网络连接',
        '刷新页面重试',
        '清除浏览器缓存',
      ],
    },
    data: {
      icon: '📡',
      color: 'orange',
      defaultTitle: '数据获取失败',
      suggestions: [
        '检查网络连接',
        '稍后重试',
        '切换到其他代币',
      ],
    },
    network: {
      icon: '🌐',
      color: 'yellow',
      defaultTitle: '网络连接问题',
      suggestions: [
        '检查网络连接',
        '切换网络',
        '稍后重试',
      ],
    },
    general: {
      icon: '⚠️',
      color: 'red',
      defaultTitle: '发生错误',
      suggestions: [
        '刷新页面',
        '稍后重试',
        '联系技术支持',
      ],
    },
  };

  const config = typeConfig[type];
  const displayTitle = title || config.defaultTitle;

  const colorClasses = {
    red: {
      bg: 'bg-red-900/50',
      border: 'border-red-700',
      text: 'text-red-400',
      button: 'bg-red-600 hover:bg-red-700',
    },
    orange: {
      bg: 'bg-orange-900/50',
      border: 'border-orange-700',
      text: 'text-orange-400',
      button: 'bg-orange-600 hover:bg-orange-700',
    },
    yellow: {
      bg: 'bg-yellow-900/50',
      border: 'border-yellow-700',
      text: 'text-yellow-400',
      button: 'bg-yellow-600 hover:bg-yellow-700',
    },
  };

  const colors = colorClasses[config.color as keyof typeof colorClasses];

  return (
    <div className={`${colors.bg} ${colors.border} border rounded-lg p-4 ${className}`}>
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className="text-2xl flex-shrink-0 mt-0.5">
          {config.icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Title */}
          <div className={`font-medium ${colors.text} mb-1`}>
            {displayTitle}
          </div>

          {/* Message */}
          <div className="text-gray-300 text-sm mb-3">
            {message}
          </div>

          {/* Suggestions */}
          <div className="mb-3">
            <div className="text-gray-400 text-xs mb-2">建议解决方案：</div>
            <ul className="text-gray-400 text-xs space-y-1">
              {config.suggestions.map((suggestion, index) => (
                <li key={index} className="flex items-center gap-2">
                  <div className="w-1 h-1 bg-gray-500 rounded-full flex-shrink-0" />
                  {suggestion}
                </li>
              ))}
            </ul>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {onRetry && (
              <button
                onClick={onRetry}
                className={`px-3 py-1.5 ${colors.button} text-white text-sm rounded transition-colors flex items-center gap-1`}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                {retryLabel}
              </button>
            )}

            {details && (
              <button
                onClick={() => setShowDetailedInfo(!showDetailedInfo)}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded transition-colors"
              >
                {showDetailedInfo ? '隐藏详情' : '查看详情'}
              </button>
            )}

            {onDismiss && (
              <button
                onClick={onDismiss}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded transition-colors"
              >
                忽略
              </button>
            )}
          </div>

          {/* Detailed information */}
          {details && showDetailedInfo && (
            <div className="mt-3 p-3 bg-gray-800/50 rounded border border-gray-700">
              <div className="text-gray-400 text-xs mb-1">错误详情：</div>
              <div className="text-gray-300 text-xs font-mono break-all">
                {details}
              </div>
            </div>
          )}
        </div>

        {/* Dismiss button */}
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0"
            title="关闭"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Chart Error Component
 * Specialized error display for chart-related errors
 */
interface ChartErrorProps {
  error: string;
  onRetry?: () => void;
  onFallback?: () => void;
  retryCount?: number;
  maxRetries?: number;
  className?: string;
}

export function ChartError({
  error,
  onRetry,
  onFallback,
  retryCount = 0,
  maxRetries = 3,
  className = '',
}: ChartErrorProps) {
  const canRetry = retryCount < maxRetries;
  
  // Determine error type and provide specific guidance
  const getErrorGuidance = (errorMessage: string) => {
    if (errorMessage.includes('TradingView library') || errorMessage.includes('LIBRARY_NOT_LOADED')) {
      return {
        type: 'library' as const,
        title: 'TradingView 库加载失败',
        suggestions: [
          '检查网络连接是否稳定',
          '禁用广告拦截器',
          '清除浏览器缓存后重试',
          '使用简化图表作为备选',
        ],
      };
    }
    
    if (errorMessage.includes('datafeed') || errorMessage.includes('data')) {
      return {
        type: 'data' as const,
        title: '数据源连接失败',
        suggestions: [
          '检查网络连接',
          '稍后重试',
          '切换到其他交易对',
        ],
      };
    }
    
    return {
      type: 'general' as const,
      title: '图表初始化失败',
      suggestions: [
        '刷新页面重试',
        '检查浏览器兼容性',
        '联系技术支持',
      ],
    };
  };

  const guidance = getErrorGuidance(error);

  return (
    <div className={`bg-red-900/50 border border-red-700 rounded-lg p-6 text-center ${className}`}>
      {/* Error icon */}
      <div className="text-4xl mb-4">🚫</div>
      
      {/* Title */}
      <h3 className="text-lg font-semibold text-red-400 mb-2">
        {guidance.title}
      </h3>
      
      {/* Error message */}
      <p className="text-gray-300 text-sm mb-4">
        {error}
      </p>

      {/* Retry information */}
      {retryCount > 0 && (
        <div className="text-gray-400 text-xs mb-4">
          已重试 {retryCount} 次 {maxRetries > 0 && `(最多 ${maxRetries} 次)`}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center justify-center gap-3 mb-4">
        {canRetry && onRetry && (
          <button
            onClick={onRetry}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm rounded transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            重试 ({maxRetries - retryCount} 次剩余)
          </button>
        )}

        {onFallback && (
          <button
            onClick={onFallback}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white text-sm rounded transition-colors"
          >
            使用简化图表
          </button>
        )}
      </div>

      {/* Suggestions */}
      <div className="text-left">
        <div className="text-gray-400 text-xs mb-2">建议解决方案：</div>
        <ul className="text-gray-400 text-xs space-y-1">
          {guidance.suggestions.map((suggestion, index) => (
            <li key={index} className="flex items-start gap-2">
              <div className="w-1 h-1 bg-gray-500 rounded-full flex-shrink-0 mt-1.5" />
              {suggestion}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * Mobile-optimized Error Message
 * Requirements 9.2: Mobile interaction optimization
 */
interface MobileErrorMessageProps {
  title: string;
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function MobileErrorMessage({
  title,
  message,
  onRetry,
  onDismiss,
  className = '',
}: MobileErrorMessageProps) {
  return (
    <div className={`bg-red-900/50 border border-red-700 rounded-lg p-4 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="text-xl">⚠️</div>
          <h3 className="text-red-400 font-medium">{title}</h3>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="text-gray-500 hover:text-gray-300 p-1"
            aria-label="关闭"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Message */}
      <p className="text-gray-300 text-sm mb-4">
        {message}
      </p>

      {/* Action button - full width for mobile */}
      {onRetry && (
        <button
          onClick={onRetry}
          className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded transition-colors flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          重试
        </button>
      )}
    </div>
  );
}