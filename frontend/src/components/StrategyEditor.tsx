/**
 * Strategy Editor - Visual strategy configuration
 * 
 * Requirements: 13.2
 */

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { tradingBotApi } from '../services/tradingBotApi';
import type {
  Strategy,
  StrategyConfig,
  IndicatorConfig,
  RiskConfig,
} from '../services/tradingBotApi';

interface StrategyEditorProps {
  strategy?: Strategy | null;
  initialConfig?: StrategyConfig;
  initialName?: string;
  onSave?: (strategy: Strategy) => void;
  onCancel?: () => void;
}

const TIMEFRAMES = [
  { value: '1m', label: '1分钟' },
  { value: '5m', label: '5分钟' },
  { value: '15m', label: '15分钟' },
  { value: '1h', label: '1小时' },
  { value: '4h', label: '4小时' },
  { value: '1d', label: '1天' },
];

const INDICATOR_TYPES = [
  { value: 'MA', label: '移动平均线 (MA)', params: ['period'] },
  { value: 'EMA', label: '指数移动平均 (EMA)', params: ['period'] },
  { value: 'RSI', label: '相对强弱指数 (RSI)', params: ['period'] },
  { value: 'MACD', label: 'MACD', params: ['fastPeriod', 'slowPeriod', 'signalPeriod'] },
  { value: 'BOLL', label: '布林带 (BOLL)', params: ['period', 'stdDev'] },
  { value: 'ATR', label: '平均真实波幅 (ATR)', params: ['period'] },
  { value: 'OBV', label: '能量潮 (OBV)', params: [] },
];

// 从DSL表达式中提取指标名称
const extractIndicatorsFromDSL = (expression: string): string[] => {
  const matches = expression.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
  const keywords = ['AND', 'OR', 'NOT', 'cross_up', 'cross_down', 'highest', 'lowest', 'pct_change'];
  const builtinVars = ['open', 'high', 'low', 'close', 'volume'];
  return matches.filter(m => !keywords.includes(m) && !builtinVars.includes(m));
};

// 自动添加缺失的指标
const autoAddMissingIndicators = (config: StrategyConfig): StrategyConfig => {
  const definedIndicators = new Set(Object.keys(config.indicators));
  const referencedIndicators = new Set<string>();
  
  // 从入场条件提取
  extractIndicatorsFromDSL(config.entry.when).forEach(ind => referencedIndicators.add(ind));
  
  // 从出场条件提取
  config.exit.forEach(exit => {
    extractIndicatorsFromDSL(exit.when).forEach(ind => referencedIndicators.add(ind));
  });
  
  // 添加缺失的指标
  const newIndicators = { ...config.indicators };
  referencedIndicators.forEach(indName => {
    if (!definedIndicators.has(indName)) {
      // 根据名称推断指标类型和参数
      const upperName = indName.toUpperCase();
      if (upperName === 'RSI' || upperName.startsWith('RSI')) {
        newIndicators[indName] = { type: 'RSI', period: 14 };
      } else if (upperName.startsWith('MA') || upperName.startsWith('SMA')) {
        const period = parseInt(indName.replace(/\D/g, '')) || 20;
        newIndicators[indName] = { type: 'MA', period };
      } else if (upperName.startsWith('EMA')) {
        const period = parseInt(indName.replace(/\D/g, '')) || 20;
        newIndicators[indName] = { type: 'EMA', period };
      } else if (upperName === 'MACD' || upperName.startsWith('MACD')) {
        newIndicators[indName] = { type: 'MACD', fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 };
      } else if (upperName.startsWith('BOLL')) {
        newIndicators[indName] = { type: 'BOLL', period: 20, stdDev: 2 };
      } else if (upperName.startsWith('ATR')) {
        newIndicators[indName] = { type: 'ATR', period: 14 };
      } else if (upperName === 'OBV') {
        newIndicators[indName] = { type: 'OBV' };
      } else {
        // 默认作为MA处理
        const period = parseInt(indName.replace(/\D/g, '')) || 20;
        newIndicators[indName] = { type: 'MA', period };
      }
    }
  });
  
  return { ...config, indicators: newIndicators };
};

const DEFAULT_CONFIG: StrategyConfig = {
  symbol: 'WETH/USDC',
  timeframe: '1h',
  indicators: {},
  entry: {
    when: '',
    action: { side: 'BUY', orderType: 'MARKET', size: { mode: 'PCT_BALANCE', value: 10 } },
  },
  exit: [
    {
      when: '',
      action: { side: 'SELL', orderType: 'MARKET', size: { mode: 'ALL_POSITION' } },
    },
  ],
  risk: {
    maxPositionPct: 30,
    maxSingleTradePct: 10,
    stopLossPct: 5,
    takeProfitPct: 10,
    dailyLossLimitPct: 5,
    cooldownMinutes: 30,
  },
};

export function StrategyEditor({ strategy, initialConfig, initialName, onSave, onCancel }: StrategyEditorProps) {
  const { address } = useAccount();
  const [name, setName] = useState(strategy?.name || initialName || '');
  const [config, setConfig] = useState<StrategyConfig>(strategy?.config || initialConfig || DEFAULT_CONFIG);
  const [activeTab, setActiveTab] = useState<'basic' | 'indicators' | 'conditions' | 'risk'>('basic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (address) {
      tradingBotApi.setUserId(address);
    }
  }, [address]);

  // Update config when initialConfig changes (from AI assistant)
  useEffect(() => {
    if (initialConfig) {
      setConfig(initialConfig);
    }
  }, [initialConfig]);

  useEffect(() => {
    if (initialName) {
      setName(initialName);
    }
  }, [initialName]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('请输入策略名称');
      return;
    }
    if (!config.entry.when.trim()) {
      setError('请设置入场条件');
      return;
    }
    
    // 检查出场条件
    const hasValidExit = config.exit.some(e => e.when.trim());
    if (!hasValidExit) {
      setError('请设置至少一个出场条件');
      return;
    }

    // 过滤掉空的出场条件
    const validExits = config.exit.filter(e => e.when.trim());
    
    // 自动检测并添加缺失的指标
    const configWithIndicators = autoAddMissingIndicators({ ...config, exit: validExits });

    try {
      setSaving(true);
      setError(null);

      let savedStrategy: Strategy;
      if (strategy?.id) {
        savedStrategy = await tradingBotApi.updateStrategy(strategy.id, { name, config: configWithIndicators });
      } else {
        savedStrategy = await tradingBotApi.createStrategy({ name, config: configWithIndicators });
      }
      onSave?.(savedStrategy);
    } catch (err) {
      // 解析更详细的错误信息
      const errorMessage = (err as Error).message;
      if (errorMessage.includes('validation failed')) {
        setError('策略配置验证失败。请检查：1) 指标是否已在"指标配置"中定义 2) DSL表达式语法是否正确');
      } else {
        setError(errorMessage);
      }
    } finally {
      setSaving(false);
    }
  };

  const addIndicator = () => {
    const id = `ind_${Date.now()}`;
    setConfig({
      ...config,
      indicators: {
        ...config.indicators,
        [id]: { type: 'MA', period: 20 },
      },
    });
  };

  const updateIndicator = (id: string, updates: Partial<IndicatorConfig>) => {
    setConfig({
      ...config,
      indicators: {
        ...config.indicators,
        [id]: { ...config.indicators[id], ...updates },
      },
    });
  };

  const removeIndicator = (id: string) => {
    const { [id]: _, ...rest } = config.indicators;
    setConfig({ ...config, indicators: rest });
  };

  const updateRisk = (updates: Partial<RiskConfig>) => {
    setConfig({ ...config, risk: { ...config.risk, ...updates } });
  };

  return (
    <div className="bg-gray-900 rounded-lg">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-base font-bold text-white">
          {strategy?.id ? '编辑策略' : '新建策略'}
        </h2>
        <button onClick={onCancel} className="text-gray-400 hover:text-white text-lg">
          ✕
        </button>
      </div>

      {error && (
        <div className="mb-3 p-2 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-xs">
          {error}
        </div>
      )}

      {/* Strategy Name */}
      <div className="mb-3">
        <label className="block text-gray-400 text-xs mb-1">策略名称</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="输入策略名称"
          className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Tabs - 使用 grid 布局适应窄面板 */}
      <div className="grid grid-cols-4 gap-1 mb-3 border-b border-gray-700 pb-2">
        {(['basic', 'indicators', 'conditions', 'risk'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-1 py-1.5 rounded-t text-xs text-center whitespace-nowrap ${
              activeTab === tab
                ? 'bg-gray-800 text-white border-b-2 border-blue-500'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            {tab === 'basic' ? '基础' : tab === 'indicators' ? '指标' : tab === 'conditions' ? '条件' : '风控'}
          </button>
        ))}
      </div>

      {/* Basic Settings */}
      {activeTab === 'basic' && (
        <div className="space-y-3">
          <div>
            <label className="block text-gray-400 text-xs mb-1">交易对</label>
            <input
              type="text"
              value={config.symbol}
              onChange={e => setConfig({ ...config, symbol: e.target.value })}
              placeholder="例如: WETH/USDC"
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-gray-400 text-xs mb-1">K线周期</label>
            <select
              value={config.timeframe}
              onChange={e => setConfig({ ...config, timeframe: e.target.value as any })}
              className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
            >
              {TIMEFRAMES.map(tf => (
                <option key={tf.value} value={tf.value}>{tf.label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Indicators */}
      {activeTab === 'indicators' && (
        <div className="space-y-3">
          {Object.entries(config.indicators).map(([id, ind]) => (
            <div key={id} className="bg-gray-800 rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-400 text-xs mb-1">名称</label>
                    <input
                      type="text"
                      value={id}
                      disabled
                      className="w-full bg-gray-700 text-gray-400 rounded px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 text-xs mb-1">类型</label>
                    <select
                      value={ind.type}
                      onChange={e => updateIndicator(id, { type: e.target.value as any })}
                      className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                    >
                      {INDICATOR_TYPES.map(t => (
                        <option key={t.value} value={t.value}>{t.value}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  onClick={() => removeIndicator(id)}
                  className="ml-2 text-red-400 hover:text-red-300 text-sm"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ind.type !== 'OBV' && (
                  <div>
                    <label className="block text-gray-400 text-xs mb-1">周期</label>
                    <input
                      type="number"
                      value={ind.period || 20}
                      onChange={e => updateIndicator(id, { period: parseInt(e.target.value) })}
                      className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                    />
                  </div>
                )}
                {ind.type === 'MACD' && (
                  <>
                    <div>
                      <label className="block text-gray-400 text-xs mb-1">快线</label>
                      <input
                        type="number"
                        value={ind.fastPeriod || 12}
                        onChange={e => updateIndicator(id, { fastPeriod: parseInt(e.target.value) })}
                        className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-400 text-xs mb-1">慢线</label>
                      <input
                        type="number"
                        value={ind.slowPeriod || 26}
                        onChange={e => updateIndicator(id, { slowPeriod: parseInt(e.target.value) })}
                        className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                      />
                    </div>
                  </>
                )}
                {ind.type === 'BOLL' && (
                  <div>
                    <label className="block text-gray-400 text-xs mb-1">标准差</label>
                    <input
                      type="number"
                      step="0.1"
                      value={ind.stdDev || 2}
                      onChange={e => updateIndicator(id, { stdDev: parseFloat(e.target.value) })}
                      className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
          <button
            onClick={addIndicator}
            className="w-full py-2 border-2 border-dashed border-gray-700 rounded-lg text-gray-400 hover:border-gray-600 hover:text-gray-300 text-sm"
          >
            + 添加指标
          </button>
        </div>
      )}

      {/* Conditions */}
      {activeTab === 'conditions' && (
        <div className="space-y-3">
          <div className="bg-gray-800 rounded-lg p-3">
            <h3 className="text-white font-medium text-sm mb-2">入场条件</h3>
            <div className="space-y-2">
              <div>
                <label className="block text-gray-400 text-xs mb-1">条件表达式 (DSL)</label>
                <textarea
                  value={config.entry.when}
                  onChange={e => setConfig({
                    ...config,
                    entry: { ...config.entry, when: e.target.value },
                  })}
                  placeholder="例如: RSI < 30 AND close > MA20"
                  className="w-full bg-gray-700 text-white rounded px-2 py-1.5 text-xs h-16"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-gray-400 text-xs mb-1">方向</label>
                  <select
                    value={config.entry.action.side}
                    onChange={e => setConfig({
                      ...config,
                      entry: {
                        ...config.entry,
                        action: { ...config.entry.action, side: e.target.value as any },
                      },
                    })}
                    className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                  >
                    <option value="BUY">买入</option>
                    <option value="SELL">卖出</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 text-xs mb-1">模式</label>
                  <select
                    value={config.entry.action.size.mode}
                    onChange={e => setConfig({
                      ...config,
                      entry: {
                        ...config.entry,
                        action: {
                          ...config.entry.action,
                          size: { ...config.entry.action.size, mode: e.target.value as any },
                        },
                      },
                    })}
                    className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                  >
                    <option value="PCT_BALANCE">百分比</option>
                    <option value="FIXED_AMOUNT">固定</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 text-xs mb-1">数值</label>
                  <input
                    type="number"
                    value={config.entry.action.size.value || 10}
                    onChange={e => setConfig({
                      ...config,
                      entry: {
                        ...config.entry,
                        action: {
                          ...config.entry.action,
                          size: { ...config.entry.action.size, value: parseFloat(e.target.value) },
                        },
                      },
                    })}
                    className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-3">
            <h3 className="text-white font-medium text-sm mb-2">出场条件</h3>
            {config.exit.map((exit, idx) => (
              <div key={idx} className="mb-2">
                <label className="block text-gray-400 text-xs mb-1">条件表达式</label>
                <textarea
                  value={exit.when}
                  onChange={e => {
                    const newExit = [...config.exit];
                    newExit[idx] = { ...exit, when: e.target.value };
                    setConfig({ ...config, exit: newExit });
                  }}
                  placeholder="例如: RSI > 70 OR close < MA20"
                  className="w-full bg-gray-700 text-white rounded px-2 py-1.5 text-xs h-16"
                />
              </div>
            ))}
          </div>

          <div className="bg-blue-900/30 border border-blue-700 rounded-lg p-2">
            <h4 className="text-blue-300 font-medium text-xs mb-1">DSL 语法</h4>
            <ul className="text-blue-200 text-xs space-y-0.5">
              <li>• 比较: &gt;, &lt;, ==, !=</li>
              <li>• 逻辑: AND, OR, NOT</li>
              <li>• 函数: cross_up(a, b), cross_down(a, b)</li>
              <li>• 变量: open, high, low, close, volume</li>
            </ul>
          </div>
        </div>
      )}

      {/* Risk Settings */}
      {activeTab === 'risk' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-400 text-xs mb-1">最大持仓 (%)</label>
              <input
                type="number"
                value={config.risk.maxPositionPct || 30}
                onChange={e => updateRisk({ maxPositionPct: parseFloat(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-xs mb-1">单笔最大 (%)</label>
              <input
                type="number"
                value={config.risk.maxSingleTradePct || 10}
                onChange={e => updateRisk({ maxSingleTradePct: parseFloat(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-xs mb-1">止损 (%)</label>
              <input
                type="number"
                value={config.risk.stopLossPct || 5}
                onChange={e => updateRisk({ stopLossPct: parseFloat(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-xs mb-1">止盈 (%)</label>
              <input
                type="number"
                value={config.risk.takeProfitPct || 10}
                onChange={e => updateRisk({ takeProfitPct: parseFloat(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-xs mb-1">日亏损限制 (%)</label>
              <input
                type="number"
                value={config.risk.dailyLossLimitPct || 5}
                onChange={e => updateRisk({ dailyLossLimitPct: parseFloat(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-gray-400 text-xs mb-1">冷却时间 (分)</label>
              <input
                type="number"
                value={config.risk.cooldownMinutes || 30}
                onChange={e => updateRisk({ cooldownMinutes: parseInt(e.target.value) })}
                className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-gray-700">
        <button
          onClick={onCancel}
          className="px-3 py-1.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm"
        >
          取消
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm"
        >
          {saving ? '保存中...' : '保存'}
        </button>
      </div>
    </div>
  );
}
