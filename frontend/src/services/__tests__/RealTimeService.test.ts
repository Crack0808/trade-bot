/**
 * Real-Time Service Tests
 * 
 * 测试WebSocket实时数据服务的基本功能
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

  constructor(url: string) {
    this.url = url;
    // 模拟异步连接
    setTimeout(() => {
      this.readyState = MockWebSocket.OPEN;
      this.onopen?.(new Event('open'));
    }, 10);
  }

  send(data: string): void {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error('WebSocket is not open');
    }
    // 模拟发送成功
  }

  close(code?: number, reason?: string): void {
    this.readyState = MockWebSocket.CLOSED;
    const closeEvent = new CloseEvent('close', { code: code || 1000, reason: reason || '' });
    this.onclose?.(closeEvent);
  }

  // 模拟接收消息
  simulateMessage(data: any): void {
    if (this.readyState === MockWebSocket.OPEN) {
      const messageEvent = new MessageEvent('message', { data: JSON.stringify(data) });
      this.onmessage?.(messageEvent);
    }
  }

  // 模拟错误
  simulateError(): void {
    this.onerror?.(new Event('error'));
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

// 设置全局WebSocket mock
global.WebSocket = MockWebSocket as any;

describe('RealTimeService', () => {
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

  beforeEach(() => {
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
      return Promise.reject(new Error('Token not found'));
    });

    // 拦截WebSocket创建
    global.WebSocket = vi.fn().mockImplementation((url: string) => {
      mockWebSocket = new MockWebSocket(url);
      return mockWebSocket;
    }) as any;
  });

  afterEach(() => {
    service.cleanup();
  });

  describe('connection management', () => {
    it('should connect successfully', async () => {
      expect(service.getConnectionStatus()).toBe('disconnected');
      
      const connectPromise = service.connect();
      expect(service.getConnectionStatus()).toBe('connecting');
      
      await connectPromise;
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should handle connection errors', async () => {
      // 模拟连接失败
      global.WebSocket = vi.fn().mockImplementation(() => {
        const ws = new MockWebSocket('ws://localhost:8080/test');
        setTimeout(() => ws.simulateError(), 5);
        return ws;
      }) as any;

      await expect(service.connect()).rejects.toThrow('WebSocket connection failed');
      expect(service.getConnectionStatus()).toBe('error');
    });

    it('should disconnect properly', async () => {
      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');
      
      service.disconnect();
      expect(service.getConnectionStatus()).toBe('disconnected');
    });

    it('should notify connection status changes', async () => {
      const statusChanges: ConnectionStatus[] = [];
      service.onConnectionChange(status => statusChanges.push(status));

      await service.connect();
      service.disconnect();

      expect(statusChanges).toContain('connecting');
      expect(statusChanges).toContain('connected');
      expect(statusChanges).toContain('disconnected');
    });

    it('should handle reconnection attempts', async () => {
      await service.connect();
      
      // 模拟连接意外断开
      mockWebSocket.close(1006, 'Connection lost');
      
      // 等待重连尝试
      await new Promise(resolve => setTimeout(resolve, 150));
      
      const stats = service.getConnectionStats();
      expect(stats.reconnectAttempts).toBeGreaterThan(0);
    });
  });

  describe('subscription management', () => {
    beforeEach(async () => {
      await service.connect();
    });

    it('should subscribe to symbol updates', async () => {
      const tickData: TickData[] = [];
      const unsubscribe = await service.subscribe('WETH/USDC', (tick) => {
        tickData.push(tick);
      });

      expect(typeof unsubscribe).toBe('function');
      
      const subscriptions = service.getActiveSubscriptions();
      expect(subscriptions).toHaveLength(1);
      expect(subscriptions[0].symbol).toBe('WETH/USDC');
    });

    it('should handle multiple callbacks for same symbol', async () => {
      const tickData1: TickData[] = [];
      const tickData2: TickData[] = [];
      
      await service.subscribe('WETH/USDC', (tick) => tickData1.push(tick));
      await service.subscribe('WETH/USDC', (tick) => tickData2.push(tick));

      // 模拟价格更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(tickData1).toHaveLength(1);
      expect(tickData2).toHaveLength(1);
      expect(tickData1[0].price).toBe(2500);
      expect(tickData2[0].price).toBe(2500);
    });

    it('should unsubscribe correctly', async () => {
      const tickData: TickData[] = [];
      const unsubscribe = await service.subscribe('WETH/USDC', (tick) => {
        tickData.push(tick);
      });

      expect(service.getActiveSubscriptions()).toHaveLength(1);
      
      unsubscribe();
      expect(service.getActiveSubscriptions()).toHaveLength(0);
    });

    it('should unsubscribe all subscriptions', async () => {
      await service.subscribe('WETH/USDC', () => {});
      await service.subscribe('UNI/USDC', () => {});

      expect(service.getActiveSubscriptions()).toHaveLength(2);
      
      service.unsubscribeAll();
      expect(service.getActiveSubscriptions()).toHaveLength(0);
    });

    it('should handle subscription errors gracefully', async () => {
      const { symbolResolver } = require('../SymbolResolver.js');
      (symbolResolver.resolveToken as Mock).mockRejectedValue(new Error('Token not found'));

      await expect(service.subscribe('INVALID/TOKEN', () => {})).rejects.toThrow('Token not found');
    });
  });

  describe('price updates', () => {
    beforeEach(async () => {
      await service.connect();
    });

    it('should receive and process price updates', async () => {
      const tickData: TickData[] = [];
      await service.subscribe('WETH/USDC', (tick) => {
        tickData.push(tick);
      });

      // 模拟价格更新消息
      const updateData = {
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: {
          price: 2500.50,
          volume: 1500000,
          change24h: 5.2,
          high24h: 2600,
          low24h: 2400,
        },
        timestamp: Date.now(),
      };

      mockWebSocket.simulateMessage(updateData);

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(tickData).toHaveLength(1);
      expect(tickData[0]).toMatchObject({
        symbol: 'WETH/USDC',
        price: 2500.50,
        volume: 1500000,
        change24h: 5.2,
        high24h: 2600,
        low24h: 2400,
      });
    });

    it('should enforce update rate limiting', async () => {
      const tickData: TickData[] = [];
      await service.subscribe('WETH/USDC', (tick) => {
        tickData.push(tick);
      });

      // 快速发送多个更新
      for (let i = 0; i < 5; i++) {
        mockWebSocket.simulateMessage({
          type: 'price_update',
          symbol: 'WETH/USDC',
          data: { price: 2500 + i, volume: 1000000 },
          timestamp: Date.now(),
        });
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      // 由于速率限制，应该只收到第一个更新
      expect(tickData.length).toBeLessThan(5);
    });

    it('should handle malformed price update messages', async () => {
      const tickData: TickData[] = [];
      await service.subscribe('WETH/USDC', (tick) => {
        tickData.push(tick);
      });

      // 发送格式错误的消息
      mockWebSocket.simulateMessage({
        type: 'price_update',
        // 缺少symbol和data
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 不应该收到任何更新
      expect(tickData).toHaveLength(0);
    });
  });

  describe('direct price subscriptions', () => {
    it('should subscribe to direct price updates', async () => {
      const { priceOracle } = require('../PriceOracle.js');
      (priceOracle.getPrice as Mock).mockResolvedValue({
        price: BigInt('2500000000000000000000'), // 2500 * 10^18
        decimals: 18,
        timestamp: Date.now(),
        sources: [],
        confidence: 0.9,
      });

      const priceUpdates: any[] = [];
      const unsubscribe = service.subscribePriceUpdates(
        mockTokens.WETH,
        mockTokens.USDC,
        (quote) => priceUpdates.push(quote)
      );

      // 等待初始价格获取
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(priceUpdates.length).toBeGreaterThan(0);
      expect(priceUpdates[0].price).toBe(BigInt('2500000000000000000000'));

      unsubscribe();
    });

    it('should handle price oracle errors', async () => {
      const { priceOracle } = require('../PriceOracle.js');
      (priceOracle.getPrice as Mock).mockRejectedValue(new Error('Price fetch failed'));

      const priceUpdates: any[] = [];
      const unsubscribe = service.subscribePriceUpdates(
        mockTokens.WETH,
        mockTokens.USDC,
        (quote) => priceUpdates.push(quote)
      );

      // 等待错误处理
      await new Promise(resolve => setTimeout(resolve, 50));

      // 不应该收到价格更新
      expect(priceUpdates).toHaveLength(0);

      unsubscribe();
    });
  });

  describe('heartbeat and connection monitoring', () => {
    beforeEach(async () => {
      await service.connect();
    });

    it('should handle heartbeat messages', async () => {
      const initialStats = service.getConnectionStats();
      
      // 模拟心跳消息
      mockWebSocket.simulateMessage({
        type: 'heartbeat',
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      const updatedStats = service.getConnectionStats();
      expect(updatedStats.lastHeartbeat).toBeGreaterThan(initialStats.lastHeartbeat);
    });

    it('should provide connection statistics', () => {
      const stats = service.getConnectionStats();
      
      expect(stats).toHaveProperty('connectionStatus');
      expect(stats).toHaveProperty('connectionId');
      expect(stats).toHaveProperty('activeSubscriptions');
      expect(stats).toHaveProperty('reconnectAttempts');
      expect(stats).toHaveProperty('messageQueueSize');
      
      expect(typeof stats.connectionId).toBe('string');
      expect(stats.connectionId.length).toBeGreaterThan(0);
    });
  });

  describe('error handling', () => {
    it('should handle server error messages', async () => {
      await service.connect();
      
      const errors: Error[] = [];
      service.onError(error => errors.push(error));

      // 模拟服务器错误
      mockWebSocket.simulateMessage({
        type: 'error',
        data: { message: 'Server internal error' },
        timestamp: Date.now(),
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(errors).toHaveLength(1);
      expect(errors[0].message).toBe('Server internal error');
    });

    it('should handle callback errors gracefully', async () => {
      await service.connect();
      
      // 订阅一个会抛出错误的回调
      await service.subscribe('WETH/USDC', () => {
        throw new Error('Callback error');
      });

      // 模拟价格更新
      mockWebSocket.simulateMessage({
        type: 'price_update',
        symbol: 'WETH/USDC',
        data: { price: 2500, volume: 1000000 },
        timestamp: Date.now(),
      });

      // 应该不会崩溃
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(service.getConnectionStatus()).toBe('connected');
    });
  });

  describe('message queue', () => {
    it('should queue messages when disconnected', async () => {
      // 在未连接状态下订阅
      await service.subscribe('WETH/USDC', () => {});
      
      // 消息应该被加入队列
      const stats = service.getConnectionStats();
      expect(stats.messageQueueSize).toBeGreaterThan(0);
    });

    it('should process queued messages after connection', async () => {
      // 先订阅（会加入队列）
      await service.subscribe('WETH/USDC', () => {});
      
      // 然后连接
      await service.connect();
      
      // 等待消息队列处理
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // 队列应该被清空
      const stats = service.getConnectionStats();
      expect(stats.messageQueueSize).toBe(0);
    });
  });

  describe('WebSocket connection advanced tests', () => {
    it('should handle connection timeout', async () => {
      // 创建一个永远不会连接的WebSocket
      global.WebSocket = vi.fn().mockImplementation(() => {
        const ws = new MockWebSocket('ws://localhost:8080/test');
        // 不触发onopen事件，模拟连接超时
        ws.readyState = MockWebSocket.CONNECTING;
        return ws;
      }) as any;

      const service = new RealTimeService({
        url: 'ws://localhost:8080/timeout-test',
        reconnectInterval: 100,
      });

      await expect(service.connect()).rejects.toThrow('Connection timeout');
    });

    it('should handle WebSocket creation failure', async () => {
      // 模拟WebSocket构造函数抛出错误
      global.WebSocket = vi.fn().mockImplementation(() => {
        throw new Error('WebSocket creation failed');
      }) as any;

      const service = new RealTimeService();
      
      await expect(service.connect()).rejects.toThrow('WebSocket creation failed');
      expect(service.getConnectionStatus()).toBe('error');
    });

    it('should handle multiple connection attempts', async () => {
      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');
      
      // 再次连接应该立即返回
      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should handle connection during connecting state', async () => {
      const connectPromise1 = service.connect();
      const connectPromise2 = service.connect();
      
      await Promise.all([connectPromise1, connectPromise2]);
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should handle exponential backoff reconnection', async () => {
      await service.connect();
      
      // 模拟多次连接失败
      let reconnectAttempts = 0;
      global.WebSocket = vi.fn().mockImplementation(() => {
        const ws = new MockWebSocket('ws://localhost:8080/test');
        setTimeout(() => {
          reconnectAttempts++;
          ws.simulateError();
        }, 5);
        return ws;
      }) as any;
      
      // 触发连接断开
      mockWebSocket.close(1006, 'Connection lost');
      
      // 等待多次重连尝试
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const stats = service.getConnectionStats();
      expect(stats.reconnectAttempts).toBeGreaterThan(1);
    });

    it('should stop reconnection after max attempts', async () => {
      const service = new RealTimeService({
        maxReconnectAttempts: 2,
        reconnectInterval: 50,
      });
      
      await service.connect();
      
      // 模拟连接总是失败
      global.WebSocket = vi.fn().mockImplementation(() => {
        const ws = new MockWebSocket('ws://localhost:8080/test');
        setTimeout(() => ws.simulateError(), 5);
        return ws;
      }) as any;
      
      // 触发连接断开
      mockWebSocket.close(1006, 'Connection lost');
      
      // 等待重连尝试完成
      await new Promise(resolve => setTimeout(resolve, 300));
      
      const stats = service.getConnectionStats();
      expect(stats.reconnectAttempts).toBeLessThanOrEqual(2);
    });

    it('should not reconnect on normal close', async () => {
      await service.connect();
      
      const initialAttempts = service.getConnectionStats().reconnectAttempts;
      
      // 正常关闭连接
      service.disconnect();
      
      // 等待一段时间确保没有重连
      await new Promise(resolve => setTimeout(resolve, 200));
      
      const finalAttempts = service.getConnectionStats().reconnectAttempts;
      expect(finalAttempts).toBe(initialAttempts);
    });
  });

  describe('cleanup', () => {
    it('should cleanup all resources', async () => {
      await service.connect();
      await service.subscribe('WETH/USDC', () => {});
      
      expect(service.getActiveSubscriptions()).toHaveLength(1);
      expect(service.getConnectionStatus()).toBe('connected');
      
      service.cleanup();
      
      expect(service.getActiveSubscriptions()).toHaveLength(0);
      expect(service.getConnectionStatus()).toBe('disconnected');
    });
  });
});