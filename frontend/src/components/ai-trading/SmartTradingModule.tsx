/**
 * Smart Trading Module - AI 智能交易模块
 */

import { useState } from 'react';
import type { SmartTradingAnalysis } from '../../types/ai-trading';

interface SmartTradingModuleProps {
  tokenSymbol: string;
  baseSymbol: string;
  currentPrice: number;
  tokenAddress: string;
  chainId: number;
  onExecute: (analysis: SmartTradingAnalysis) => void;
  onCancel: () => void;
}

type ViewState = 'confirm' | 'analyzing' | 'result';

export function SmartTradingModule({
  tokenSymbol,
  baseSymbol,
  currentPrice,
  onExecute,
  onCancel,
}: SmartTradingModuleProps) {
  const [viewState, setViewState] = useState<ViewState>('confirm');
  const [analysis, setAnalysis] = useState<SmartTradingAnalysis | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);

  // Mock AI 分析函数
  const performAnalysis = async (): Promise<SmartTradingAnalysis> => {
    // 模拟 API 延迟
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // 生成模拟分析结果
    const isBullish = Math.random() > 0.4; // 60% 概率看涨
    const direction = isBullish ? 'buy' : 'sell';
    const positionPercent = 10 + Math.floor(Math.random() * 20); // 10-30%
    
    return {
      direction,
      positionPercent,
      entryPriceMin: currentPrice * (isBullish ? 0.98 : 1.0),
      entryPriceMax: currentPrice * (isBullish ? 1.0 : 1.02),
      stopLossPrice: currentPrice * (isBullish ? 0.95 : 1.05),
      takeProfitPrice: currentPrice * (isBullish ? 1.1 : 0.9),
      confidence: 65 + Math.floor(Math.random() * 25), // 65-90%
      reason: isBullish 
        ? `RSI 指标显示超卖信号 (${(25 + Math.random() * 10).toFixed(0)})，MACD 出现金叉，MA20 上穿 MA50，短期看涨。建议在当前价位附近建立多头仓位。`
        : `RSI 指标显示超买信号 (${(70 + Math.random() * 10).toFixed(0)})，MACD 出现死叉，价格跌破 MA20，短期看跌。建议减仓或建立空头仓位。`,
      indicators: {
        rsi: isBullish ? 28 + Math.random() * 10 : 72 + Math.random() * 10,
        macd: { value: isBullish ? 0.5 : -0.5, signal: isBullish ? 0.3 : -0.3 },
        ma20: currentPrice * (isBullish ? 0.98 : 1.02),
        ma50: currentPrice * (isBullish ? 0.95 : 1.05),
      },
    };
  };

  const handleStartAnalysis = async () => {
    setViewState('analyzing');
    try {
      const result = await performAnalysis();
      setAnalysis(result);
      setViewState('result');
    } catch (error) {
      console.error('Analysis failed:', error);
      setViewState('confirm');
    }
  };

  const handleExecute = async () => {
    if (!analysis) return;
    setIsExecuting(true);
    try {
      // 模拟执行延迟
      await new Promise(resolve => setTimeout(resolve, 1000));
      onExecute(analysis);
    } catch (error) {
      console.error('Execution failed:', error);
    } finally {
      setIsExecuting(false);
    }
  };

  // 确认对话框
  if (viewState === 'confirm') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <span>🤖</span>
            <span>AI 智能交易</span>
          </h3>
          <button onClick={onCancel} className="text-gray-400 hover:text-white">
            ✕
          </button>
        </div>

        <div className="text-sm text-gray-400">
          {tokenSymbol}/{baseSymbol} · 当前价格: ${currentPrice.toFixed(2)}
        </div>

        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-white mb-3">AI 将分析当前 K 线走势：</div>
          <ul className="space-y-2 text-sm text-gray-300">
            <li className="flex items-center gap-2">
              <span className="text-blue-400">•</span>
              识别趋势方向
            </li>
            <li className="flex items-center gap-2">
              <span className="text-blue-400">•</span>
              计算最佳入场点
            </li>
            <li className="flex items-center gap-2">
              <span className="text-blue-400">•</span>
              建议仓位大小
            </li>
            <li className="flex items-center gap-2">
              <span className="text-blue-400">•</span>
              设置止盈止损
            </li>
          </ul>
        </div>

        <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-3">
          <div className="text-xs text-yellow-300">
            ⚠️ 风险提示：AI 分析仅供参考，不构成投资建议。请根据自身风险承受能力谨慎决策。
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm"
          >
            取消
          </button>
          <button
            onClick={handleStartAnalysis}
            className="flex-1 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
          >
            确认启动
          </button>
        </div>
      </div>
    );
  }

  // 分析中
  if (viewState === 'analyzing') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <span>🤖</span>
            <span>AI 智能交易</span>
          </h3>
        </div>

        <div className="flex flex-col items-center justify-center py-8">
          <div className="w-16 h-16 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-4" />
          <div className="text-white font-medium mb-2">AI 正在分析...</div>
          <div className="text-sm text-gray-400">分析 K 线走势和技术指标</div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span>读取历史 K 线数据</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span>计算技术指标</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
            <span>AI 模型分析中...</span>
          </div>
        </div>
      </div>
    );
  }

  // 分析结果
  if (viewState === 'result' && analysis) {
    const isBuy = analysis.direction === 'buy';
    
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <span>📊</span>
            <span>AI 分析结果</span>
          </h3>
          <button onClick={onCancel} className="text-gray-400 hover:text-white">
            ✕
          </button>
        </div>

        {/* 主要建议 */}
        <div className={`rounded-lg p-4 ${isBuy ? 'bg-green-900/30 border border-green-700' : 'bg-red-900/30 border border-red-700'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-lg font-bold ${isBuy ? 'text-green-400' : 'text-red-400'}`}>
              {isBuy ? '↗ 建议买入' : '↘ 建议卖出'}
            </span>
            <span className="text-sm text-gray-400">
              置信度: {analysis.confidence}%
            </span>
          </div>
          <div className="text-sm text-gray-300">
            建议仓位: <span className="text-white font-medium">{analysis.positionPercent}%</span> 资金
          </div>
        </div>

        {/* 价格区间 */}
        <div className="bg-gray-800 rounded-lg p-3 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">入场价格</span>
            <span className="text-white">
              ${analysis.entryPriceMin.toFixed(2)} - ${analysis.entryPriceMax.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">止损价格</span>
            <span className="text-red-400">
              ${analysis.stopLossPrice.toFixed(2)} ({((analysis.stopLossPrice - currentPrice) / currentPrice * 100).toFixed(1)}%)
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">止盈价格</span>
            <span className="text-green-400">
              ${analysis.takeProfitPrice.toFixed(2)} ({((analysis.takeProfitPrice - currentPrice) / currentPrice * 100).toFixed(1)}%)
            </span>
          </div>
        </div>

        {/* 技术指标 */}
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="text-xs text-gray-400 mb-2">技术指标</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {analysis.indicators.rsi && (
              <div className="flex justify-between">
                <span className="text-gray-400">RSI</span>
                <span className={analysis.indicators.rsi < 30 ? 'text-green-400' : analysis.indicators.rsi > 70 ? 'text-red-400' : 'text-white'}>
                  {analysis.indicators.rsi.toFixed(1)}
                </span>
              </div>
            )}
            {analysis.indicators.macd && (
              <div className="flex justify-between">
                <span className="text-gray-400">MACD</span>
                <span className={analysis.indicators.macd.value > 0 ? 'text-green-400' : 'text-red-400'}>
                  {analysis.indicators.macd.value > 0 ? '金叉' : '死叉'}
                </span>
              </div>
            )}
            {analysis.indicators.ma20 && (
              <div className="flex justify-between">
                <span className="text-gray-400">MA20</span>
                <span className="text-white">${analysis.indicators.ma20.toFixed(2)}</span>
              </div>
            )}
            {analysis.indicators.ma50 && (
              <div className="flex justify-between">
                <span className="text-gray-400">MA50</span>
                <span className="text-white">${analysis.indicators.ma50.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>

        {/* 分析理由 */}
        <div className="bg-purple-900/30 border border-purple-700 rounded-lg p-3">
          <div className="text-xs text-purple-300 font-medium mb-1">🤖 分析理由</div>
          <div className="text-xs text-purple-200">{analysis.reason}</div>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm"
          >
            取消
          </button>
          <button
            onClick={handleExecute}
            disabled={isExecuting}
            className={`flex-1 py-2 text-white rounded-lg text-sm disabled:opacity-50 ${
              isBuy 
                ? 'bg-green-600 hover:bg-green-700' 
                : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {isExecuting ? (
              <span className="flex items-center justify-center gap-2">
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                执行中...
              </span>
            ) : (
              `确认${isBuy ? '买入' : '卖出'}`
            )}
          </button>
        </div>
      </div>
    );
  }

  return null;
}
