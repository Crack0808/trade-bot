# Design Document

## Overview

本设计文档描述如何集成GeckoTerminal API作为主要历史K线数据源，替换当前的模拟数据生成逻辑，使K线图表能够显示真实的历史价格走势。

## Architecture

### 系统架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend                                  │
│  ┌─────────────────┐    ┌─────────────────┐                     │
│  │ TradingView     │    │ HistoricalData  │                     │
│  │ ChartContainer  │───▶│ Service         │                     │
│  └─────────────────┘    └────────┬────────┘                     │
│                                  │                               │
└──────────────────────────────────┼───────────────────────────────┘
                                   │ HTTP
┌──────────────────────────────────┼───────────────────────────────┐
│                        Backend   │                               │
│                    ┌─────────────▼─────────────┐                 │
│                    │    /api/market/klines     │                 │
│                    └─────────────┬─────────────┘                 │
│                                  │                               │
│  ┌───────────────────────────────┼───────────────────────────┐   │
│  │              KlineAggregator  │                           │   │
│  │  ┌────────────────────────────▼────────────────────────┐  │   │
│  │  │                  Cache Layer                        │  │   │
│  │  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │   │
│  │  │  │ Memory Cache│  │ TTL Manager │  │ LRU Eviction│  │  │   │
│  │  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │   │
│  │  └─────────────────────────────────────────────────────┘  │   │
│  │                           │                               │   │
│  │  ┌────────────────────────▼────────────────────────────┐  │   │
│  │  │            Data Source Manager                      │  │   │
│  │  │  ┌─────────────────┐    ┌─────────────────┐         │  │   │
│  │  │  │ GeckoTerminal   │    │ DexScreener     │         │  │   │
│  │  │  │ Provider        │    │ Fallback        │         │  │   │
│  │  │  │ (Primary)       │    │ (Secondary)     │         │  │   │
│  │  │  └────────┬────────┘    └────────┬────────┘         │  │   │
│  │  └───────────┼──────────────────────┼──────────────────┘  │   │
│  └──────────────┼──────────────────────┼─────────────────────┘   │
│                 │                      │                         │
└─────────────────┼──────────────────────┼─────────────────────────┘
                  │                      │
    ┌─────────────▼──────┐    ┌──────────▼─────────┐
    │ GeckoTerminal API  │    │ DexScreener API    │
    │ (Real OHLCV Data)  │    │ (Current Price)    │
    └────────────────────┘    └────────────────────┘
```

### 组件设计

#### 1. GeckoTerminalProvider (新增)

```typescript
// backend/src/trading-bot/services/GeckoTerminalProvider.ts

interface GeckoTerminalConfig {
  baseUrl: string;
  rateLimit: number; // requests per minute
  timeout: number;
}

interface PoolInfo {
  address: string;
  name: string;
  dex: string;
  liquidity: number;
  volume24h: number;
}

interface OHLCVData {
  timestamp: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

class GeckoTerminalProvider {
  private config: GeckoTerminalConfig;
  private rateLimiter: RateLimiter;
  private poolCache: Map<string, PoolInfo>;

  // 链ID到GeckoTerminal网络名称映射
  private chainIdToNetwork: Record<number, string> = {
    1: 'eth',
    56: 'bsc',
    137: 'polygon_pos',
    42161: 'arbitrum',
    8453: 'base',
    10: 'optimism',
    43114: 'avax',
    250: 'ftm',
  };

  // 时间周期映射
  private timeframeMap: Record<string, string> = {
    '1m': 'minute',
    '5m': '5minute',
    '15m': '15minute',
    '1h': 'hour',
    '4h': '4hour',
    '1d': 'day',
  };

  async getOHLCV(
    tokenAddress: string,
    chainId: number,
    timeframe: string,
    limit: number
  ): Promise<OHLCVData[]>;

  async findPool(
    tokenAddress: string,
    chainId: number
  ): Promise<PoolInfo | null>;

  private async fetchWithRateLimit(url: string): Promise<any>;
}
```

#### 2. KlineAggregator (增强)

```typescript
// backend/src/trading-bot/services/KlineAggregator.ts

interface KlineCache {
  data: OHLCVData[];
  timestamp: number;
  source: 'geckoterminal' | 'dexscreener' | 'mock';
  poolAddress?: string;
}

class KlineAggregator {
  private geckoProvider: GeckoTerminalProvider;
  private cache: Map<string, KlineCache>;
  private cacheTTL: Record<string, number>;

  async getKlines(
    tokenIn: string,
    tokenOut: string,
    chainId: number,
    timeframe: string,
    limit: number
  ): Promise<{ klines: OHLCVData[]; source: string }>;

  private getCacheKey(
    tokenIn: string,
    tokenOut: string,
    chainId: number,
    timeframe: string
  ): string;

  private isCacheValid(cache: KlineCache, timeframe: string): boolean;

  private async fetchFromGeckoTerminal(
    tokenIn: string,
    chainId: number,
    timeframe: string,
    limit: number
  ): Promise<OHLCVData[] | null>;

  private async fallbackToMock(
    tokenIn: string,
    chainId: number,
    timeframe: string,
    limit: number
  ): Promise<OHLCVData[]>;
}
```

#### 3. API响应增强

```typescript
// 增强的klines API响应
interface KlinesResponse {
  tokenIn: string;
  tokenOut: string;
  chainId: number;
  timeframe: string;
  count: number;
  klines: OHLCVData[];
  // 新增字段
  source: 'geckoterminal' | 'dexscreener' | 'mock';
  poolAddress?: string;
  poolName?: string;
  lastUpdated: number;
  isRealData: boolean;
}
```

## Data Flow

### 获取K线数据流程

```
1. 前端请求 /api/market/klines?tokenIn=0x...&chainId=1&timeframe=1h&limit=100

2. KlineAggregator 检查缓存
   - 缓存命中且有效 → 返回缓存数据
   - 缓存未命中或过期 → 继续步骤3

3. GeckoTerminalProvider 查找池地址
   - 调用 /api/v2/search/pools?query={tokenAddress}&network={network}
   - 选择流动性最高的池
   - 缓存池地址

4. GeckoTerminalProvider 获取OHLCV数据
   - 调用 /api/v2/networks/{network}/pools/{pool}/ohlcv/{timeframe}
   - 解析响应数据

5. 数据处理
   - 验证OHLCV数据完整性
   - 转换时间戳格式
   - 缓存数据

6. 返回响应
   - 包含数据来源标识
   - 包含池信息

7. 错误处理（如果步骤3-4失败）
   - 回退到DexScreener当前价格 + 模拟数据
   - 标记 source: 'mock'
   - 记录错误日志
```

### 缓存策略

| 时间周期 | 缓存TTL | 说明 |
|---------|---------|------|
| 1m | 30秒 | 高频更新 |
| 5m | 2分钟 | |
| 15m | 5分钟 | |
| 1h | 15分钟 | |
| 4h | 30分钟 | |
| 1d | 2小时 | 低频更新 |

## API Integration

### GeckoTerminal API 调用示例

#### 搜索池

```bash
GET https://api.geckoterminal.com/api/v2/search/pools?query=0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2&network=eth

Response:
{
  "data": [
    {
      "id": "eth_0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640",
      "type": "pool",
      "attributes": {
        "address": "0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640",
        "name": "WETH / USDC",
        "pool_created_at": "2021-05-05T21:29:45Z",
        "reserve_in_usd": "350000000",
        "fdv_usd": null
      }
    }
  ]
}
```

#### 获取OHLCV

```bash
GET https://api.geckoterminal.com/api/v2/networks/eth/pools/0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640/ohlcv/hour?limit=100

Response:
{
  "data": {
    "id": "...",
    "type": "ohlcv_list",
    "attributes": {
      "ohlcv_list": [
        [1703548800, "2345.67", "2350.00", "2340.00", "2348.50", "1234567.89"],
        // [timestamp, open, high, low, close, volume]
      ]
    }
  }
}
```

## Error Handling

### 错误类型和处理

| 错误类型 | 处理方式 | 用户提示 |
|---------|---------|---------|
| 池未找到 | 回退到模拟数据 | "未找到交易池，显示模拟数据" |
| API速率限制 | 等待后重试 | "数据加载中..." |
| 网络超时 | 使用缓存或模拟 | "网络超时，使用缓存数据" |
| 数据格式错误 | 记录日志，回退 | "数据解析失败" |
| 不支持的链 | 使用模拟数据 | "该链暂不支持历史数据" |

## File Changes

### 新增文件

1. `backend/src/trading-bot/services/GeckoTerminalProvider.ts`
   - GeckoTerminal API 封装
   - 池地址查找
   - OHLCV数据获取

2. `backend/src/trading-bot/types/geckoterminal.ts`
   - GeckoTerminal API 类型定义

### 修改文件

1. `backend/src/trading-bot/routes/market.ts`
   - 修改 `/klines` 端点使用新的数据源
   - 添加数据来源字段到响应

2. `backend/src/trading-bot/services/KlineAggregator.ts`
   - 集成 GeckoTerminalProvider
   - 实现数据源回退逻辑

3. `frontend/src/services/HistoricalDataService.ts`
   - 处理新的响应格式
   - 显示数据来源

4. `frontend/src/components/TradingViewChartContainer.tsx`
   - 添加数据来源指示器
   - 添加模拟数据警告

## Testing Strategy

### 单元测试

1. GeckoTerminalProvider
   - 池地址查找
   - OHLCV数据解析
   - 速率限制处理

2. KlineAggregator
   - 缓存命中/未命中
   - 数据源回退
   - TTL过期处理

### 集成测试

1. 端到端K线获取
   - 真实代币地址测试
   - 不同时间周期测试
   - 不同链测试

### 手动测试

1. 对比验证
   - 与DEXScreener网站K线对比
   - 验证价格走势一致性
   - 验证成交量数据

## Migration Plan

### 阶段1: 基础集成 (Day 1-2)
- 实现 GeckoTerminalProvider
- 添加池地址查找功能
- 基本OHLCV获取

### 阶段2: 缓存和回退 (Day 3)
- 实现缓存层
- 实现数据源回退
- 错误处理

### 阶段3: 前端集成 (Day 4)
- 更新API响应处理
- 添加数据来源指示
- 添加模拟数据警告

### 阶段4: 测试和优化 (Day 5)
- 端到端测试
- 性能优化
- 文档更新

## Risks and Mitigations

| 风险 | 影响 | 缓解措施 |
|-----|------|---------|
| GeckoTerminal API 不稳定 | K线数据不可用 | 实现多级回退机制 |
| API速率限制 | 频繁请求被拒绝 | 实现速率限制器和缓存 |
| 池地址查找失败 | 无法获取数据 | 缓存已知池地址，使用DexScreener备用 |
| 数据延迟 | K线不够实时 | 接受分钟级延迟，实时价格用其他源 |
