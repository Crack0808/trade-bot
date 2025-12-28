# Implementation Plan: DEX Quant Trading Bot

## Overview

基于 React + TypeScript 前端和 Node.js 后端实现 DEX 量化交易机器人系统。与现有钱包授权系统集成，实现策略工作室、回测、模拟盘、实盘执行的完整功能。

## Tasks

- [x] 1. 项目初始化和基础设施
  - [x] 1.1 创建后端项目结构
    - 在 backend 目录下创建 trading-bot 模块
    - 创建目录结构：services/, routes/, types/, utils/
    - 配置 PostgreSQL 连接（使用 Prisma ORM）
    - 创建数据库迁移脚本
    - _Requirements: 5.3 数据存储_

  - [x] 1.2 定义核心类型和接口
    - 创建 types/strategy.ts（StrategyConfig, Signal, StrategyStatus）
    - 创建 types/market.ts（OHLCV, PriceData, TradingPair）
    - 创建 types/order.ts（OrderRequest, OrderResult, OrderStatus）
    - 创建 types/risk.ts（RiskConfig, RiskContext, RiskCheckResult）
    - _Requirements: 4.1, 5.1, 8.1, 9.1_

- [x] 2. 行情数据服务
  - [x] 2.1 实现 MarketDataService 核心类
    - 实现 getPrice() 从 DEX 获取价格
    - 实现 getKlines() 获取 K 线数据
    - 实现 getLiquidity() 获取流动性深度
    - 集成 Uniswap V2/V3 价格查询
    - _Requirements: 2.1, 2.2, 2.6_

  - [ ]* 2.2 编写 OHLCV 数据不变量属性测试
    - **Property 2: OHLCV Data Invariant**
    - **Validates: Requirements 2.2**

  - [x] 2.3 实现 K 线数据聚合和缓存
    - 实现原始价格到 OHLCV 的聚合逻辑
    - 实现 Redis 缓存层
    - 实现数据缺口检测和回补
    - _Requirements: 2.2, 2.4, 2.5_

  - [ ]* 2.4 编写 K 线连续性属性测试
    - **Property 3: K-line Continuity After Backfill**
    - **Validates: Requirements 2.5**

- [x] 3. Checkpoint - 确保行情数据服务正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 4. 指标计算库
  - [x] 4.1 实现 IndicatorCalculator 核心类
    - 实现 MA（简单移动平均）计算
    - 实现 EMA（指数移动平均）计算
    - 实现 RSI（相对强弱指数）计算
    - 实现 MACD 计算
    - 实现 BOLL（布林带）计算
    - 实现 ATR（平均真实波幅）计算
    - _Requirements: 3.1, 3.2_

  - [ ]* 4.2 编写指标计算一致性属性测试
    - **Property 4: Indicator Calculation Consistency**
    - **Validates: Requirements 3.4**

  - [x] 4.3 实现指标边界处理
    - 实现 highest(n) 和 lowest(n) 函数
    - 实现数据不足时返回 null 的逻辑
    - _Requirements: 3.3, 3.5_

  - [ ]* 4.4 编写指标数据不足属性测试
    - **Property 5: Indicator Null on Insufficient Data**
    - **Validates: Requirements 3.5**

- [x] 5. DSL 解释器
  - [x] 5.1 实现 DSL 词法分析器
    - 实现 tokenize() 将表达式拆分为 token
    - 支持比较运算符、逻辑运算符、函数调用
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 5.2 实现 DSL 语法分析器
    - 实现 parse() 构建 AST
    - 支持 cross_up/cross_down 函数
    - 支持变量引用（指标名、价格变量）
    - _Requirements: 4.3, 4.4, 4.5_

  - [x] 5.3 实现 DSL 求值器
    - 实现 evaluate() 对 AST 求值
    - 实现上下文注入（指标值、价格数据）
    - _Requirements: 4.1-4.5_

  - [ ]* 5.4 编写 DSL 表达式求值属性测试
    - **Property 6: DSL Expression Evaluation Correctness**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

  - [x] 5.5 实现策略配置验证和序列化
    - 实现 JSON Schema 验证
    - 实现 StrategyConfig 序列化/反序列化
    - _Requirements: 4.6, 4.7, 4.8_

  - [ ]* 5.6 编写策略配置往返属性测试
    - **Property 7: Strategy Config Round-Trip**
    - **Validates: Requirements 4.8, 4.9**

- [x] 6. Checkpoint - 确保 DSL 和指标计算正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 7. 策略引擎
  - [x] 7.1 实现 StrategyEngine 核心类
    - 实现 loadStrategy() 加载策略配置
    - 实现 processKline() 处理新 K 线生成信号
    - 实现策略状态管理
    - _Requirements: 5.1, 5.2, 5.3_

  - [x] 7.2 实现策略生命周期管理
    - 实现状态转换逻辑（draft → backtest → paper → live）
    - 实现策略版本管理
    - _Requirements: 5.4, 5.5_

  - [ ]* 7.3 编写策略状态有效性属性测试
    - **Property 8: Strategy Status Validity**
    - **Validates: Requirements 5.4**

  - [ ]* 7.4 编写策略版本单调性属性测试
    - **Property 9: Strategy Version Monotonicity**
    - **Validates: Requirements 5.5**

- [x] 8. 风控引擎
  - [x] 8.1 实现 RiskEngine 核心类
    - 实现 validateOrder() 订单风控校验
    - 实现策略级风控规则（持仓比例、单笔限额、止损止盈）
    - 实现账户级风控规则（每日亏损、最大回撤、订单频率）
    - _Requirements: 8.1, 8.2_

  - [x] 8.2 实现平台级风控和紧急停止
    - 实现黑名单代币检查
    - 实现 triggerKillSwitch() 紧急停止
    - 实现止损后冷却期
    - _Requirements: 8.3, 8.4, 8.5_

  - [x] 8.3 集成钱包授权系统的每日限额
    - 读取用户的代币授权和每日限额
    - 在风控校验中强制执行限额
    - _Requirements: 1.3, 8.6_

  - [ ]* 8.4 编写风控规则强制执行属性测试
    - **Property 13: Risk Rule Enforcement**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

  - [ ]* 8.5 编写每日限额强制执行属性测试
    - **Property 1: Daily Limit Enforcement**
    - **Validates: Requirements 1.3, 8.6**

- [x] 9. Checkpoint - 确保策略和风控引擎正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 10. 回测引擎
  - [x] 10.1 实现 BacktestEngine 核心类
    - 实现 run() 执行回测
    - 实现模拟撮合逻辑（支持不同成交规则）
    - 实现手续费和滑点模拟
    - _Requirements: 6.1, 6.2, 6.3_

  - [x] 10.2 实现回测报告生成
    - 计算净值曲线、最大回撤、胜率、盈亏比
    - 生成交易明细日志
    - _Requirements: 6.4, 6.5_

  - [ ]* 10.3 编写回测确定性属性测试
    - **Property 10: Backtest Determinism**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

- [x] 11. 模拟盘引擎
  - [x] 11.1 实现 PaperTradingEngine 核心类
    - 实现模拟账户余额和持仓管理
    - 复用实盘执行管道（除链上执行外）
    - 实现模拟 P&L 计算
    - _Requirements: 7.1, 7.2, 7.3_

  - [x] 11.2 实现模拟盘时间门槛
    - 记录模拟盘运行时长
    - 实现 live 模式转换前的时间检查
    - _Requirements: 7.4_

  - [ ]* 11.3 编写模拟盘 P&L 准确性属性测试
    - **Property 11: Paper Trading P&L Accuracy**
    - **Validates: Requirements 7.1, 7.3**

  - [ ]* 11.4 编写模拟盘时间门槛属性测试
    - **Property 12: Paper Trading Time Gate**
    - **Validates: Requirements 7.4**

- [x] 12. Checkpoint - 确保回测和模拟盘正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 13. 执行引擎
  - [x] 13.1 实现 ExecutionEngine 核心类
    - 实现 submitOrder() 提交订单
    - 实现 cancelOrder() 取消订单
    - 实现订单状态跟踪
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 13.2 集成 TradingBotContract
    - 调用现有智能合约执行交易
    - 实现授权检查（allowance 验证）
    - 实现交易参数构建（滑点、deadline）
    - _Requirements: 9.5, 9.6_

  - [x] 13.3 实现订单重试和失败处理
    - 实现重试策略（指数退避）
    - 实现失败后降级到市价单（可配置）
    - _Requirements: 9.4_

  - [ ]* 13.4 编写订单状态转换属性测试
    - **Property 14: Order Status Transition Validity**
    - **Validates: Requirements 9.7**

  - [ ]* 13.5 编写授权验证属性测试
    - **Property 15: Allowance Verification Before Execution**
    - **Validates: Requirements 9.6**

- [x] 14. Checkpoint - 确保执行引擎正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 15. 快捷下单功能
  - [x] 15.1 实现快捷下单 API
    - 实现 POST /api/orders/quick 接口
    - 支持按百分比或固定金额下单
    - 支持附加止损/止盈/滑点控制
    - _Requirements: 10.1, 10.2, 10.3_

  - [x] 15.2 实现快捷下单预设
    - 实现 POST /api/quick-presets 保存预设
    - 实现 GET /api/quick-presets 获取预设列表
    - _Requirements: 10.4_

- [x] 16. 通知和审计服务
  - [x] 16.1 实现 NotificationService
    - 实现 Telegram 通知（使用 Bot API）
    - 实现通知事件：开仓/平仓/止损/风控触发
    - _Requirements: 11.1, 11.2_

  - [x] 16.2 实现审计日志
    - 实现策略信号日志记录
    - 实现订单请求/响应日志
    - 实现参数变更记录
    - _Requirements: 11.3_

- [x] 17. 后端 API 路由
  - [x] 17.1 实现策略管理 API
    - POST /api/strategies（创建策略）
    - PUT /api/strategies/:id（更新策略）
    - GET /api/strategies（获取策略列表）
    - POST /api/strategies/:id/backtest（运行回测）
    - POST /api/strategies/:id/paper/start（启动模拟盘）
    - POST /api/strategies/:id/live/start（启动实盘）
    - POST /api/strategy-runs/:runId/stop（停止运行）
    - _Requirements: 5.1-5.5, 6.1-6.6, 7.1-7.4_

  - [x] 17.2 实现行情和订单 API
    - GET /api/market/price（获取价格）
    - GET /api/market/klines（获取 K 线）
    - GET /api/orders（获取订单列表）
    - GET /api/positions（获取持仓）
    - _Requirements: 2.1-2.6, 9.1-9.7_

- [x] 18. Checkpoint - 确保后端 API 正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 19. 前端策略工作室
  - [x] 19.1 实现策略列表页面
    - 创建 StrategyListPage 组件
    - 显示策略状态、P&L、快捷操作
    - _Requirements: 13.1_

  - [x] 19.2 实现策略编辑器
    - 创建 StrategyEditor 组件
    - 实现指标选择器
    - 实现条件构建器（可视化 DSL 编辑）
    - 实现风控参数设置
    - _Requirements: 13.2_

  - [x] 19.3 实现回测结果展示
    - 创建 BacktestResultView 组件
    - 显示净值曲线图表
    - 显示交易明细表格
    - _Requirements: 13.4_

- [x] 20. 前端仪表板和快捷下单
  - [x] 20.1 实现交易仪表板
    - 创建 TradingDashboard 组件
    - 显示实时持仓和余额
    - 显示运行中策略状态
    - _Requirements: 13.3_

  - [x] 20.2 实现快捷下单面板
    - 创建 QuickOrderPanel 组件
    - 实现一键买卖按钮
    - 实现下单确认弹窗
    - 实现预设管理
    - _Requirements: 10.1-10.4_

- [x] 21. 前端集成钱包授权
  - [x] 21.1 集成现有授权组件
    - 复用 WalletSelectionPage、ConnectionStatus
    - 在策略启动前验证授权状态
    - 显示代币授权和每日限额
    - _Requirements: 1.1, 1.2, 1.4_

- [x] 22. AI 策略助手（可选）
  - [x]* 22.1 实现 AI 策略生成 API
    - POST /api/ai/strategy/generate
    - 接收自然语言输入，输出 StrategyConfig JSON
    - 添加风险提示和参数建议
    - _Requirements: 12.1, 12.2, 12.3_

  - [x]* 22.2 实现 AI 策略验证
    - POST /api/ai/strategy/validate
    - 验证生成的配置是否符合 Schema
    - 返回修正建议
    - _Requirements: 12.4, 12.5_

- [x] 23. 错误处理和边界情况
  - [x] 23.1 实现统一错误处理
    - 创建错误类型定义
    - 实现用户友好的错误消息
    - 实现 RPC 连接失败重试
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [x] 24. Final Checkpoint - 完整功能验证
  - 运行所有测试，确保通过
  - 验证端到端交易流程
  - 如有问题请询问用户

## Notes

- 任务标记 `*` 为可选（测试相关），可根据时间优先级调整
- 每个任务都引用了具体的需求条款以便追溯
- 属性测试使用 fast-check 库，每个测试运行至少 100 次迭代
- Checkpoint 任务用于阶段性验证
- AI 策略助手（任务 22）标记为可选，可在 MVP 后实现
