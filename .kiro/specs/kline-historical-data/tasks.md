# Implementation Tasks

## Overview
集成GeckoTerminal API获取真实历史K线数据，替换当前的模拟数据生成逻辑。

## Tasks

- [x] 1. 创建GeckoTerminal类型定义
  - 创建 `backend/src/trading-bot/types/geckoterminal.ts`
  - 定义GeckoTerminal API响应类型
  - 定义池信息类型 (PoolInfo)
  - 定义OHLCV数据类型
  - 定义网络和时间周期映射类型
  - _Requirements: 1.1-1.6_

- [x] 2. 实现GeckoTerminalProvider服务
  - 创建 `backend/src/trading-bot/services/GeckoTerminalProvider.ts`
  - 实现链ID到GeckoTerminal网络名称的映射
  - 实现时间周期映射 (1m → minute, 1h → hour, etc.)
  - 实现 `findPool()` 方法查找代币的最佳交易池
  - 实现 `getOHLCV()` 方法获取历史K线数据
  - 实现速率限制器 (30 requests/minute)
  - 实现池地址缓存
  - 添加错误处理和日志
  - _Requirements: 2.1-2.7, 6.1-6.6_

- [x] 3. 添加服务导出和初始化
  - 修改 `backend/src/trading-bot/services/index.ts`
  - 导出GeckoTerminalProvider
  - 添加单例获取函数
  - _Requirements: 2.1_

- [x] 4. 更新Market API路由集成GeckoTerminal
  - 修改 `backend/src/trading-bot/routes/market.ts`
  - 在klines端点中优先使用GeckoTerminal获取数据
  - 响应中包含 `source` 字段
  - 响应中包含 `poolAddress` 和 `poolName` (如果可用)
  - 响应中包含 `isRealData` 布尔值
  - 实现回退到模拟数据的逻辑
  - 保持向后兼容性
  - _Requirements: 3.1-3.6, 4.1-4.6_

- [x] 5. 更新前端HistoricalDataService
  - 修改 `frontend/src/services/HistoricalDataService.ts`
  - 解析新的响应字段 (source, isRealData, etc.)
  - 存储数据来源信息
  - 提供方法获取当前数据来源
  - _Requirements: 5.1-5.6_

- [x] 6. 添加数据来源UI指示器
  - 修改 `frontend/src/components/DEXTradingLayout.tsx`
  - 显示数据来源徽章 (如 "GeckoTerminal" 或 "模拟数据")
  - 模拟数据时显示警告提示
  - 样式与现有UI一致
  - _Requirements: 7.1-7.6_

- [ ] 7. 测试和验证
  - 测试主流代币的K线获取
  - 测试不同时间周期
  - 验证数据准确性
  - 测试回退机制
  - _Requirements: 5.1-5.6_

## Notes
- GeckoTerminal免费API有速率限制 (30 requests/minute)
- 需要先通过搜索API找到池地址，再获取OHLCV数据
- 当GeckoTerminal不可用时，回退到现有的模拟数据生成
