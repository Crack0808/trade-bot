# Design Document: AI 交易面板重新设计

## Overview

重新设计 AI 策略面板，将复杂的策略配置简化为两个主要功能模块：
1. **AI 智能交易** - 一键建仓，AI 分析 K 线走势自动建仓
2. **交易策略** - 预设策略模板（网格、DCA、止盈止损）+ AI 填写功能

## Architecture

### Component Structure

```
AITradingPanel/
├── AITradingPanel.tsx          # 主面板容器
├── SmartTradingModule.tsx      # AI 智能交易模块
├── StrategyTemplates.tsx       # 策略模板选择器
├── GridStrategyForm.tsx        # 网格策略配置表单
├── DCAStrategyForm.tsx         # DCA 定投策略配置表单
├── StopLossStrategyForm.tsx    # 止盈止损策略配置表单
└── AIFillButton.tsx            # AI 填写按钮组件
```

### State Management

```typescript
interface AITradingPanelState {
  // 当前视图
  view: 'main' | 'smart-trading' | 'strategy-config';
  
  // AI 智能交易状态
  smartTrading: {
    isAnalyzing: boolean;
    analysisResult: SmartTradingAnalysis | null;
    isExecuting: boolean;
  };
  
  // 策略配置状态
  strategyConfig: {
    selectedTemplate: 'grid' | 'dca' | 'stop-loss' | null;
    isAIFilling: boolean;
    aiReason: string | null;
    formData: GridConfig | DCAConfig | StopLossConfig | null;
  };
  
  // 活跃策略
  activeStrategies: ActiveStrategy[];
}
```

## Component Designs

### 1. AITradingPanel (主面板)

主面板分为两个主要区域：
- **AI 智能交易卡片** - 显示一键建仓入口
- **交易策略卡片** - 显示策略模板列表

```
┌─────────────────────────────────┐
│  🤖 AI 智能交易                  │
│  ─────────────────────────────  │
│  AI 分析当前 K 线走势，          │
│  自动为您建立最优仓位            │
│                                 │
│  [    一键智能建仓    ]          │
└─────────────────────────────────┘

┌─────────────────────────────────┐
│  📊 交易策略                     │
│  ─────────────────────────────  │
│  ┌─────────┐ ┌─────────┐       │
│  │ 网格策略 │ │ DCA定投 │       │
│  └─────────┘ └─────────┘       │
│  ┌─────────────────────┐       │
│  │    止盈止损策略      │       │
│  └─────────────────────┘       │
└─────────────────────────────────┘

┌─────────────────────────────────┐
│  📋 运行中的策略 (2)             │
│  ─────────────────────────────  │
│  • 网格策略 - WETH/USDC  [停止] │
│  • DCA定投 - WETH/USDC   [停止] │
└─────────────────────────────────┘
```

### 2. SmartTradingModule (AI 智能交易)

确认对话框 → 分析中 → 显示建议 → 确认执行

```
┌─────────────────────────────────┐
│  🤖 AI 智能交易                  │
│  ─────────────────────────────  │
│                                 │
│  AI 将分析当前 K 线走势：        │
│  • 识别趋势方向                  │
│  • 计算最佳入场点                │
│  • 建议仓位大小                  │
│                                 │
│  确定要启动 AI 智能交易吗？      │
│                                 │
│  [取消]        [确认启动]       │
└─────────────────────────────────┘

分析完成后：
┌─────────────────────────────────┐
│  📊 AI 分析结果                  │
│  ─────────────────────────────  │
│                                 │
│  交易方向: 买入 ↗               │
│  建议仓位: 15% 资金              │
│  入场价格: $2,480 - $2,520      │
│  止损价格: $2,400 (-3.5%)       │
│  止盈价格: $2,650 (+6.5%)       │
│                                 │
│  分析理由:                       │
│  RSI 处于超卖区域，MACD 金叉...  │
│                                 │
│  [取消]        [确认执行]       │
└─────────────────────────────────┘
```

### 3. StrategyTemplates (策略模板)

#### 网格策略配置
```
┌─────────────────────────────────┐
│  📊 网格策略配置                 │
│  ─────────────────────────────  │
│                                 │
│  价格上限: [________] USDC      │
│  价格下限: [________] USDC      │
│  网格数量: [___8___]            │
│  每格投入: [________] USDC      │
│                                 │
│  [🤖 AI 填写]                   │
│                                 │
│  ┌─ 网格预览 ─────────────────┐ │
│  │  $2,600 ─────────────────  │ │
│  │  $2,550 ─────────────────  │ │
│  │  $2,500 ─────────────────  │ │
│  │  $2,450 ─────────────────  │ │
│  │  $2,400 ─────────────────  │ │
│  └────────────────────────────┘ │
│                                 │
│  [返回]          [启动策略]     │
└─────────────────────────────────┘
```

#### DCA 定投策略配置
```
┌─────────────────────────────────┐
│  💰 DCA 定投策略配置             │
│  ─────────────────────────────  │
│                                 │
│  定投金额: [________] USDC      │
│  定投周期: [每天 ▼]             │
│  总投入上限: [________] USDC    │
│                                 │
│  [🤖 AI 填写]                   │
│                                 │
│  预计效果:                       │
│  • 每天投入 $100                │
│  • 预计 30 天完成               │
│  • 平均成本分散风险              │
│                                 │
│  [返回]          [启动策略]     │
└─────────────────────────────────┘
```

#### 止盈止损策略配置
```
┌─────────────────────────────────┐
│  🎯 止盈止损策略配置             │
│  ─────────────────────────────  │
│                                 │
│  当前价格: $2,500               │
│                                 │
│  止盈价格: [________] (+__%)    │
│  止损价格: [________] (-__%)    │
│  触发后操作: [卖出全部 ▼]       │
│                                 │
│  [🤖 AI 填写]                   │
│                                 │
│  风险提示:                       │
│  止损距离: 5% | 止盈距离: 10%   │
│  风险收益比: 1:2                │
│                                 │
│  [返回]          [启动策略]     │
└─────────────────────────────────┘
```

### 4. AIFillButton (AI 填写按钮)

```typescript
interface AIFillButtonProps {
  strategyType: 'grid' | 'dca' | 'stop-loss';
  tokenAddress: string;
  chainId: number;
  currentPrice: number;
  onFillComplete: (params: StrategyParams, reason: string) => void;
}
```

点击后显示加载状态，完成后自动填充表单并显示 AI 分析理由。

## Data Types

```typescript
// AI 智能交易分析结果
interface SmartTradingAnalysis {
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
interface GridConfig {
  upperPrice: number;           // 价格上限
  lowerPrice: number;           // 价格下限
  gridCount: number;            // 网格数量
  amountPerGrid: number;        // 每格投入金额
}

// DCA 定投策略配置
interface DCAConfig {
  amountPerPeriod: number;      // 每期投入金额
  period: 'hourly' | 'daily' | 'weekly';  // 定投周期
  totalLimit: number;           // 总投入上限
}

// 止盈止损策略配置
interface StopLossConfig {
  takeProfitPrice: number;      // 止盈价格
  stopLossPrice: number;        // 止损价格
  action: 'sell_all' | 'sell_half';  // 触发后操作
}

// 活跃策略
interface ActiveStrategy {
  id: string;
  type: 'smart' | 'grid' | 'dca' | 'stop-loss';
  symbol: string;
  status: 'running' | 'paused' | 'stopped';
  profit: number;               // 当前盈亏
  createdAt: Date;
}
```

## API Integration

### AI 分析 API

```typescript
// POST /api/trading-bot/ai/analyze
interface AnalyzeRequest {
  tokenAddress: string;
  chainId: number;
  timeframe: string;
}

interface AnalyzeResponse {
  analysis: SmartTradingAnalysis;
}

// POST /api/trading-bot/ai/fill-strategy
interface FillStrategyRequest {
  strategyType: 'grid' | 'dca' | 'stop-loss';
  tokenAddress: string;
  chainId: number;
  currentPrice: number;
}

interface FillStrategyResponse {
  params: GridConfig | DCAConfig | StopLossConfig;
  reason: string;
}
```

## User Flow

### AI 智能交易流程
1. 用户点击"一键智能建仓"
2. 显示确认对话框，说明 AI 将分析行情
3. 用户确认后，调用 AI 分析 API
4. 显示分析结果（方向、仓位、价格区间）
5. 用户确认执行，调用交易 API
6. 显示执行结果

### 策略配置流程
1. 用户选择策略模板（网格/DCA/止盈止损）
2. 显示对应的配置表单
3. 用户可手动填写或点击"AI 填写"
4. AI 填写后显示分析理由
5. 用户确认参数后启动策略
6. 策略添加到"运行中的策略"列表

## Implementation Notes

1. **渐进式实现**: 先实现 UI 框架，AI 分析功能可以先用 mock 数据
2. **响应式设计**: 面板宽度为 w-96 (384px)，需要紧凑布局
3. **状态持久化**: 活跃策略状态需要持久化到后端
4. **错误处理**: 所有 API 调用需要友好的错误提示
5. **中文界面**: 所有文案使用中文

## Files to Create/Modify

### New Files
- `frontend/src/components/ai-trading/AITradingPanel.tsx`
- `frontend/src/components/ai-trading/SmartTradingModule.tsx`
- `frontend/src/components/ai-trading/StrategyTemplates.tsx`
- `frontend/src/components/ai-trading/GridStrategyForm.tsx`
- `frontend/src/components/ai-trading/DCAStrategyForm.tsx`
- `frontend/src/components/ai-trading/StopLossStrategyForm.tsx`
- `frontend/src/components/ai-trading/AIFillButton.tsx`
- `frontend/src/components/ai-trading/ActiveStrategies.tsx`
- `frontend/src/components/ai-trading/index.ts`
- `frontend/src/types/ai-trading.ts`

### Modified Files
- `frontend/src/components/DEXTradingLayout.tsx` - 替换现有的 AI 策略面板
