# Implementation Tasks

## Task 1: 创建类型定义
- [x] 创建 `frontend/src/types/ai-trading.ts`
- [x] 定义 SmartTradingAnalysis 接口
- [x] 定义 GridConfig, DCAConfig, StopLossConfig 接口
- [x] 定义 ActiveStrategy 接口
- [x] 定义 AITradingPanelState 接口

## Task 2: 创建 AI 填写按钮组件
- [x] 创建 `frontend/src/components/ai-trading/AIFillButton.tsx`
- [x] 实现加载状态动画
- [x] 实现 AI 分析 API 调用（先用 mock）
- [x] 实现填写完成回调

## Task 3: 创建网格策略表单
- [x] 创建 `frontend/src/components/ai-trading/GridStrategyForm.tsx`
- [x] 实现价格上下限输入
- [x] 实现网格数量输入
- [x] 实现每格投入金额输入
- [x] 实现网格预览可视化
- [x] 集成 AI 填写按钮
- [x] 实现参数验证

## Task 4: 创建 DCA 定投策略表单
- [x] 创建 `frontend/src/components/ai-trading/DCAStrategyForm.tsx`
- [x] 实现定投金额输入
- [x] 实现定投周期选择
- [x] 实现总投入上限输入
- [x] 实现预计效果展示
- [x] 集成 AI 填写按钮

## Task 5: 创建止盈止损策略表单
- [x] 创建 `frontend/src/components/ai-trading/StopLossStrategyForm.tsx`
- [x] 实现止盈价格输入
- [x] 实现止损价格输入
- [x] 实现触发后操作选择
- [x] 实现风险收益比展示
- [x] 集成 AI 填写按钮

## Task 6: 创建策略模板选择器
- [x] 创建 `frontend/src/components/ai-trading/StrategyTemplates.tsx` (集成在 AITradingPanel 中)
- [x] 实现三种策略卡片展示
- [x] 实现策略选择切换
- [x] 实现返回主界面功能

## Task 7: 创建 AI 智能交易模块
- [x] 创建 `frontend/src/components/ai-trading/SmartTradingModule.tsx`
- [x] 实现确认对话框
- [x] 实现分析中加载状态
- [x] 实现分析结果展示
- [x] 实现确认执行功能
- [x] 实现 AI 分析 API 调用（先用 mock）

## Task 8: 创建活跃策略列表
- [x] 创建 `frontend/src/components/ai-trading/ActiveStrategies.tsx`
- [x] 实现策略列表展示
- [x] 实现策略状态显示
- [x] 实现停止策略功能
- [x] 实现盈亏显示

## Task 9: 创建主面板容器
- [x] 创建 `frontend/src/components/ai-trading/AITradingPanel.tsx`
- [x] 整合所有子组件
- [x] 实现视图切换逻辑
- [x] 实现状态管理
- [x] 创建 `frontend/src/components/ai-trading/index.ts` 导出

## Task 10: 集成到 DEXTradingLayout
- [x] 修改 `frontend/src/components/DEXTradingLayout.tsx`
- [x] 替换现有的 StrategyListPage 和 StrategyEditor
- [x] 导入新的 AITradingPanel 组件
- [x] 传递必要的 props（selectedToken, baseToken, priceStats）
- [x] 测试功能完整性
