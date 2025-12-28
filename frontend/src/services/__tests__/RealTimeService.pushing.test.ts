/**
 * Real-Time Service Price Pushing Tests
 * 
 * 测试实时价格推送系统
 * Task 7.6: 编写实时推送属性测试
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { RealTimeService } from '../RealTimeService.js';
import type { TickData, PriceQuote } from '../../types/tradingview.js';

// Mock WebSocket
class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  url: string;

  constructor(url: string) {
    this.url = url;
    setTimeout(() => {
      this.readyState = MockWebSocket.OPEN;
      this.onopen?.(new Event('open'));
    }, 10);
  }

  send(data: string): void {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error('WebSocket is not open');
    }
  }

  close(code?: number, reason?: string): void {
    this.readyState = MockWebSocket.CLOSED;
    const closeEvent = new CloseEvent('close', { code: code || 1000, reason: reason || '' });
    this.onclose?.(closeEvent);
  }

  simulateMessage(data: any): void {
    if (this.readyState === MockWebSocket.OPEN) {
      const messageEvent = new MessageEvent('message', { data: JSON.stringify(data) });
      this.onmessage?.(messageEvent);
    }
  }
}

// Mock dependencies
vi.mock('../PriceOracle.js', () => ({
  priceOracle: {
    getPrice: vi.fn(),
  },
}));

vi.mock('../SymbolResolver.js', () => ({
  symbolResolver: {
    resolveToken: vi.fn(),
  },
}));

global.WebSocket = MockWebSocket as any;

describe('RealTimeService - Price Pushing', () => {
  let service: RealTimeService;
  let mockWebSocket: MockWebSocket;

  const mockTokens = {
    WETH: {
      address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      symbol: 'WETH',
      name: 'Wrapped Ether',
      decimals: 18,
      chainId: 1,
      verified: true,
    },
    USDC: {
      address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      chainId: 1,
      verified: true,
    },
  };

  const mockPriceQuote: PriceQuote = {
    price: BigInt('2500000000000000000000'), // 2500 * 10^18
    decimals: 18,
    timestamp: Date.now(),
    sources: ['uniswap-v3', 'sushiswap'],
    confidence: 0.95,
  };

  beforeEach(async () => {
    service = new RealTimeService({
      url: 'ws://localhost:8080/test',
      reconnectInterval: 100,
      maxReconnectAttempts: 3,
      heartbeatInterval: 1000,
      updateRateLimit: 100, // 100ms for testing
    });

    vi.clearAllMocks();

    const { symbolResolver } = require('../SymbolResolver.js');
    (symbolResolver.resolveToken as Mock).mockImplementation((symbol: string) => {
      if (symbol === 'WETH') return Promise.resolve(mockTokens.WETH);
      if (symbol === 'USDC') return Promise.resolve(mockTokens.USDC);
      return Promise.reject(new Error('Token not found'));
    });

    const { priceOracle } = require('../PriceOracle.js');
    (priceOracle.getPrice as Mock).mockResolvedValue(mockPriceQuote);

    global.WebSocket = vi.fn().mockImplementation((url: string) => {
      mockWebSocket = new MockWebSocket(url);
      return mockWebSocket;
    }) as any;

    await service.connect();
  });

  afterEach(() => {
    service.cleanup();
  });

  describe('Property 15: Real-time Data Flow', () => {
    it('should maintain data flow integrity', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 推送价格更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500.50,
        volume: 1000000,
        change24h: 5.2,
        high24h: 2600,
        low24h: 2400,
      });

      expect(receivedTicks).toHaveLength(1);
      expect(receivedTicks[0]).toMatchObject({
        symbol: 'WETH/USDC',
        price: 2500.50,
        volume: 1000000,
        change24h: 5.2,
        high24h: 2600,
        low24h: 2400,
      });
      expect(receivedTicks[0].timestamp).toBeTypeOf('number');
    });

    it('should validate price data integrity', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 尝试推送无效数据
      await service.pushPriceUpdate('WETH/USDC', {
        price: -100, // 负价格
        volume: 1000000,
      });

      await service.pushPriceUpdate('WETH/USDC', {
        price: 0, // 零价格
        volume: 1000000,
      });

      await service.pushPriceUpdate('WETH/USDC', {
        price: Infinity, // 无限价格
        volume: 1000000,
      });

      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: -1000, // 负交易量
      });

      // 所有无效数据都应该被拒绝
      expect(receivedTicks).toHaveLength(0);

      // 推送有效数据
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      expect(receivedTicks).toHaveLength(1);
    });

    it('should handle 24h data consistency validation', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 推送不一致的24小时数据（高价低于低价）
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
        high24h: 2400, // 高价低于低价
        low24h: 2600,
      });

      // 应该被拒绝
      expect(receivedTicks).toHaveLength(0);

      // 推送一致的数据
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
        high24h: 2600,
        low24h: 2400,
      });

      expect(receivedTicks).toHaveLength(1);
    });

    it('should maintain data flow order', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 推送多个更新，确保顺序
      const updates = [
        { price: 2500, volume: 1000000 },
        { price: 2510, volume: 1100000 },
        { price: 2520, volume: 1200000 },
      ];

      for (const update of updates) {
        await service.pushPriceUpdate('WETH/USDC', update);
        // 等待速率限制期过去
        await new Promise(resolve => setTimeout(resolve, 110));
      }

      expect(receivedTicks).toHaveLength(3);
      expect(receivedTicks[0].price).toBe(2500);
      expect(receivedTicks[1].price).toBe(2510);
      expect(receivedTicks[2].price).toBe(2520);
    });
  });

  describe('Property 17: Update Rate Limiting', () => {
    it('should enforce 1-second maximum update frequency', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 快速推送多个更新
      const updatePromises = [];
      for (let i = 0; i < 10; i++) {
        updatePromises.push(
          service.pushPriceUpdate('WETH/USDC', {
            price: 2500 + i,
            volume: 1000000,
          })
        );
      }

      await Promise.all(updatePromises);

      // 由于速率限制，应该只收到第一个更新
      expect(receivedTicks).toHaveLength(1);
      expect(receivedTicks[0].price).toBe(2500);
    });

    it('should allow updates after rate limit period', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 第一个更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      expect(receivedTicks).toHaveLength(1);

      // 等待速率限制期过去
      await new Promise(resolve => setTimeout(resolve, 110));

      // 第二个更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2600,
        volume: 1200000,
      });

      expect(receivedTicks).toHaveLength(2);
      expect(receivedTicks[1].price).toBe(2600);
    });

    it('should apply rate limiting per symbol independently', async () => {
      const wethTicks: TickData[] = [];
      const uniTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => wethTicks.push(tick));
      await service.subscribe('UNI/USDC', (tick) => uniTicks.push(tick));

      // 同时推送不同符号的更新
      await Promise.all([
        service.pushPriceUpdate('WETH/USDC', { price: 2500, volume: 1000000 }),
        service.pushPriceUpdate('UNI/USDC', { price: 25, volume: 500000 }),
      ]);

      // 两个符号都应该收到更新
      expect(wethTicks).toHaveLength(1);
      expect(uniTicks).toHaveLength(1);

      // 再次快速推送相同符号
      await Promise.all([
        service.pushPriceUpdate('WETH/USDC', { price: 2510, volume: 1100000 }),
        service.pushPriceUpdate('UNI/USDC', { price: 26, volume: 550000 }),
      ]);

      // 由于速率限制，不应该收到新更新
      expect(wethTicks).toHaveLength(1);
      expect(uniTicks).toHaveLength(1);
    });

    it('should handle rate limiting in direct price subscriptions', async () => {
      const priceUpdates: PriceQuote[] = [];
      
      const unsubscribe = service.subscribePriceUpdates(
        mockTokens.WETH,
        mockTokens.USDC,
        (quote) => priceUpdates.push(quote)
      );

      // 等待初始价格获取
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(priceUpdates.length).toBeGreaterThan(0);

      const initialCount = priceUpdates.length;

      // 等待一个更新周期
      await new Promise(resolve => setTimeout(resolve, 150));

      // 应该收到额外的更新
      expect(priceUpdates.length).toBeGreaterThan(initialCount);

      unsubscribe();
    });
  });

  describe('Batch Price Updates', () => {
    it('should handle batch price updates efficiently', async () => {
      const wethTicks: TickData[] = [];
      const uniTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => wethTicks.push(tick));
      await service.subscribe('UNI/USDC', (tick) => uniTicks.push(tick));

      // 批量推送更新
      await service.pushBatchPriceUpdates([
        { symbol: 'WETH/USDC', price: 2500, volume: 1000000 },
        { symbol: 'UNI/USDC', price: 25, volume: 500000 },
      ]);

      expect(wethTicks).toHaveLength(1);
      expect(uniTicks).toHaveLength(1);
      expect(wethTicks[0].price).toBe(2500);
      expect(uniTicks[0].price).toBe(25);
    });

    it('should filter invalid updates in batch', async () => {
      const wethTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => wethTicks.push(tick));

      // 批量推送包含无效数据
      await service.pushBatchPriceUpdates([
        { symbol: 'WETH/USDC', price: 2500, volume: 1000000 }, // 有效
        { symbol: 'WETH/USDC', price: -100, volume: 1000000 }, // 无效
        { symbol: 'NONEXISTENT/USDC', price: 100, volume: 1000000 }, // 无订阅
      ]);

      // 只有有效的更新应该被处理
      expect(wethTicks).toHaveLength(1);
      expect(wethTicks[0].price).toBe(2500);
    });

    it('should respect rate limits in batch updates', async () => {
      const wethTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => wethTicks.push(tick));

      // 第一次批量更新
      await service.pushBatchPriceUpdates([
        { symbol: 'WETH/USDC', price: 2500, volume: 1000000 },
      ]);

      expect(wethTicks).toHaveLength(1);

      // 立即进行第二次批量更新（应该被速率限制）
      await service.pushBatchPriceUpdates([
        { symbol: 'WETH/USDC', price: 2600, volume: 1200000 },
      ]);

      // 不应该收到第二个更新
      expect(wethTicks).toHaveLength(1);
    });
  });

  describe('Error Handling in Price Pushing', () => {
    it('should handle callback errors gracefully', async () => {
      const goodTicks: TickData[] = [];
      
      // 添加一个正常回调和一个会出错的回调
      await service.subscribe('WETH/USDC', (tick) => goodTicks.push(tick));
      await service.subscribe('WETH/USDC', () => {
        throw new Error('Callback error');
      });

      // 推送更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      // 正常回调应该仍然工作
      expect(goodTicks).toHaveLength(1);
      
      // 服务应该仍然正常运行
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should clean up failed callbacks', async () => {
      let callbackCount = 0;
      
      // 添加多个会出错的回调
      await service.subscribe('WETH/USDC', () => {
        callbackCount++;
        throw new Error('Callback error');
      });

      await service.subscribe('WETH/USDC', () => {
        callbackCount++;
        throw new Error('Another callback error');
      });

      const initialSubscriptions = service.getActiveSubscriptions().length;

      // 推送更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      expect(callbackCount).toBe(2);

      // 失败的回调应该被清理，订阅应该被移除
      const finalSubscriptions = service.getActiveSubscriptions().length;
      expect(finalSubscriptions).toBeLessThan(initialSubscriptions);
    });

    it('should handle missing subscription gracefully', async () => {
      // 尝试推送到不存在的订阅
      await expect(
        service.pushPriceUpdate('NONEXISTENT/USDC', {
          price: 100,
          volume: 1000000,
        })
      ).resolves.not.toThrow();
    });
  });

  describe('Performance and Memory', () => {
    it('should handle high-frequency updates efficiently', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      const startTime = Date.now();

      // 推送大量更新（但会被速率限制）
      const updatePromises = [];
      for (let i = 0; i < 1000; i++) {
        updatePromises.push(
          service.pushPriceUpdate('WETH/USDC', {
            price: 2500 + (i * 0.01),
            volume: 1000000,
          })
        );
      }

      await Promise.all(updatePromises);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // 操作应该快速完成
      expect(duration).toBeLessThan(1000); // 1秒内完成

      // 由于速率限制，只应该收到一个更新
      expect(receivedTicks).toHaveLength(1);
    });

    it('should not leak memory with frequent subscriptions', async () => {
      const initialStats = service.getConnectionStats();

      // 创建和销毁大量订阅
      for (let i = 0; i < 100; i++) {
        const unsubscribe = await service.subscribe(`TOKEN${i}/USDC`, () => {});
        unsubscribe();
      }

      const finalStats = service.getConnectionStats();
      expect(finalStats.activeSubscriptions).toBe(0);
    });
  });
});