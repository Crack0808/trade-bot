/**
 * Trading Bot API Service
 * 
 * Client for interacting with the trading bot backend
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api/trading-bot';

// Strategy Types
export interface StrategyConfig {
  symbol: string;
  timeframe: '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
  indicators: Record<string, IndicatorConfig>;
  entry: {
    when: string;
    action: TradeAction;
  };
  exit: Array<{
    when: string;
    action: TradeAction;
  }>;
  risk: RiskConfig;
}

export interface IndicatorConfig {
  type: 'MA' | 'EMA' | 'RSI' | 'MACD' | 'BOLL' | 'ATR' | 'VOLUME_MA' | 'OBV';
  period?: number;
  source?: 'open' | 'high' | 'low' | 'close' | 'volume';
  fastPeriod?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  stdDev?: number;
}

export interface TradeAction {
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  size: {
    mode: 'PCT_BALANCE' | 'FIXED_AMOUNT' | 'ALL_POSITION';
    value?: number;
  };
}

export interface RiskConfig {
  maxPositionPct?: number;
  maxSingleTradePct?: number;
  stopLossPct?: number;
  takeProfitPct?: number;
  dailyLossLimitPct?: number;
  cooldownMinutes?: number;
}

export interface Strategy {
  id: string;
  userId: string;
  name: string;
  type: 'rule' | 'grid' | 'dca';
  status: 'draft' | 'backtest' | 'paper' | 'live' | 'paused' | 'stopped';
  config: StrategyConfig;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface StrategyRun {
  id: string;
  strategyId: string;
  mode: 'paper' | 'live';
  status: 'running' | 'paused' | 'stopped';
  startedAt: string;
  stoppedAt?: string;
}

// Backtest Types
export interface BacktestParams {
  startTime: number;
  endTime: number;
  initialBalance?: number;
  feeRate?: number;
  slippage?: number;
}

export interface BacktestResult {
  taskId: string;
  status: 'completed' | 'failed';
  summary?: BacktestSummary;
  equityCurve: Array<{ timestamp: number; equity: number; drawdownPct: number }>;
  trades: TradeRecord[];
  monthlyReturns: Array<{ year: number; month: number; returnPct: number }>;
  error?: string;
}

export interface BacktestSummary {
  totalReturn: number;
  totalReturnPct: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  winRate: number;
  profitFactor: number;
  tradeCount: number;
  sharpeRatio: number;
}

export interface TradeRecord {
  id: string;
  entryTime: number;
  exitTime: number;
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  size: number;
  pnl: number;
  pnlPct: number;
  entryReason: string;
  exitReason: string;
}

// Order Types
export interface Order {
  id: string;
  clientOrderId: string;
  tokenIn: string;
  tokenOut: string;
  chainId: number;
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  amountIn: string;
  minAmountOut: string;
  status: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FILLED' | 'FAILED' | 'CANCELLED';
  txHash?: string;
  amountOut?: string;
  createdAt: string;
}

export interface QuickOrderPreset {
  id: string;
  name: string;
  tokenIn: string;
  tokenOut: string;
  chainId: number;
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  amountType: 'percent' | 'fixed';
  amountValue: number;
  stopLossPct?: number;
  takeProfitPct?: number;
  maxSlippagePct?: number;
}

class TradingBotApi {
  private userId: string = '';

  setUserId(userId: string) {
    this.userId = userId;
  }

  private async fetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': this.userId,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Request failed' }));
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  }

  // Strategy APIs
  async getStrategies(params?: { status?: string; type?: string }): Promise<Strategy[]> {
    const query = new URLSearchParams(params as Record<string, string>).toString();
    return this.fetch<Strategy[]>(`/strategies${query ? `?${query}` : ''}`);
  }

  async getStrategy(id: string): Promise<Strategy> {
    return this.fetch<Strategy>(`/strategies/${id}`);
  }

  async createStrategy(data: { name: string; type?: string; config: StrategyConfig }): Promise<Strategy> {
    return this.fetch<Strategy>('/strategies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateStrategy(id: string, data: { name?: string; config?: StrategyConfig }): Promise<Strategy> {
    return this.fetch<Strategy>(`/strategies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteStrategy(id: string): Promise<void> {
    await this.fetch(`/strategies/${id}`, { method: 'DELETE' });
  }

  async runBacktest(id: string, params: BacktestParams): Promise<BacktestResult> {
    return this.fetch<BacktestResult>(`/strategies/${id}/backtest`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async startPaperTrading(id: string, initialBalance?: number): Promise<{ strategy: Strategy; run: StrategyRun }> {
    return this.fetch(`/strategies/${id}/paper/start`, {
      method: 'POST',
      body: JSON.stringify({ initialBalance }),
    });
  }

  async startLiveTrading(id: string): Promise<{ strategy: Strategy; run: StrategyRun }> {
    return this.fetch(`/strategies/${id}/live/start`, {
      method: 'POST',
    });
  }

  async stopStrategyRun(runId: string): Promise<{ strategy: Strategy; run: StrategyRun }> {
    return this.fetch(`/strategy-runs/${runId}/stop`, {
      method: 'POST',
    });
  }

  async getStrategyRuns(params?: { strategyId?: string; mode?: string; status?: string }): Promise<StrategyRun[]> {
    const query = new URLSearchParams(params as Record<string, string>).toString();
    return this.fetch<StrategyRun[]>(`/strategies/runs${query ? `?${query}` : ''}`);
  }

  // Market APIs
  async getPrice(tokenIn: string, tokenOut: string, chainId: number = 1): Promise<{
    price: string;
    decimals: number;
    timestamp: number;
  }> {
    return this.fetch(`/market/price?tokenIn=${tokenIn}&tokenOut=${tokenOut}&chainId=${chainId}`);
  }

  async getKlines(params: {
    tokenIn: string;
    tokenOut: string;
    chainId?: number;
    timeframe?: string;
    limit?: number;
  }): Promise<{ klines: Array<{ timestamp: number; open: number; high: number; low: number; close: number; volume: number }> }> {
    const query = new URLSearchParams({
      tokenIn: params.tokenIn,
      tokenOut: params.tokenOut,
      chainId: String(params.chainId || 1),
      timeframe: params.timeframe || '1h',
      limit: String(params.limit || 100),
    }).toString();
    return this.fetch(`/market/klines?${query}`);
  }

  // Order APIs
  async getOrders(params?: { status?: string; limit?: number }): Promise<{ orders: Order[]; total: number }> {
    const query = new URLSearchParams(params as Record<string, string>).toString();
    return this.fetch(`/orders${query ? `?${query}` : ''}`);
  }

  async submitOrder(data: {
    tokenIn: string;
    tokenOut: string;
    chainId: number;
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'LIMIT';
    amountIn: string;
    minAmountOut?: string;
    stopLossPct?: number;
    takeProfitPct?: number;
    maxSlippagePct?: number;
  }): Promise<Order> {
    return this.fetch<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async submitQuickOrder(data: {
    tokenIn: string;
    tokenOut: string;
    chainId: number;
    side: 'BUY' | 'SELL';
    amountType: 'percent' | 'fixed';
    amountValue: number;
    stopLossPct?: number;
    takeProfitPct?: number;
    maxSlippagePct?: number;
  }): Promise<Order> {
    return this.fetch<Order>('/orders/quick', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async cancelOrder(id: string): Promise<Order> {
    return this.fetch<Order>(`/orders/${id}/cancel`, { method: 'POST' });
  }

  // Quick Presets
  async getQuickPresets(): Promise<QuickOrderPreset[]> {
    return this.fetch<QuickOrderPreset[]>('/orders/quick-presets');
  }

  async createQuickPreset(data: Omit<QuickOrderPreset, 'id'>): Promise<QuickOrderPreset> {
    return this.fetch<QuickOrderPreset>('/orders/quick-presets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteQuickPreset(id: string): Promise<void> {
    await this.fetch(`/orders/quick-presets/${id}`, { method: 'DELETE' });
  }

  // AI Strategy Assistant APIs
  async generateStrategy(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    return this.fetch<AIGenerateResponse>('/ai/strategy/generate', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async validateStrategy(config: StrategyConfig): Promise<AIValidateResponse> {
    return this.fetch<AIValidateResponse>('/ai/strategy/validate', {
      method: 'POST',
      body: JSON.stringify({ config }),
    });
  }

  async getStrategyTemplates(): Promise<{ templates: StrategyTemplate[] }> {
    return this.fetch<{ templates: StrategyTemplate[] }>('/ai/templates');
  }

  async getTemplateConfig(type: string, symbol?: string): Promise<{ config: StrategyConfig }> {
    const query = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return this.fetch<{ config: StrategyConfig }>(`/ai/templates/${type}${query}`);
  }

  async explainStrategy(config: StrategyConfig): Promise<{ explanation: StrategyExplanation; riskAssessment: AIValidateResponse['riskAssessment'] }> {
    return this.fetch<{ explanation: StrategyExplanation; riskAssessment: AIValidateResponse['riskAssessment'] }>('/ai/explain', {
      method: 'POST',
      body: JSON.stringify({ config }),
    });
  }
}

export const tradingBotApi = new TradingBotApi();

// AI Strategy Assistant Types
export interface AIGenerateRequest {
  prompt: string;
  symbol?: string;
  riskTolerance?: 'conservative' | 'moderate' | 'aggressive';
  preferredTimeframe?: '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
}

export interface AIGenerateResponse {
  success: boolean;
  config?: StrategyConfig;
  explanation: StrategyExplanation;
  riskWarnings: string[];
  parameterSuggestions: ParameterSuggestion[];
  validationResult?: {
    valid: boolean;
    errors: Array<{ path: string; message: string; suggestion?: string }>;
    warnings: Array<{ path: string; message: string }>;
  };
  correctionSuggestions?: string[];
}

export interface StrategyExplanation {
  summary: string;
  entryLogic: string;
  exitLogic: string;
  indicators: Array<{
    name: string;
    type: string;
    purpose: string;
    parameters: string;
  }>;
  riskManagement: string;
}

export interface ParameterSuggestion {
  parameter: string;
  currentValue: unknown;
  suggestedValue: unknown;
  reason: string;
}

export interface AIValidateResponse {
  valid: boolean;
  errors: string[];
  suggestions: string[];
  riskAssessment: {
    level: 'low' | 'medium' | 'high' | 'very_high';
    factors: string[];
    recommendations: string[];
  };
}

export interface StrategyTemplate {
  name: string;
  description: string;
  type: string;
}
