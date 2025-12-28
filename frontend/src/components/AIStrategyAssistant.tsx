/**
 * AI Strategy Assistant Component
 * 
 * Allows users to generate trading strategies from natural language descriptions
 * Provides risk explanations and parameter recommendations
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4, 12.5
 */

import { useState } from 'react';
import {
  tradingBotApi,
  type AIGenerateResponse,
  type StrategyConfig,
  type StrategyTemplate,
} from '../services/tradingBotApi';

interface AIStrategyAssistantProps {
  onStrategyGenerated: (config: StrategyConfig, name: string) => void;
  onCancel: () => void;
}

type RiskTolerance = 'conservative' | 'moderate' | 'aggressive';
type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export function AIStrategyAssistant({ onStrategyGenerated, onCancel }: AIStrategyAssistantProps) {
  const [prompt, setPrompt] = useState('');
  const [symbol, setSymbol] = useState('WETH/USDC');
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>('moderate');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIGenerateResponse | null>(null);
  const [templates, setTemplates] = useState<StrategyTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [strategyName, setStrategyName] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Load templates on first show
  const loadTemplates = async () => {
    if (templates.length === 0) {
      try {
        const { templates: loadedTemplates } = await tradingBotApi.getStrategyTemplates();
        setTemplates(loadedTemplates);
      } catch (err) {
        console.error('Failed to load templates:', err);
      }
    }
    setShowTemplates(!showTemplates);
  };

  // Generate strategy from prompt
  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('请输入策略描述');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await tradingBotApi.generateStrategy({
        prompt,
        symbol,
        riskTolerance,
        preferredTimeframe: timeframe,
      });
      setResult(response);
      
      // Generate default name from prompt
      if (!strategyName) {
        const defaultName = prompt.slice(0, 30) + (prompt.length > 30 ? '...' : '');
        setStrategyName(defaultName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // Load template
  const handleLoadTemplate = async (type: string) => {
    setLoading(true);
    setError(null);

    try {
      const { config } = await tradingBotApi.getTemplateConfig(type, symbol);
      // Validate and show result
      const validation = await tradingBotApi.validateStrategy(config);
      
      setResult({
        success: validation.valid,
        config,
        explanation: {
          summary: templates.find(t => t.type === type)?.description || '',
          entryLogic: config.entry.when,
          exitLogic: config.exit.map(e => e.when).join('; '),
          indicators: Object.entries(config.indicators).map(([name, ind]) => ({
            name,
            type: ind.type,
            purpose: '',
            parameters: `周期: ${ind.period || 'N/A'}`,
          })),
          riskManagement: '',
        },
        riskWarnings: ['⚠️ 建议先使用回测验证策略'],
        parameterSuggestions: [],
      });
      
      setStrategyName(templates.find(t => t.type === type)?.name || type);
      setShowTemplates(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载模板失败');
    } finally {
      setLoading(false);
    }
  };

  // Use generated strategy
  const handleUseStrategy = () => {
    if (result?.config && strategyName) {
      onStrategyGenerated(result.config, strategyName);
    }
  };

  return (
    <div className="bg-gray-900 rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-white">🤖 AI 策略助手</h2>
        <button
          onClick={onCancel}
          className="text-gray-400 hover:text-white"
        >
          ✕
        </button>
      </div>

      {/* Input Section */}
      <div className="space-y-4 mb-6">
        <div>
          <label className="block text-sm text-gray-400 mb-2">
            描述你想要的策略（支持中英文）
          </label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：当快速均线上穿慢速均线且RSI低于70时买入，当RSI超过75或均线死叉时卖出，止损2%，止盈5%"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none"
            rows={4}
            disabled={loading}
          />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">交易对</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">风险偏好</label>
            <select
              value={riskTolerance}
              onChange={(e) => setRiskTolerance(e.target.value as RiskTolerance)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              disabled={loading}
            >
              <option value="conservative">保守</option>
              <option value="moderate">适中</option>
              <option value="aggressive">激进</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">时间周期</label>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as Timeframe)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              disabled={loading}
            >
              <option value="1m">1分钟</option>
              <option value="5m">5分钟</option>
              <option value="15m">15分钟</option>
              <option value="1h">1小时</option>
              <option value="4h">4小时</option>
              <option value="1d">日线</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={loadTemplates}
              className="w-full bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
              disabled={loading}
            >
              {showTemplates ? '隐藏模板' : '使用模板'}
            </button>
          </div>
        </div>

        {/* Templates */}
        {showTemplates && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {templates.map((template) => (
              <button
                key={template.type}
                onClick={() => handleLoadTemplate(template.type)}
                className="bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg p-3 text-left transition-colors"
                disabled={loading}
              >
                <div className="text-white font-medium text-sm">{template.name}</div>
                <div className="text-gray-400 text-xs mt-1">{template.description}</div>
              </button>
            ))}
          </div>
        )}

        <button
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-medium py-3 rounded-lg transition-colors"
        >
          {loading ? '生成中...' : '✨ 生成策略'}
        </button>

        {error && (
          <div className="bg-red-900/50 border border-red-700 rounded-lg p-3 text-red-300 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Result Section */}
      {result && (
        <div className="space-y-4 border-t border-gray-700 pt-6">
          {/* Success/Failure Status */}
          <div className={`flex items-center gap-2 ${result.success ? 'text-green-400' : 'text-yellow-400'}`}>
            <span className="text-xl">{result.success ? '✅' : '⚠️'}</span>
            <span className="font-medium">
              {result.success ? '策略生成成功' : '策略需要调整'}
            </span>
          </div>

          {/* Explanation */}
          <div className="bg-gray-800 rounded-lg p-4">
            <h3 className="text-white font-medium mb-3">📖 策略说明</h3>
            <div className="space-y-2 text-sm">
              <p className="text-gray-300">{result.explanation.summary}</p>
              <div className="text-gray-400">
                <span className="text-green-400">入场: </span>
                {result.explanation.entryLogic}
              </div>
              <div className="text-gray-400">
                <span className="text-red-400">出场: </span>
                {result.explanation.exitLogic}
              </div>
              {result.explanation.riskManagement && (
                <div className="text-gray-400">
                  <span className="text-yellow-400">风控: </span>
                  {result.explanation.riskManagement}
                </div>
              )}
            </div>
          </div>

          {/* Indicators */}
          {result.explanation.indicators.length > 0 && (
            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-white font-medium mb-3">📊 使用的指标</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {result.explanation.indicators.map((ind, i) => (
                  <div key={i} className="bg-gray-700/50 rounded px-3 py-2">
                    <div className="text-white text-sm font-medium">{ind.name} ({ind.type})</div>
                    <div className="text-gray-400 text-xs">{ind.parameters}</div>
                    {ind.purpose && <div className="text-gray-500 text-xs mt-1">{ind.purpose}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Risk Warnings */}
          {result.riskWarnings.length > 0 && (
            <div className="bg-yellow-900/30 border border-yellow-700/50 rounded-lg p-4">
              <h3 className="text-yellow-400 font-medium mb-2">⚠️ 风险提示</h3>
              <ul className="space-y-1">
                {result.riskWarnings.map((warning, i) => (
                  <li key={i} className="text-yellow-300/80 text-sm">{warning}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Parameter Suggestions */}
          {result.parameterSuggestions.length > 0 && (
            <div className="bg-blue-900/30 border border-blue-700/50 rounded-lg p-4">
              <h3 className="text-blue-400 font-medium mb-2">💡 优化建议</h3>
              <ul className="space-y-2">
                {result.parameterSuggestions.map((suggestion, i) => (
                  <li key={i} className="text-sm">
                    <span className="text-blue-300">{suggestion.parameter}: </span>
                    <span className="text-gray-400">
                      当前 {String(suggestion.currentValue)} → 建议 {String(suggestion.suggestedValue)}
                    </span>
                    <div className="text-gray-500 text-xs mt-0.5">{suggestion.reason}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Validation Errors */}
          {result.validationResult && !result.validationResult.valid && (
            <div className="bg-red-900/30 border border-red-700/50 rounded-lg p-4">
              <h3 className="text-red-400 font-medium mb-2">❌ 验证错误</h3>
              <ul className="space-y-1">
                {result.validationResult.errors.map((err, i) => (
                  <li key={i} className="text-red-300/80 text-sm">
                    {err.path}: {err.message}
                    {err.suggestion && (
                      <span className="text-gray-400 ml-2">({err.suggestion})</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Correction Suggestions */}
          {result.correctionSuggestions && result.correctionSuggestions.length > 0 && (
            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-white font-medium mb-2">🔧 修正建议</h3>
              <ul className="space-y-1">
                {result.correctionSuggestions.map((suggestion, i) => (
                  <li key={i} className="text-gray-300 text-sm">{suggestion}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Use Strategy */}
          {result.success && result.config && (
            <div className="flex items-center gap-4 pt-4 border-t border-gray-700">
              <input
                type="text"
                value={strategyName}
                onChange={(e) => setStrategyName(e.target.value)}
                placeholder="策略名称"
                className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={handleUseStrategy}
                disabled={!strategyName.trim()}
                className="bg-green-600 hover:bg-green-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-medium px-6 py-2 rounded-lg transition-colors"
              >
                使用此策略
              </button>
            </div>
          )}
        </div>
      )}

      {/* Disclaimer */}
      <div className="mt-6 pt-4 border-t border-gray-700">
        <p className="text-gray-500 text-xs text-center">
          AI 生成的策略仅供参考，不构成投资建议。请务必先进行回测和模拟盘验证。
          <br />
          量化交易存在风险，历史表现不代表未来收益。
        </p>
      </div>
    </div>
  );
}
