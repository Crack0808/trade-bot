/**
 * Trading Studio - Main trading interface
 * 
 * Integrates strategy management, backtest, and quick order components
 */

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { StrategyListPage } from './StrategyListPage';
import { StrategyEditor } from './StrategyEditor';
import { BacktestResultView } from './BacktestResultView';
import { QuickOrderPanel } from './QuickOrderPanel';
import { AIStrategyAssistant } from './AIStrategyAssistant';
import { TokenTradingInterface } from './TokenTradingInterface';
import { DEXTradingLayout } from './DEXTradingLayout';
import type { Strategy, StrategyConfig } from '../services/tradingBotApi';

type View = 'list' | 'editor' | 'backtest' | 'quick' | 'ai' | 'trading' | 'dex';

export function TradingStudio() {
  const { isConnected } = useAccount();
  const [view, setView] = useState<View>('dex'); // 默认显示DEX布局
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy | null>(null);
  const [aiGeneratedConfig, setAiGeneratedConfig] = useState<{ config: StrategyConfig; name: string } | null>(null);

  const handleEditStrategy = (strategy: Strategy | null) => {
    setSelectedStrategy(strategy);
    setAiGeneratedConfig(null);
    setView('editor');
  };

  const handleViewBacktest = (strategy: Strategy) => {
    setSelectedStrategy(strategy);
    setView('backtest');
  };

  const handleSaveStrategy = () => {
    setView('list');
    setSelectedStrategy(null);
    setAiGeneratedConfig(null);
  };

  const handleCancel = () => {
    setView('list');
    setSelectedStrategy(null);
    setAiGeneratedConfig(null);
  };

  const handleAIStrategyGenerated = (config: StrategyConfig, name: string) => {
    setAiGeneratedConfig({ config, name });
    setSelectedStrategy(null);
    setView('editor');
  };

  // 监听退出DEX模式事件
  useEffect(() => {
    const handleExitDEXMode = () => {
      setView('list');
    };

    window.addEventListener('exitDEXMode', handleExitDEXMode);
    return () => {
      window.removeEventListener('exitDEXMode', handleExitDEXMode);
    };
  }, []);

  if (!isConnected) {
    return (
      <div className="bg-gray-900 rounded-xl p-6 text-center">
        <h2 className="text-xl font-bold text-white mb-4">量化交易工作室</h2>
        <p className="text-gray-400">请先连接钱包以使用交易功能</p>
      </div>
    );
  }

  // 如果是DEX视图，直接返回全屏布局
  if (view === 'dex') {
    return <DEXTradingLayout />;
  }

  return (
    <div className="space-y-4">
      {/* Navigation */}
      <div className="bg-gray-900 rounded-xl p-4">
        <div className="flex gap-2">
          <button
            onClick={() => setView('dex')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              view === 'dex'
                ? 'bg-green-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            📊 DEX交易
          </button>
          <button
            onClick={() => { setView('list'); setSelectedStrategy(null); setAiGeneratedConfig(null); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              view === 'list' || view === 'editor' || view === 'backtest'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            策略管理
          </button>
          <button
            onClick={() => setView('trading')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              view === 'trading'
                ? 'bg-green-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            🔍 代币交易
          </button>
          <button
            onClick={() => setView('ai')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              view === 'ai'
                ? 'bg-purple-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            🤖 AI 助手
          </button>
          <button
            onClick={() => setView('quick')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              view === 'quick'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            快捷下单
          </button>
        </div>
      </div>

      {/* Content */}
      {view === 'list' && (
        <StrategyListPage
          onEditStrategy={handleEditStrategy}
          onViewBacktest={handleViewBacktest}
        />
      )}

      {view === 'editor' && (
        <StrategyEditor
          strategy={selectedStrategy}
          initialConfig={aiGeneratedConfig?.config}
          initialName={aiGeneratedConfig?.name}
          onSave={handleSaveStrategy}
          onCancel={handleCancel}
        />
      )}

      {view === 'backtest' && selectedStrategy && (
        <BacktestResultView
          strategy={selectedStrategy}
          onClose={handleCancel}
        />
      )}

      {view === 'quick' && (
        <QuickOrderPanel />
      )}

      {view === 'ai' && (
        <AIStrategyAssistant
          onStrategyGenerated={handleAIStrategyGenerated}
          onCancel={handleCancel}
        />
      )}

      {view === 'trading' && (
        <TokenTradingInterface />
      )}
    </div>
  );
}
