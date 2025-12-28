/**
 * Quick Order Panel - One-click trading interface
 * 
 * Requirements: 10.1-10.4
 */

import { useState, useEffect } from 'react';
import { useAccount, useChainId } from 'wagmi';
import { tradingBotApi } from '../services/tradingBotApi';
import type { QuickOrderPreset, Order } from '../services/tradingBotApi';
import { COMMON_TOKENS } from '../config/tradingBotContract';

interface QuickOrderPanelProps {
  onOrderSubmitted?: (order: Order) => void;
}

export function QuickOrderPanel({ onOrderSubmitted }: QuickOrderPanelProps) {
  const { address } = useAccount();
  const chainId = useChainId();
  const [presets, setPresets] = useState<QuickOrderPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showPresetForm, setShowPresetForm] = useState(false);

  // Order form state
  const [tokenIn, setTokenIn] = useState('');
  const [tokenOut, setTokenOut] = useState('');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [amountType, setAmountType] = useState<'percent' | 'fixed'>('percent');
  const [amountValue, setAmountValue] = useState(10);
  const [stopLossPct, setStopLossPct] = useState<number | undefined>();
  const [takeProfitPct, setTakeProfitPct] = useState<number | undefined>();
  const [maxSlippagePct, setMaxSlippagePct] = useState(1);

  // Preset form state
  const [presetName, setPresetName] = useState('');

  const tokens = COMMON_TOKENS[chainId] || [];

  useEffect(() => {
    if (address) {
      tradingBotApi.setUserId(address);
      loadPresets();
    }
  }, [address]);

  useEffect(() => {
    // Set default tokens
    if (tokens.length >= 2) {
      setTokenIn(tokens[0].address);
      setTokenOut(tokens[1].address);
    }
  }, [tokens]);

  const loadPresets = async () => {
    try {
      const data = await tradingBotApi.getQuickPresets();
      setPresets(data);
    } catch (err) {
      console.error('Failed to load presets:', err);
    }
  };

  const submitOrder = async () => {
    if (!tokenIn || !tokenOut) {
      setError('请选择代币');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setSuccess(null);

      const order = await tradingBotApi.submitQuickOrder({
        tokenIn,
        tokenOut,
        chainId,
        side,
        amountType,
        amountValue,
        stopLossPct,
        takeProfitPct,
        maxSlippagePct,
      });

      setSuccess(`订单已提交: ${order.id}`);
      onOrderSubmitted?.(order);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const applyPreset = (preset: QuickOrderPreset) => {
    setTokenIn(preset.tokenIn);
    setTokenOut(preset.tokenOut);
    setSide(preset.side);
    setAmountType(preset.amountType);
    setAmountValue(preset.amountValue);
    setStopLossPct(preset.stopLossPct);
    setTakeProfitPct(preset.takeProfitPct);
    setMaxSlippagePct(preset.maxSlippagePct || 1);
  };

  const savePreset = async () => {
    if (!presetName.trim()) {
      setError('请输入预设名称');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      await tradingBotApi.createQuickPreset({
        name: presetName,
        tokenIn,
        tokenOut,
        chainId,
        side,
        orderType: 'MARKET',
        amountType,
        amountValue,
        stopLossPct,
        takeProfitPct,
        maxSlippagePct,
      });

      setPresetName('');
      setShowPresetForm(false);
      await loadPresets();
      setSuccess('预设已保存');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const deletePreset = async (id: string) => {
    try {
      await tradingBotApi.deleteQuickPreset(id);
      await loadPresets();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const getTokenSymbol = (addr: string) => {
    const token = tokens.find(t => t.address.toLowerCase() === addr.toLowerCase());
    return token?.symbol || addr.slice(0, 8) + '...';
  };

  if (!address) {
    return (
      <div className="bg-gray-900 rounded-xl p-6 text-center">
        <p className="text-gray-400">请先连接钱包</p>
      </div>
    );
  }

  return (
    <div className="bg-gray-900 rounded-xl p-6">
      <h2 className="text-xl font-bold text-white mb-4">快捷下单</h2>

      {error && (
        <div className="mb-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-green-900/50 border border-green-700 rounded-lg text-green-300 text-sm">
          {success}
        </div>
      )}

      {/* Presets */}
      {presets.length > 0 && (
        <div className="mb-4">
          <p className="text-gray-400 text-sm mb-2">快捷预设</p>
          <div className="flex flex-wrap gap-2">
            {presets.map(preset => (
              <div key={preset.id} className="flex items-center gap-1">
                <button
                  onClick={() => applyPreset(preset)}
                  className="px-3 py-1 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 text-sm"
                >
                  {preset.name}
                </button>
                <button
                  onClick={() => deletePreset(preset.id)}
                  className="text-gray-500 hover:text-red-400 text-xs"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Token Selection */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-gray-400 text-sm mb-1">卖出代币</label>
          <select
            value={tokenIn}
            onChange={e => setTokenIn(e.target.value)}
            className="w-full bg-gray-800 text-white rounded-lg px-4 py-2"
          >
            <option value="">选择代币</option>
            {tokens.map(token => (
              <option key={token.address} value={token.address}>
                {token.symbol}
              </option>
            ))}
            <option value="custom">自定义地址...</option>
          </select>
          {tokenIn === 'custom' && (
            <input
              type="text"
              placeholder="输入代币地址 0x..."
              onChange={e => setTokenIn(e.target.value)}
              className="w-full mt-2 bg-gray-700 text-white rounded-lg px-4 py-2 text-sm"
            />
          )}
        </div>
        <div>
          <label className="block text-gray-400 text-sm mb-1">买入代币</label>
          <select
            value={tokenOut}
            onChange={e => setTokenOut(e.target.value)}
            className="w-full bg-gray-800 text-white rounded-lg px-4 py-2"
          >
            <option value="">选择代币</option>
            {tokens.map(token => (
              <option key={token.address} value={token.address}>
                {token.symbol}
              </option>
            ))}
            <option value="custom">自定义地址...</option>
          </select>
          {tokenOut === 'custom' && (
            <input
              type="text"
              placeholder="输入代币地址 0x..."
              onChange={e => setTokenOut(e.target.value)}
              className="w-full mt-2 bg-gray-700 text-white rounded-lg px-4 py-2 text-sm"
            />
          )}
        </div>
      </div>

      {/* Buy/Sell Toggle */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setSide('BUY')}
          className={`flex-1 py-3 rounded-lg font-medium transition-colors ${
            side === 'BUY'
              ? 'bg-green-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          买入
        </button>
        <button
          onClick={() => setSide('SELL')}
          className={`flex-1 py-3 rounded-lg font-medium transition-colors ${
            side === 'SELL'
              ? 'bg-red-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          卖出
        </button>
      </div>

      {/* Amount */}
      <div className="mb-4">
        <label className="block text-gray-400 text-sm mb-1">数量</label>
        <div className="flex gap-2">
          <select
            value={amountType}
            onChange={e => setAmountType(e.target.value as any)}
            className="bg-gray-800 text-white rounded-lg px-3 py-2"
          >
            <option value="percent">百分比</option>
            <option value="fixed">固定金额</option>
          </select>
          <input
            type="number"
            value={amountValue}
            onChange={e => setAmountValue(parseFloat(e.target.value))}
            className="flex-1 bg-gray-800 text-white rounded-lg px-4 py-2"
          />
          <span className="flex items-center text-gray-400">
            {amountType === 'percent' ? '%' : getTokenSymbol(tokenIn)}
          </span>
        </div>
        {/* Quick amount buttons */}
        {amountType === 'percent' && (
          <div className="flex gap-2 mt-2">
            {[10, 25, 50, 75, 100].map(pct => (
              <button
                key={pct}
                onClick={() => setAmountValue(pct)}
                className={`flex-1 py-1 rounded text-sm ${
                  amountValue === pct
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Risk Controls */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div>
          <label className="block text-gray-400 text-xs mb-1">止损 (%)</label>
          <input
            type="number"
            value={stopLossPct || ''}
            onChange={e => setStopLossPct(e.target.value ? parseFloat(e.target.value) : undefined)}
            placeholder="可选"
            className="w-full bg-gray-800 text-white rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-gray-400 text-xs mb-1">止盈 (%)</label>
          <input
            type="number"
            value={takeProfitPct || ''}
            onChange={e => setTakeProfitPct(e.target.value ? parseFloat(e.target.value) : undefined)}
            placeholder="可选"
            className="w-full bg-gray-800 text-white rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-gray-400 text-xs mb-1">滑点 (%)</label>
          <input
            type="number"
            value={maxSlippagePct}
            onChange={e => setMaxSlippagePct(parseFloat(e.target.value))}
            className="w-full bg-gray-800 text-white rounded px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Submit Button */}
      <button
        onClick={submitOrder}
        disabled={loading || !tokenIn || !tokenOut}
        className={`w-full py-3 rounded-lg font-medium transition-colors disabled:opacity-50 ${
          side === 'BUY'
            ? 'bg-green-600 hover:bg-green-700 text-white'
            : 'bg-red-600 hover:bg-red-700 text-white'
        }`}
      >
        {loading ? '提交中...' : side === 'BUY' ? '确认买入' : '确认卖出'}
      </button>

      {/* Save Preset */}
      <div className="mt-4 pt-4 border-t border-gray-700">
        {showPresetForm ? (
          <div className="flex gap-2">
            <input
              type="text"
              value={presetName}
              onChange={e => setPresetName(e.target.value)}
              placeholder="预设名称"
              className="flex-1 bg-gray-800 text-white rounded px-3 py-2 text-sm"
            />
            <button
              onClick={savePreset}
              disabled={loading}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
            >
              保存
            </button>
            <button
              onClick={() => setShowPresetForm(false)}
              className="px-4 py-2 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 text-sm"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowPresetForm(true)}
            className="w-full py-2 border border-gray-700 text-gray-400 rounded-lg hover:border-gray-600 hover:text-gray-300 text-sm"
          >
            保存为预设
          </button>
        )}
      </div>
    </div>
  );
}
