/**
 * AI Trading Types
 * 
 * 定义 AI 交易面板相关的类型
 */

// AI 智能交易分析结果
export interface SmartTradingAnalysis {
  direction: 'buy' | 'sell';
  positionPercent: number;      // 建议仓位百分比
  entryPriceMin: number;        // 入场价格下限
  entryPriceMax: number;        // 入场价格上限
  stopLossPrice: number;        // 止损价格
  takeProfitPrice: number;      // 止盈价格
  reason: string;               // 分析理由
  confidence: number;           // 置信度 0-100
  indicators: {                 // 使用的指标
    rsi?: number;
    macd?: { value: number; signal: number };
    ma20?: number;
    ma50?: number;
  };
}

// 网格策略配置
export interface GridConfig {
  upperPrice: number;           // 价格上限
  lowerPrice: number;           // 价格下限
  gridCount: number;            // 网格数量
  amountPerGrid: number;        // 每格投入金额
}

// DCA 定投策略配置
export interface DCAConfig {
  amountPerPeriod: number;      // 每期投入金额
  period: 'hourly' | 'daily' | 'weekly';  // 定投周期
  totalLimit: number;           // 总投入上限
}

// 止盈止损策略配置
export interface StopLossConfig {
  takeProfitPrice: number;      // 止盈价格
  stopLossPrice: number;        // 止损价格
  action: 'sell_all' | 'sell_half';  // 触发后操作
}

// 策略类型
export type StrategyType = 'grid' | 'dca' | 'stop-loss';

// 策略参数联合类型
export type StrategyParams = GridConfig | DCAConfig | StopLossConfig;

// 活跃策略
export interface ActiveStrategy {
  id: string;
  type: 'smart' | 'grid' | 'dca' | 'stop-loss';
  symbol: string;
  status: 'running' | 'paused' | 'stopped';
  profit: number;               // 当前盈亏
  profitPercent: number;        // 盈亏百分比
  createdAt: Date;
  stoppedAt?: Date;             // 停止时间
  config: StrategyParams;
  tokenAddress: string;         // 代币地址
  chainId: number;              // 链 ID
}

// 策略历史记录
export interface StrategyHistory {
  id: string;
  type: 'smart' | 'grid' | 'dca' | 'stop-loss';
  symbol: string;
  profit: number;
  profitPercent: number;
  createdAt: Date;
  stoppedAt: Date;
  config: StrategyParams;
  reason: 'manual' | 'completed' | 'stop-loss' | 'take-profit';  // 停止原因
}

// AI 交易面板视图
export type AITradingView = 'main' | 'smart-trading' | 'strategy-config';

// AI 交易面板状态
export interface AITradingPanelState {
  view: AITradingView;
  
  // AI 智能交易状态
  smartTrading: {
    isAnalyzing: boolean;
    analysisResult: SmartTradingAnalysis | null;
    isExecuting: boolean;
    showConfirm: boolean;
  };
  
  // 策略配置状态
  strategyConfig: {
    selectedTemplate: StrategyType | null;
    isAIFilling: boolean;
    aiReason: string | null;
    formData: StrategyParams | null;
  };
  
  // 活跃策略
  activeStrategies: ActiveStrategy[];
}

// AI 填写按钮 Props
export interface AIFillButtonProps {
  strategyType: StrategyType;
  tokenAddress: string;
  chainId: number;
  currentPrice: number;
  onFillComplete: (params: StrategyParams, reason: string) => void;
  disabled?: boolean;
}

// 策略表单通用 Props
export interface StrategyFormProps {
  tokenSymbol: string;
  baseSymbol: string;
  currentPrice: number;
  tokenAddress: string;
  chainId: number;
  onSubmit: (config: StrategyParams) => void;
  onCancel: () => void;
}
