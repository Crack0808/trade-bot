/**
 * Loading Indicator Component
 * 
 * Professional loading indicators for different states
 * Task 12.3: User experience optimization - loading state indicators
 * Requirements 8.2, 9.2, 9.3
 */

import React from 'react';

interface LoadingIndicatorProps {
  type?: 'spinner' | 'pulse' | 'bars' | 'dots';
  size?: 'sm' | 'md' | 'lg';
  color?: 'blue' | 'green' | 'white' | 'gray';
  message?: string;
  className?: string;
}

export function LoadingIndicator({
  type = 'spinner',
  size = 'md',
  color = 'blue',
  message,
  className = '',
}: LoadingIndicatorProps) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
  };

  const colorClasses = {
    blue: 'border-blue-500',
    green: 'border-green-500',
    white: 'border-white',
    gray: 'border-gray-400',
  };

  const textColorClasses = {
    blue: 'text-blue-400',
    green: 'text-green-400',
    white: 'text-white',
    gray: 'text-gray-400',
  };

  const renderSpinner = () => (
    <div
      className={`${sizeClasses[size]} border-2 ${colorClasses[color]} border-t-transparent rounded-full animate-spin`}
      role="status"
      aria-label="Loading"
    />
  );

  const renderPulse = () => (
    <div className="flex space-x-1">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`${size === 'sm' ? 'w-2 h-2' : size === 'md' ? 'w-3 h-3' : 'w-4 h-4'} 
                     bg-${color}-500 rounded-full animate-pulse`}
          style={{ animationDelay: `${i * 0.2}s` }}
        />
      ))}
    </div>
  );

  const renderBars = () => (
    <div className="flex items-end space-x-1">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`${size === 'sm' ? 'w-1' : size === 'md' ? 'w-1.5' : 'w-2'} 
                     bg-${color}-500 animate-pulse`}
          style={{
            height: `${12 + (i % 2) * 8}px`,
            animationDelay: `${i * 0.15}s`,
            animationDuration: '1s',
          }}
        />
      ))}
    </div>
  );

  const renderDots = () => (
    <div className="flex space-x-1">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`${size === 'sm' ? 'w-1.5 h-1.5' : size === 'md' ? 'w-2 h-2' : 'w-3 h-3'} 
                     bg-${color}-500 rounded-full animate-bounce`}
          style={{ animationDelay: `${i * 0.1}s` }}
        />
      ))}
    </div>
  );

  const renderIndicator = () => {
    switch (type) {
      case 'pulse':
        return renderPulse();
      case 'bars':
        return renderBars();
      case 'dots':
        return renderDots();
      default:
        return renderSpinner();
    }
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {renderIndicator()}
      {message && (
        <span className={`text-sm ${textColorClasses[color]}`}>
          {message}
        </span>
      )}
    </div>
  );
}

/**
 * Chart Loading Indicator
 * Specialized loading indicator for chart loading states
 */
interface ChartLoadingIndicatorProps {
  stage?: 'library' | 'datafeed' | 'historical' | 'ready';
  className?: string;
}

export function ChartLoadingIndicator({ 
  stage = 'library', 
  className = '' 
}: ChartLoadingIndicatorProps) {
  const stages = {
    library: { message: '加载图表库...', progress: 25 },
    datafeed: { message: '连接数据源...', progress: 50 },
    historical: { message: '加载历史数据...', progress: 75 },
    ready: { message: '图表准备就绪', progress: 100 },
  };

  const currentStage = stages[stage];

  return (
    <div className={`flex flex-col items-center justify-center p-6 ${className}`}>
      {/* Progress Ring */}
      <div className="relative w-16 h-16 mb-4">
        <svg className="w-16 h-16 transform -rotate-90" viewBox="0 0 64 64">
          {/* Background circle */}
          <circle
            cx="32"
            cy="32"
            r="28"
            stroke="currentColor"
            strokeWidth="4"
            fill="none"
            className="text-gray-700"
          />
          {/* Progress circle */}
          <circle
            cx="32"
            cy="32"
            r="28"
            stroke="currentColor"
            strokeWidth="4"
            fill="none"
            strokeDasharray={`${2 * Math.PI * 28}`}
            strokeDashoffset={`${2 * Math.PI * 28 * (1 - currentStage.progress / 100)}`}
            className="text-blue-500 transition-all duration-500 ease-out"
            strokeLinecap="round"
          />
        </svg>
        {/* Center icon */}
        <div className="absolute inset-0 flex items-center justify-center">
          <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </div>
      </div>

      {/* Stage message */}
      <div className="text-center">
        <div className="text-white font-medium mb-1">{currentStage.message}</div>
        <div className="text-gray-400 text-sm">{currentStage.progress}%</div>
      </div>

      {/* Stage indicators */}
      <div className="flex items-center gap-2 mt-4">
        {Object.entries(stages).map(([key, stageInfo], index) => (
          <div
            key={key}
            className={`w-2 h-2 rounded-full transition-colors duration-300 ${
              stages[stage].progress >= stageInfo.progress
                ? 'bg-blue-500'
                : 'bg-gray-600'
            }`}
            title={stageInfo.message}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Data Loading Indicator
 * For price data and real-time updates
 */
interface DataLoadingIndicatorProps {
  type: 'price' | 'historical' | 'realtime';
  isLoading: boolean;
  lastUpdate?: Date;
  className?: string;
}

export function DataLoadingIndicator({
  type,
  isLoading,
  lastUpdate,
  className = '',
}: DataLoadingIndicatorProps) {
  const typeConfig = {
    price: {
      icon: '💰',
      loadingMessage: '获取价格...',
      color: 'green',
    },
    historical: {
      icon: '📊',
      loadingMessage: '加载历史数据...',
      color: 'blue',
    },
    realtime: {
      icon: '⚡',
      loadingMessage: '连接实时数据...',
      color: 'blue',
    },
  };

  const config = typeConfig[type];

  if (!isLoading && !lastUpdate) {
    return null;
  }

  return (
    <div className={`flex items-center gap-2 text-sm ${className}`}>
      {isLoading ? (
        <>
          <LoadingIndicator 
            type="dots" 
            size="sm" 
            color={config.color as any}
          />
          <span className="text-gray-400">{config.loadingMessage}</span>
        </>
      ) : lastUpdate ? (
        <>
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          <span className="text-gray-400">
            更新于 {lastUpdate.toLocaleTimeString()}
          </span>
        </>
      ) : null}
    </div>
  );
}

/**
 * Mobile-optimized Loading Indicator
 * Requirements 9.2: Mobile interaction optimization
 */
interface MobileLoadingIndicatorProps {
  message?: string;
  showProgress?: boolean;
  progress?: number;
  className?: string;
}

export function MobileLoadingIndicator({
  message = '加载中...',
  showProgress = false,
  progress = 0,
  className = '',
}: MobileLoadingIndicatorProps) {
  return (
    <div className={`flex flex-col items-center justify-center p-4 ${className}`}>
      {/* Large touch-friendly spinner */}
      <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
      
      {/* Message */}
      <div className="text-white font-medium text-center mb-2">
        {message}
      </div>

      {/* Progress bar for mobile */}
      {showProgress && (
        <div className="w-full max-w-xs">
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300 ease-out"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
          <div className="text-center text-gray-400 text-sm mt-1">
            {Math.round(progress)}%
          </div>
        </div>
      )}
    </div>
  );
}