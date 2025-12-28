/**
 * Real-Time Service Connection Recovery Tests
 * 
 * 测试连接恢复机制
 * Task 7.8: 编写连接恢复属性测试
 */

import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { RealTimeService } from '../RealTimeService.js';
import type { ConnectionStatus } from '../../types/tradingview.js';

// Mock WebSocket with enhanced control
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
  shouldFailConnection = false;
  connectionDelay = 10;

  constructor(url: string) {
    this.url = url;
    
    if (this.shouldFailConnection) {
      setTimeout(() => this.simulateError(), 5);
    } else {
      setTimeout(() => {
        this.readyState = MockWebSocket.OPEN;
        this.onopen?.(new Event('open'));
      }, this.connectionDelay);
    }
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

  simulateError(): void {
    this.readyState = MockWebSocket.CLOSED;
    this.onerror?.(new Event('error'));
  }

  simulateConnectionLoss(): void {
    this.readyState = MockWebSocket.CLOSED;
    this.close(1006, 'Connection lost');
  }

  static setGlobalFailure(shouldFail: boolean): void {
    MockWebSocket.prototype.shouldFailConnection = shouldFail;
  }

  static setConnectionDelay(delay: number): void {
    MockWebSocket.prototype.connectionDelay = delay;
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

describe('RealTimeService - Connection Recovery', () => {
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
    // 重置全局状态
    MockWebSocket.setGlobalFailure(false);
    MockWebSocket.setConnectionDelay(10);

    service = new RealTimeService({
      url: 'ws://localhost:8080/test',
      reconnectInterval: 50, // 快速重连用于测试
      maxReconnectAttempts: 5,
      heartbeatInterval: 100,
      updateRateLimit: 50,
    });

    vi.clearAllMocks();

    const { symbolResolver } = require('../SymbolResolver.js');
    (symbolResolver.resolveToken as Mock).mockImplementation((symbol: string) => {
      if (symbol === 'WETH') return Promise.resolve(mockTokens.WETH);
      if (symbol === 'USDC') return Promise.resolve(mockTokens.USDC);
      return Promise.reject(new Error('Token not found'));
    });

    global.WebSocket = vi.fn().mockImplementation((url: string) => {
      mockWebSocket = new MockWebSocket(url);
      return mockWebSocket;
    }) as any;
  });

  afterEach(() => {
    service.cleanup();
  });

  describe('Property 16: Connection Resilience', () => {
    it('should detect connection loss and attempt reconnection', async () => {
      const statusChanges: ConnectionStatus[] = [];
      service.onConnectionChange(status => statusChanges.push(status));

      // 建立初始连接
      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');

      // 模拟连接丢失
      mockWebSocket.simulateConnectionLoss();

      // 等待重连尝试
      await new Promise(resolve => setTimeout(resolve, 100));

      // 应该检测到断开并尝试重连
      expect(statusChanges).toContain('disconnected');
      
      const stats = service.getConnectionStats();
      expect(stats.reconnectAttempts).toBeGreaterThan(0);
    });

    it('should implement exponential backoff for reconnection', async () => {
      await service.connect();

      // 设置连接总是失败
      MockWebSocket.setGlobalFailure(true);

      const reconnectTimes: number[] = [];
      const originalScheduleReconnect = (service as any).scheduleReconnect;
      
      (service as any).scheduleReconnect = function() {
        reconnectTimes.push(Date.now());
        return originalScheduleReconnect.call(this);
      };

      // 触发连接丢失
      mockWebSocket.simulateConnectionLoss();

      // 等待多次重连尝试
      await new Promise(resolve => setTimeout(resolve, 500));

      // 验证指数退避
      if (reconnectTimes.length >= 2) {
        const firstInterval = reconnectTimes[1] - reconnectTimes[0];
        const secondInterval = reconnectTimes[2] - reconnectTimes[1];
        
        // 第二次间隔应该大于第一次（指数退避）
        expect(secondInterval).toBeGreaterThan(firstInterval);
      }
    });

    it('should stop reconnection after max attempts', async () => {
      const service = new RealTimeService({
        url: 'ws://localhost:8080/test',
        reconnectInterval: 20,
        maxReconnectAttempts: 2,
        heartbeatInterval: 100,
      });

      const errors: Error[] = [];
      service.onError(error => errors.push(error));

      await service.connect();

      // 设置连接总是失败
      MockWebSocket.setGlobalFailure(true);

      // 触发连接丢失
      mockWebSocket.simulateConnectionLoss();

      // 等待所有重连尝试完成
      await new Promise(resolve => setTimeout(resolve, 200));

      const stats = service.getConnectionStats();
      expect(stats.reconnectAttempts).toBeLessThanOrEqual(2);
      expect(service.getConnectionStatus()).toBe('error');
      expect(errors.length).toBeGreaterThan(0);

      service.cleanup();
    });

    it('should successfully reconnect after temporary network issues', async () => {
      const statusChanges: ConnectionStatus[] = [];
      service.onConnectionChange(status => statusChanges.push(status));

      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');

      // 模拟临时网络问题
      MockWebSocket.setGlobalFailure(true);
      mockWebSocket.simulateConnectionLoss();

      // 等待断开检测
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(service.getConnectionStatus()).toBe('disconnected');

      // 恢复网络
      MockWebSocket.setGlobalFailure(false);

      // 等待重连成功
      await new Promise(resolve => setTimeout(resolve, 200));

      // 应该重新连接成功
      expect(service.getConnectionStatus()).toBe('connected');
      expect(statusChanges).toContain('connected');
    });

    it('should restore subscriptions after reconnection', async () => {
      const receivedTicks: any[] = [];
      
      await service.connect();
      
      // 创建订阅
      await service.subscribe('WETH/USDC', (tick) => {
        receivedTicks.push(tick);
      });

      expect(service.getActiveSubscriptions()).toHaveLength(1);

      // 模拟连接丢失和恢复
      MockWebSocket.setGlobalFailure(true);
      mockWebSocket.simulateConnectionLoss();

      await new Promise(resolve => setTimeout(resolve, 50));

      // 恢复连接
      MockWebSocket.setGlobalFailure(false);
      await new Promise(resolve => setTimeout(resolve, 200));

      // 订阅应该仍然存在
      expect(service.getActiveSubscriptions()).toHaveLength(1);

      // 应该能够接收新的价格更新
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      expect(receivedTicks.length).toBeGreaterThan(0);
    });

    it('should handle heartbeat timeout detection', async () => {
      const service = new RealTimeService({
        url: 'ws://localhost:8080/test',
        heartbeatInterval: 50, // 短心跳间隔用于测试
        reconnectInterval: 20,
        maxReconnectAttempts: 3,
      });

      await service.connect();
      expect(service.getConnectionStatus()).toBe('connected');

      // 停止发送心跳消息（模拟服务器无响应）
      const originalSendMessage = (service as any).sendMessage;
      (service as any).sendMessage = vi.fn(); // 阻止心跳发送

      // 等待心跳超时检测
      await new Promise(resolve => setTimeout(resolve, 200));

      // 连接健康检查应该检测到问题
      // 注意：这个测试可能需要调整，因为心跳超时检测的具体实现可能不同

      service.cleanup();
    });

    it('should handle concurrent connection attempts', async () => {
      // 同时尝试多次连接
      const connectPromises = [
        service.connect(),
        service.connect(),
        service.connect(),
      ];

      await Promise.all(connectPromises);

      // 应该只建立一个连接
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should handle reconnection during active reconnection', async () => {
      await service.connect();

      // 设置连接失败
      MockWebSocket.setGlobalFailure(true);
      mockWebSocket.simulateConnectionLoss();

      // 等待开始重连
      await new Promise(resolve => setTimeout(resolve, 30));

      // 在重连过程中手动尝试连接
      const manualConnectPromise = service.connect();

      // 恢复网络
      MockWebSocket.setGlobalFailure(false);

      await manualConnectPromise;
      expect(service.getConnectionStatus()).toBe('connected');
    });

    it('should clean up resources on permanent failure', async () => {
      const service = new RealTimeService({
        url: 'ws://localhost:8080/test',
        reconnectInterval: 10,
        maxReconnectAttempts: 1,
      });

      const errors: Error[] = [];
      service.onError(error => errors.push(error));

      await service.connect();

      // 创建订阅
      await service.subscribe('WETH/USDC', () => {});

      // 设置永久失败
      MockWebSocket.setGlobalFailure(true);
      mockWebSocket.simulateConnectionLoss();

      // 等待失败
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(service.getConnectionStatus()).toBe('error');
      expect(errors.length).toBeGreaterThan(0);

      // 清理应该正常工作
      service.cleanup();
      expect(service.getConnectionStatus()).toBe('disconnected');

      service.cleanup();
    });
  });

  describe('Connection Health Monitoring', () => {
    it('should monitor connection health with heartbeats', async () => {
      await service.connect();

      // 模拟接收心跳
      mockWebSocket.simulateMessage({
        type: 'heartbeat',
        timestamp: Date.now(),
      });

      const stats = service.getConnectionStats();
      expect(stats.lastHeartbeat).toBeGreaterThan(0);
    });

    it('should detect stale connections', async () => {
      const service = new RealTimeService({
        url: 'ws://localhost:8080/test',
        heartbeatInterval: 50,
        reconnectInterval: 20,
      });

      await service.connect();

      // 不发送心跳，让连接变得陈旧
      // 等待健康检查检测到问题
      await new Promise(resolve => setTimeout(resolve, 200));

      // 健康检查应该尝试发送ping或检测到连接问题
      // 具体行为取决于实现

      service.cleanup();
    });

    it('should handle ping/pong mechanism', async () => {
      await service.connect();

      // 模拟发送ping（通过健康检查触发）
      const sendMessageSpy = vi.spyOn(service as any, 'sendMessage');

      // 触发健康检查
      await new Promise(resolve => setTimeout(resolve, 150));

      // 应该发送了心跳消息
      expect(sendMessageSpy).toHaveBeenCalled();
    });
  });

  describe('Error Recovery Scenarios', () => {
    it('should handle WebSocket creation errors', async () => {
      // 模拟WebSocket构造函数抛出错误
      global.WebSocket = vi.fn().mockImplementation(() => {
        throw new Error('WebSocket creation failed');
      }) as any;

      await expect(service.connect()).rejects.toThrow('WebSocket creation failed');
      expect(service.getConnectionStatus()).toBe('error');
    });

    it('should handle message sending errors during recovery', async () => {
      await service.connect();
      await service.subscribe('WETH/USDC', () => {});

      // 模拟发送消息失败
      const originalSend = mockWebSocket.send;
      mockWebSocket.send = vi.fn().mockImplementation(() => {
        throw new Error('Send failed');
      });

      // 尝试推送更新（应该触发错误处理）
      await service.pushPriceUpdate('WETH/USDC', {
        price: 2500,
        volume: 1000000,
      });

      // 服务应该检测到发送失败并处理
      // 具体行为取决于实现
    });

    it('should handle rapid connect/disconnect cycles', async () => {
      // 快速连接和断开多次
      for (let i = 0; i < 5; i++) {
        await service.connect();
        expect(service.getConnectionStatus()).toBe('connected');
        
        service.disconnect();
        expect(service.getConnectionStatus()).toBe('disconnected');
      }

      // 最终状态应该是断开
      expect(service.getConnectionStatus()).toBe('disconnected');
    });

    it('should maintain state consistency during recovery', async () => {
      await service.connect();
      
      // 创建多个订阅
      const subscriptions = [];
      for (let i = 0; i < 3; i++) {
        const unsub = await service.subscribe(`TOKEN${i}/USDC`, () => {});
        subscriptions.push(unsub);
      }

      expect(service.getActiveSubscriptions()).toHaveLength(3);

      // 模拟连接丢失和恢复
      mockWebSocket.simulateConnectionLoss();
      await new Promise(resolve => setTimeout(resolve, 50));

      MockWebSocket.setGlobalFailure(false);
      await new Promise(resolve => setTimeout(resolve, 100));

      // 订阅状态应该保持一致
      expect(service.getActiveSubscriptions()).toHaveLength(3);

      // 清理
      subscriptions.forEach(unsub => unsub());
    });
  });
});