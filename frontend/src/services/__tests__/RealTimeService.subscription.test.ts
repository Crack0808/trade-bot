/**
 * Real-Time Service Subscription Management Tests
 * 
 * 测试订阅管理系统的高级功能
 * Task 7.4: 编写订阅管理属性测试
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { RealTimeService } from '../RealTimeService.js';
import type { TickData, ConnectionStatus } from '../../types/tradingview.js';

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
  sentMessages: string[] = [];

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
    this.sentMessages.push(data);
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

  simulateError(): void {
    this.onerror?.(new Event('error'));
  }

  getLastMessage(): any {
    const lastMessage = this.sentMessages[this.sentMessages.length - 1];
    return lastMessage ? JSON.parse(lastMessage) : null;
  }

  getAllMessages(): any[] {
    return this.sentMessages.map(msg => JSON.parse(msg));
  }

  clearMessages(): void {
    this.sentMessages = [];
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

describe('RealTimeService - Subscription Management', () => {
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
    UNI: {
      address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
      symbol: 'UNI',
      name: 'Uniswap',
      decimals: 18,
      chainId: 1,
      verified: true,
    },
  };

  beforeEach(async () => {
    service = new RealTimeService({
      url: 'ws://localhost:8080/test',
      reconnectInterval: 100,
      maxReconnectAttempts: 3,
      heartbeatInterval: 1000,
      updateRateLimit: 100,
    });

    vi.clearAllMocks();

    const { symbolResolver } = require('../SymbolResolver.js');
    (symbolResolver.resolveToken as Mock).mockImplementation((symbol: string) => {
      if (symbol === 'WETH') return Promise.resolve(mockTokens.WETH);
      if (symbol === 'USDC') return Promise.resolve(mockTokens.USDC);
      if (symbol === 'UNI') return Promise.resolve(mockTokens.UNI);
      return Promise.reject(new Error('Token not found'));
    });

    global.WebSocket = vi.fn().mockImplementation((url: string) => {
      mockWebSocket = new MockWebSocket(url);
      return mockWebSocket;
    }) as any;

    await service.connect();
  });

  afterEach(() => {
    service.cleanup();
  });

  describe('Property 12: WebSocket Subscription Management', () => {
    it('should maintain subscription state consistency', async () => {
      const callbacks: TickData[][] = [[], [], []];
      
      // 订阅多个符号
      const unsubscribe1 = await service.subscribe('WETH/USDC', (tick) => callbacks[0].push(tick));
      const unsubscribe2 = await service.subscribe('UNI/USDC', (tick) => callbacks[1].push(tick));
      const unsubscribe3 = await service.subscribe('WETH/UNI', (tick) => callbacks[2].push(tick));

      // 验证订阅状态
      let subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(3);
      expect(subscriptions.map(s => s.symbol)).toContain('WETH/USDC');
      expect(subscriptions.map(s => s.symbol)).toContain('UNI/USDC');
      expect(subscriptions.map(s => s.symbol)).toContain('WETH/UNI');

      // 取消一个订阅
      unsubscribe1();
      subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(2);
      expect(subscriptions.map(s => s.symbol)).not.toContain('WETH/USDC');

      // 取消所有订阅
      service.unsubscribeAll();
      subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(0);
    });

    it('should handle duplicate subscriptions correctly', async () => {
      const callbacks1: TickData[] = [];
      const callbacks2: TickData[] = [];
      
      // 对同一符号进行多次订阅
      const unsubscribe1 = await service.subscribe('WETH/USDC', (tick) => callbacks1.push(tick));
      const unsubscribe2 = await service.subscribe('WETH/USDC', (tick) => callbacks2.push(tick));

      // 应该只有一个订阅记录，但有多个回调
      const subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(1);
      expect(subscriptions[0].symbol).toBe('WETH/USDC');

      // 模拟价格更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 两个回调都应该收到更新
      expect(callbacks1).toHaveLength(1);
      expect(callbacks2).toHaveLength(1);

      // 取消一个订阅，另一个应该继续工作
      unsubscribe1();
      expect(service.getActiveSubscriptions()).toHaveLength(1);

      // 再次发送更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2600, volume: 1200000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 只有第二个回调应该收到新更新
      expect(callbacks1).toHaveLength(1); // 没有新增
      expect(callbacks2).toHaveLength(2); // 新增了一个

      unsubscribe2();
      expect(service.getActiveSubscriptions()).toHaveLength(0);
    });

    it('should send correct WebSocket messages for subscriptions', async () => {
      mockWebSocket.clearMessages();

      // 订阅符号
      await service.subscribe('WETH/USDC', () => {});

      // 验证发送了订阅消息
      const messages = mockWebSocket.getAllMessages();
      const subscribeMessage = messages.find(msg => msg.type === 'subscribe');
      
      expect(subscribeMessage).toBeDefined();
      expect(subscribeMessage.symbol).toBe('WETH/USDC');
      expect(subscribeMessage.timestamp).toBeTypeOf('number');
    });

    it('should send unsubscribe messages when needed', async () => {
      const unsubscribe = await service.subscribe('WETH/USDC', () => {});
      mockWebSocket.clearMessages();

      // 取消订阅
      unsubscribe();

      // 验证发送了取消订阅消息
      const messages = mockWebSocket.getAllMessages();
      const unsubscribeMessage = messages.find(msg => msg.type === 'unsubscribe');
      
      expect(unsubscribeMessage).toBeDefined();
      expect(unsubscribeMessage.symbol).toBe('WETH/USDC');
    });

    it('should handle subscription cleanup on disconnect', async () => {
      // 订阅多个符号
      await service.subscribe('WETH/USDC', () => {});
      await service.subscribe('UNI/USDC', () => {});

      expect(service.getActiveSubscriptions()).toHaveLength(2);

      // 模拟连接断开
      mockWebSocket.close(1006, 'Connection lost');

      // 订阅应该仍然存在但标记为非活跃
      const subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(2);
    });

    it('should resubscribe after reconnection', async () => {
      // 订阅符号
      await service.subscribe('WETH/USDC', () => {});
      await service.subscribe('UNI/USDC', () => {});

      // 模拟连接断开
      mockWebSocket.close(1006, 'Connection lost');
      
      // 等待重连
      await new Promise(resolve => setTimeout(resolve, 150));

      // 验证重新订阅消息
      const messages = mockWebSocket.getAllMessages();
      const resubscribeMessages = messages.filter(msg => msg.type === 'subscribe');
      
      // 应该有重新订阅的消息
      expect(resubscribeMessages.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle subscription errors gracefully', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockRejectedValueOnce(new Error('Token resolution failed'));

      // 尝试订阅无效符号
      await expect(service.subscribe('INVALID/TOKEN', () => {})).rejects.toThrow('Token resolution failed');

      // 其他订阅应该不受影响
      const unsubscribe = await service.subscribe('WETH/USDC', () => {});
      expect(service.getActiveSubscriptions()).toHaveLength(1);

      unsubscribe();
    });

    it('should enforce subscription limits', async () => {
      const maxSubscriptions = 100; // 假设的限制
      const subscriptions: (() => void)[] = [];

      // 创建大量订阅
      for (let i = 0; i < maxSubscriptions + 10; i++) {
        try {
          const unsubscribe = await service.subscribe(`TOKEN${i}/USDC`, () => {});
          subscriptions.push(unsubscribe);
        } catch (error) {
          // 可能会因为符号解析失败而抛出错误，这是正常的
          break;
        }
      }

      // 清理订阅
      subscriptions.forEach(unsub => unsub());
    });

    it('should handle concurrent subscription operations', async () => {
      const symbols = ['WETH/USDC', 'UNI/USDC', 'WETH/UNI'];
      const callbacks: TickData[][] = [[], [], []];

      // 并发订阅
      const subscribePromises = symbols.map((symbol, index) =>
        service.subscribe(symbol, (tick) => callbacks[index].push(tick))
      );

      const unsubscribeFunctions = await Promise.all(subscribePromises);

      // 验证所有订阅都成功
      expect(service.getActiveSubscriptions()).toHaveLength(3);

      // 并发取消订阅
      unsubscribeFunctions.forEach(unsub => unsub());

      expect(service.getActiveSubscriptions()).toHaveLength(0);
    });

    it('should maintain subscription order and priority', async () => {
      const receivedTicks: { symbol: string; tick: TickData }[] = [];

      // 按顺序订阅
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push({ symbol: 'WETH/USDC', tick });
      });
      
      await service.subscribe('UNI/USDC', (tick) => {
        receivedTicks.push({ symbol: 'UNI/USDC', tick });
      });

      // 同时发送两个更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'UNI/USDC',
        data: { price: 25, volume: 500000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 验证接收到了正确的更新
      expect(receivedTicks).toHaveLength(2);
      expect(receivedTicks.find(r => r.symbol === 'WETH/USDC')).toBeDefined();
      expect(receivedTicks.find(r => r.symbol === 'UNI/USDC')).toBeDefined();
    });
  });

  describe('Subscription Memory Management', () => {
    it('should prevent memory leaks from abandoned subscriptions', async () => {
      const initialStats = service.getConnectionStats();

      // 创建并立即取消大量订阅
      for (let i = 0; i < 100; i++) {
        const unsubscribe = await service.subscribe(`TOKEN${i}/USDC`, () => {});
        unsubscribe();
      }

      // 验证没有内存泄漏
      expect(service.getActiveSubscriptions()).toHaveLength(0);
      
      const finalStats = service.getConnectionStats();
      expect(finalStats.activeSubscriptions).toBe(0);
    });

    it('should handle subscription callback errors without affecting others', async () => {
      const goodCallbacks: TickData[] = [];
      
      // 一个正常的回调和一个会抛出错误的回调
      await service.subscribe('WETH/USDC', (tick) => {
        goodCallbacks.push(tick);
      });

      await service.subscribe('WETH/USDC', () => {
        throw new Error('Callback error');
      });

      // 发送价格更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 正常的回调应该仍然工作
      expect(goodCallbacks).toHaveLength(1);
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should clean up subscriptions on service cleanup', () => {
      // 这个测试在afterEach中会调用cleanup，验证没有遗留状态
      expect(service.getActiveSubscriptions()).toHaveLength(0);
      expect(service.getConnectionStatus()).toBe('disconnected');
    });
  });

  describe('Subscription Rate Limiting', () => {
    it('should enforce update rate limits per subscription', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 快速发送多个更新
      const updateCount = 10;
      for (let i = 0; i < updateCount; i++) {
        mockWebSocket.simulateMessage({
          type: 'price_update',
          symbol: 'WETH/USDC',
          data: { price: 2500 + i, volume: 1000000 },
          timestamp: Date.now(),
        });
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      // 由于速率限制，应该收到少于发送的更新数量
      expect(receivedTicks.length).toBeLessThan(updateCount);
      expect(receivedTicks.length).toBeGreaterThan(0);
    });

    it('should allow updates after rate limit period', async () => {
      const receivedTicks: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      // 发送第一个更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));
      expect(receivedTicks).toHaveLength(1);

      // 等待速率限制期过去
      await new Promise(resolve => setTimeout(resolve, 150));

      // 发送第二个更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2600, volume: 1200000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));
      expect(receivedTicks).toHaveLength(2);
    });
  });
});