# Requirements Document

## Introduction

重新设计 AI 策略面板，使其更加用户友好。将复杂的策略配置简化为两个主要功能模块：AI 智能交易（一键建仓）和预设交易策略（如网格策略），并支持 AI 自动填写策略参数。

## Glossary

- **AI_Trading_Panel**: AI 策略面板，包含智能交易和策略配置功能
- **Smart_Trading**: AI 智能交易模块，根据 K 线走势自动建仓
- **Strategy_Templates**: 预设策略模板，如网格策略、DCA 策略等
- **AI_Fill**: AI 填写功能，根据当前行情自动配置策略参数

## Requirements

### Requirement 1: AI 智能交易模块

**User Story:** As a 普通用户, I want 一键启动 AI 智能交易, so that AI 可以根据当前 K 线走势自动帮我建仓，无需手动配置复杂参数。

#### Acceptance Criteria

1. WHEN 用户点击"AI 智能交易"按钮 THEN THE AI_Trading_Panel SHALL 显示确认对话框，说明 AI 将根据当前行情自动建仓
2. WHEN 用户确认启动 THEN THE Smart_Trading SHALL 分析当前 K 线走势并生成建仓建议
3. WHEN AI 分析完成 THEN THE Smart_Trading SHALL 显示建议的交易方向（买入/卖出）、建议仓位比例、入场价格区间
4. WHEN 用户确认执行 THEN THE Smart_Trading SHALL 执行建仓操作
5. IF 用户取消确认 THEN THE AI_Trading_Panel SHALL 返回主界面，不执行任何操作

### Requirement 2: 预设策略模板

**User Story:** As a 普通用户, I want 选择预设的交易策略模板, so that 我可以快速配置常见的交易策略而无需从零开始。

#### Acceptance Criteria

1. THE Strategy_Templates SHALL 提供以下预设策略：网格策略、DCA 定投策略、止盈止损策略
2. WHEN 用户选择一个策略模板 THEN THE AI_Trading_Panel SHALL 显示该策略的简化配置界面
3. WHEN 显示策略配置 THEN THE AI_Trading_Panel SHALL 使用用户友好的中文标签和说明
4. WHEN 策略配置完成 THEN THE AI_Trading_Panel SHALL 验证参数有效性并显示策略预览

### Requirement 3: 网格策略配置

**User Story:** As a 用户, I want 配置网格交易策略, so that 我可以在价格区间内自动低买高卖。

#### Acceptance Criteria

1. THE 网格策略 SHALL 包含以下配置项：价格上限、价格下限、网格数量、每格投入金额
2. WHEN 用户输入价格区间 THEN THE AI_Trading_Panel SHALL 自动计算每格价差
3. WHEN 配置完成 THEN THE AI_Trading_Panel SHALL 显示网格分布预览图
4. IF 价格上限小于等于价格下限 THEN THE AI_Trading_Panel SHALL 显示错误提示

### Requirement 4: AI 填写功能

**User Story:** As a 用户, I want AI 根据当前行情自动填写策略参数, so that 我不需要手动分析市场来确定最佳参数。

#### Acceptance Criteria

1. WHEN 用户点击"AI 填写"按钮 THEN THE AI_Fill SHALL 分析当前 K 线数据
2. WHEN AI 分析完成 THEN THE AI_Fill SHALL 自动填充策略参数（如网格的价格区间、网格数量等）
3. WHEN AI 填写参数后 THEN THE AI_Trading_Panel SHALL 显示 AI 的分析理由说明
4. THE AI_Fill SHALL 在填写时显示加载状态，完成后显示成功提示

### Requirement 5: 策略状态管理

**User Story:** As a 用户, I want 查看和管理我的活跃策略, so that 我可以监控策略运行状态并随时停止。

#### Acceptance Criteria

1. WHEN 策略启动后 THEN THE AI_Trading_Panel SHALL 显示策略运行状态
2. WHEN 用户点击停止按钮 THEN THE AI_Trading_Panel SHALL 确认后停止策略运行
3. THE AI_Trading_Panel SHALL 显示策略的盈亏情况和执行记录
