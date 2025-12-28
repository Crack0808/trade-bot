/**
 * Real-Time Data Service
 * 
 * WebSocket实时数据推送服务，提供价格更新和连接管理
 * Requirements 3.5: WebSocket连接管理
 * Requirements 4.1: 客户端会话管理
 */

import type { 
  TickData, 
  ConnectionStatus, 
  SubscriptionInfo, 
  TickCallback, 
  PriceUpdateCallback, 
  Unsubscribe,
  TokenInfo
} from '../types/tradingview.js';
import { priceOracle } from './PriceOracle.js';
import { symbolResolver } from './SymbolResolver.js';

interface WebSocketConfig {
  url: string;
  reconnectInterval: number;
  maxReconnectAttempts: number;
  heartbeatInterval: number;
  subscriptionTimeout: number;
  updateRateLimit: number; // 最小更新间隔（毫秒）
}

interface RealTimeMessage {
  type: 'subscribe' | 'unsubscribe' | 'price_update' | 'heartbeat' | 'error';
  symbol?: string;
  data?: any;
  timestamp: number;
}

interface PriceSubscription {
  symbol: string;
  tokenIn: TokenInfo;
  tokenOut: TokenInfo;
  callbacks: Set<TickCallback>;
  lastUpdate: number;
  subscriptionId: string;
  isActive: boolean;
}

export interface IRealTimeService {
  // 连接管理
  connect(): Promise<void>;
  disconnect(): void;
  getConnectionStatus(): ConnectionStatus;
  
  // 订阅管理
  subscribe(symbol: string, callback: TickCallback): Promise<Unsubscribe>;
  unsubscribe(subscriptionId: string): void;
  unsubscribeAll(): void;
  
  // 价格更新
  subscribePriceUpdates(tokenIn: TokenInfo, tokenOut: TokenInfo, callback: PriceUpdateCallback): Unsubscribe;
  pushPriceUpdate(symbol: string, priceData: any): Promise<void>;
  pushBatchPriceUpdates(updates: any[]): Promise<void>;
  
  // 统计和监控
  getActiveSubscriptions(): SubscriptionInfo[];
  getConnectionStats(): any;
  
  // 事件监听
  onConnectionChange(callback: (status: ConnectionStatus) => void): Unsubscribe;
  onError(callback: (error: Error) => void): Unsubscribe;
}

export class RealTimeService implements IRealTimeService {
  private config: WebSocketConfig;
  private ws: WebSocket | null = null;
  private connectionStatus: ConnectionStatus = 'disconnected';
  private subscriptions = new Map<string, PriceSubscription>();
  private connectionListeners = new Set<(status: ConnectionStatus) => void>();
  private errorListeners = new Set<(error: Error) => void>();
  
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private updateTimer: NodeJS.Timeout | null = null;
  
  private lastHeartbeat = 0;
  private connectionId = '';
  private messageQueue: RealTimeMessage[] = [];

  constructor(config?: Partial<WebSocketConfig>) {
    this.config = {
      url: 'ws://localhost:8080/ws', // 默认WebSocket地址
      reconnectInterval: 5000, // 5秒重连间隔
      maxReconnectAttempts: 10,
      heartbeatInterval: 30000, // 30秒心跳
      subscriptionTimeout: 10000, // 10秒订阅超时
      updateRateLimit: 1000, // 1秒最多1次更新
      ...config,
    };

    // 生成连接ID
    this.connectionId = this.generateConnectionId();
  }

  /**
   * 建立WebSocket连接
   * Requirements 4.1: WebSocket连接管理
   */
  async connect(): Promise<void> {
    if (this.connectionStatus === 'connected' || this.connectionStatus === 'connecting') {
      return;
    }

    return new Promise((resolve, reject) => {
      try {
        this.setConnectionStatus('connecting');
        
        // 创建WebSocket连接
        this.ws = new WebSocket(this.config.url);
        
        // 设置连接超时
        const connectTimeout = setTimeout(() => {
          if (this.connectionStatus === 'connecting') {
            this.ws?.close();
            reject(new Error('Connection timeout'));
          }
        }, 10000);

        this.ws.onopen = () => {
          clearTimeout(connectTimeout);
          this.onWebSocketOpen();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.onWebSocketMessage(event);
        };

        this.ws.onclose = (event) => {
          clearTimeout(connectTimeout);
          this.onWebSocketClose(event);
        };

        this.ws.onerror = (event) => {
          clearTimeout(connectTimeout);
          this.onWebSocketError(event);
          reject(new Error('WebSocket connection failed'));
        };

      } catch (error) {
        this.setConnectionStatus('error');
        reject(error);
      }
    });
  }

  /**
   * 断开WebSocket连接
   */
  disconnect(): void {
    this.clearTimers();
    
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    
    this.setConnectionStatus('disconnected');
    this.reconnectAttempts = 0;
  }

  /**
   * 获取连接状态
   */
  getConnectionStatus(): ConnectionStatus {
    return this.connectionStatus;
  }

  /**
   * 订阅符号价格更新
   * Requirements 4.5: 交易对订阅/取消订阅
   */
  async subscribe(symbol: string, callback: TickCallback): Promise<Unsubscribe> {
    try {
      // 解析符号获取代币信息
      const { tokenIn, tokenOut } = await this.parseSymbol(symbol);
      
      // 获取或创建订阅
      let subscription = this.subscriptions.get(symbol);
      if (!subscription) {
        subscription = {
          symbol,
          tokenIn,
          tokenOut,
          callbacks: new Set(),
          lastUpdate: 0,
          subscriptionId: this.generateSubscriptionId(),
          isActive: false,
        };
        this.subscriptions.set(symbol, subscription);
      }

      // 添加回调
      subscription.callbacks.add(callback);

      // 如果连接可用，发送订阅消息
      if (this.connectionStatus === 'connected') {
        await this.sendSubscribeMessage(symbol);
        subscription.isActive = true;
      }

      // 返回取消订阅函数
      return () => {
        subscription!.callbacks.delete(callback);
        if (subscription!.callbacks.size === 0) {
          this.unsubscribe(subscription!.subscriptionId);
        }
      };

    } catch (error) {
      console.error('Failed to subscribe to symbol:', symbol, error);
      throw error;
    }
  }

  /**
   * 取消订阅
   */
  unsubscribe(subscriptionId: string): void {
    for (const [symbol, subscription] of this.subscriptions) {
      if (subscription.subscriptionId === subscriptionId) {
        // 发送取消订阅消息
        if (this.connectionStatus === 'connected' && subscription.isActive) {
          this.sendUnsubscribeMessage(symbol);
        }
        
        // 移除订阅
        this.subscriptions.delete(symbol);
        break;
      }
    }
  }

  /**
   * 取消所有订阅
   */
  unsubscribeAll(): void {
    for (const [symbol, subscription] of this.subscriptions) {
      if (this.connectionStatus === 'connected' && subscription.isActive) {
        this.sendUnsubscribeMessage(symbol);
      }
    }
    this.subscriptions.clear();
  }

  /**
   * 订阅价格更新（直接使用PriceOracle）
   * Requirements 4.2: 实时价格推送
   * Requirements 4.4: 更新频率限制（1秒最多1次）
   */
  subscribePriceUpdates(tokenIn: TokenInfo, tokenOut: TokenInfo, callback: PriceUpdateCallback): Unsubscribe {
    const symbol = `${tokenIn.symbol}/${tokenOut.symbol}`;
    let lastUpdateTime = 0;

    // 创建定时更新
    const updateInterval = setInterval(async () => {
      try {
        const now = Date.now();
        
        // 强制执行更新频率限制
        if (now - lastUpdateTime < this.config.updateRateLimit) {
          return;
        }

        const quote = await priceOracle.getPrice(tokenIn, tokenOut);
        lastUpdateTime = now;
        callback(quote);
      } catch (error) {
        console.error('Failed to get price update:', error);
      }
    }, this.config.updateRateLimit);

    // 立即获取一次价格
    priceOracle.getPrice(tokenIn, tokenOut)
      .then(quote => {
        lastUpdateTime = Date.now();
        callback(quote);
      })
      .catch(error => console.error('Initial price fetch failed:', error));

    return () => {
      clearInterval(updateInterval);
    };
  }

  /**
   * 推送实时价格更新到所有订阅者
   * Requirements 4.2: 价格更新广播机制
   */
  async pushPriceUpdate(symbol: string, priceData: {
    price: number;
    volume: number;
    change24h?: number;
    high24h?: number;
    low24h?: number;
  }): Promise<void> {
    const subscription = this.subscriptions.get(symbol);
    if (!subscription) return;

    // 检查更新频率限制
    const now = Date.now();
    if (now - subscription.lastUpdate < this.config.updateRateLimit) {
      return;
    }

    // 验证价格数据
    if (!this.validatePriceData(priceData)) {
      console.warn('Invalid price data for push update:', priceData);
      return;
    }

    const tickData: TickData = {
      symbol,
      price: priceData.price,
      volume: priceData.volume,
      timestamp: now,
      change24h: priceData.change24h || 0,
      high24h: priceData.high24h || priceData.price,
      low24h: priceData.low24h || priceData.price,
    };

    // 广播更新
    this.broadcastPriceUpdate(subscription, tickData);
  }

  /**
   * 批量推送价格更新
   * Requirements 4.2: 批量价格更新处理
   */
  async pushBatchPriceUpdates(updates: Array<{
    symbol: string;
    price: number;
    volume: number;
    change24h?: number;
    high24h?: number;
    low24h?: number;
  }>): Promise<void> {
    const now = Date.now();
    const validUpdates = updates.filter(update => {
      const subscription = this.subscriptions.get(update.symbol);
      return subscription && 
             (now - subscription.lastUpdate >= this.config.updateRateLimit) &&
             this.validatePriceData(update);
    });

    // 并行处理所有有效更新
    await Promise.all(
      validUpdates.map(update => this.pushPriceUpdate(update.symbol, update))
    );
  }

  /**
   * 获取活跃订阅
   */
  getActiveSubscriptions(): SubscriptionInfo[] {
    return Array.from(this.subscriptions.values()).map(sub => ({
      symbol: sub.symbol,
      callback: Array.from(sub.callbacks)[0], // 返回第一个回调作为代表
      subscriptionId: sub.subscriptionId,
      createdAt: Date.now() - (Date.now() - sub.lastUpdate), // 估算创建时间
    }));
  }

  /**
   * 获取连接统计
   */
  getConnectionStats() {
    return {
      connectionStatus: this.connectionStatus,
      connectionId: this.connectionId,
      activeSubscriptions: this.subscriptions.size,
      reconnectAttempts: this.reconnectAttempts,
      lastHeartbeat: this.lastHeartbeat,
      messageQueueSize: this.messageQueue.length,
      uptime: this.connectionStatus === 'connected' ? Date.now() - this.lastHeartbeat : 0,
    };
  }

  /**
   * 监听连接状态变化
   */
  onConnectionChange(callback: (status: ConnectionStatus) => void): Unsubscribe {
    this.connectionListeners.add(callback);
    return () => {
      this.connectionListeners.delete(callback);
    };
  }

  /**
   * 监听错误事件
   */
  onError(callback: (error: Error) => void): Unsubscribe {
    this.errorListeners.add(callback);
    return () => {
      this.errorListeners.delete(callback);
    };
  }

  /**
   * WebSocket连接打开处理
   */
  private onWebSocketOpen(): void {
    console.log('WebSocket connected');
    this.setConnectionStatus('connected');
    this.resetReconnectionState();
    
    // 开始心跳
    this.startHeartbeat();
    
    // 开始连接健康检查
    this.startConnectionHealthCheck();
    
    // 重新订阅所有符号
    this.resubscribeAll();
    
    // 处理消息队列
    this.processMessageQueue();
  }

  /**
   * WebSocket消息处理
   */
  private onWebSocketMessage(event: MessageEvent): void {
    try {
      const message: RealTimeMessage = JSON.parse(event.data);
      
      switch (message.type) {
        case 'price_update':
          this.handlePriceUpdate(message);
          break;
        case 'heartbeat':
          this.handleHeartbeat(message);
          break;
        case 'error':
          this.handleServerError(message);
          break;
        default:
          console.warn('Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('Failed to parse WebSocket message:', error);
    }
  }

  /**
   * WebSocket连接关闭处理
   */
  private onWebSocketClose(event: CloseEvent): void {
    console.log('WebSocket disconnected:', event.code, event.reason);
    this.setConnectionStatus('disconnected');
    this.clearTimers();
    
    // 标记所有订阅为非活跃
    for (const subscription of this.subscriptions.values()) {
      subscription.isActive = false;
    }

    // 如果不是主动断开，尝试重连
    if (event.code !== 1000 && this.reconnectAttempts < this.config.maxReconnectAttempts) {
      this.scheduleReconnect();
    }
  }

  /**
   * WebSocket错误处理
   */
  private onWebSocketError(event: Event): void {
    console.error('WebSocket error:', event);
    this.setConnectionStatus('error');
    
    const error = new Error('WebSocket connection error');
    this.notifyErrorListeners(error);
  }

  /**
   * 处理价格更新消息
   * Requirements 4.2: 价格更新广播机制
   * Requirements 4.4: 数据流完整性保证
   */
  private handlePriceUpdate(message: RealTimeMessage): void {
    if (!message.symbol || !message.data) return;

    const subscription = this.subscriptions.get(message.symbol);
    if (!subscription) return;

    // 检查更新频率限制 (Requirements 4.4: 更新频率限制)
    const now = Date.now();
    if (now - subscription.lastUpdate < this.config.updateRateLimit) {
      return;
    }

    subscription.lastUpdate = now;

    // 验证价格数据完整性
    if (!this.validatePriceData(message.data)) {
      console.warn('Invalid price data received:', message.data);
      return;
    }

    // 构建TickData
    const tickData: TickData = {
      symbol: message.symbol,
      price: message.data.price || 0,
      volume: message.data.volume || 0,
      timestamp: message.timestamp,
      change24h: message.data.change24h || 0,
      high24h: message.data.high24h || 0,
      low24h: message.data.low24h || 0,
    };

    // 广播给所有回调 (Requirements 4.2: 价格更新广播机制)
    this.broadcastPriceUpdate(subscription, tickData);
  }

  /**
   * 验证价格数据完整性
   */
  private validatePriceData(data: any): boolean {
    // 基本数据验证
    if (typeof data.price !== 'number' || data.price < 0) {
      return false;
    }
    
    if (typeof data.volume !== 'number' || data.volume < 0) {
      return false;
    }

    // 检查价格合理性（避免异常值）
    if (data.price === 0 || !isFinite(data.price)) {
      return false;
    }

    // 检查24小时数据一致性
    if (data.high24h && data.low24h && data.high24h < data.low24h) {
      return false;
    }

    return true;
  }

  /**
   * 广播价格更新给所有订阅者
   */
  private broadcastPriceUpdate(subscription: PriceSubscription, tickData: TickData): void {
    const failedCallbacks: TickCallback[] = [];

    // 通知所有回调
    for (const callback of subscription.callbacks) {
      try {
        callback(tickData);
      } catch (error) {
        console.error('Error in tick callback:', error);
        failedCallbacks.push(callback);
      }
    }

    // 移除失败的回调以防止重复错误
    for (const failedCallback of failedCallbacks) {
      subscription.callbacks.delete(failedCallback);
    }

    // 如果没有有效回调了，清理订阅
    if (subscription.callbacks.size === 0) {
      this.unsubscribe(subscription.subscriptionId);
    }
  }

  /**
   * 处理心跳消息
   */
  private handleHeartbeat(message: RealTimeMessage): void {
    this.lastHeartbeat = Date.now();
  }

  /**
   * 处理服务器错误
   */
  private handleServerError(message: RealTimeMessage): void {
    const error = new Error(message.data?.message || 'Server error');
    this.notifyErrorListeners(error);
  }

  /**
   * 发送订阅消息
   */
  private async sendSubscribeMessage(symbol: string): Promise<void> {
    const message: RealTimeMessage = {
      type: 'subscribe',
      symbol,
      timestamp: Date.now(),
    };

    this.sendMessage(message);
  }

  /**
   * 发送取消订阅消息
   */
  private sendUnsubscribeMessage(symbol: string): void {
    const message: RealTimeMessage = {
      type: 'unsubscribe',
      symbol,
      timestamp: Date.now(),
    };

    this.sendMessage(message);
  }

  /**
   * 发送WebSocket消息
   */
  private sendMessage(message: RealTimeMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      // 连接不可用时，加入消息队列
      this.messageQueue.push(message);
    }
  }

  /**
   * 处理消息队列
   */
  private processMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message) {
        this.sendMessage(message);
      }
    }
  }

  /**
   * 重新订阅所有符号
   */
  private resubscribeAll(): void {
    for (const [symbol, subscription] of this.subscriptions) {
      if (subscription.callbacks.size > 0) {
        this.sendSubscribeMessage(symbol);
        subscription.isActive = true;
      }
    }
  }

  /**
   * 开始心跳
   */
  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      const message: RealTimeMessage = {
        type: 'heartbeat',
        timestamp: Date.now(),
      };
      this.sendMessage(message);
    }, this.config.heartbeatInterval);
  }

  /**
   * 安排重连
   * Requirements 4.3: 断线检测和自动重连
   * Requirements 8.3: 指数退避重连策略
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;

    this.reconnectAttempts++;
    
    // 指数退避算法：基础间隔 * 2^(尝试次数-1)，最大30秒
    const baseInterval = this.config.reconnectInterval;
    const exponentialDelay = baseInterval * Math.pow(2, this.reconnectAttempts - 1);
    const jitteredDelay = exponentialDelay + (Math.random() * 1000); // 添加随机抖动
    const delay = Math.min(jitteredDelay, 30000); // 最大30秒

    console.log(`Scheduling reconnect attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts} in ${Math.round(delay)}ms`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.attemptReconnection();
    }, delay);
  }

  /**
   * 尝试重新连接
   * Requirements 4.3: 连接恢复机制
   */
  private async attemptReconnection(): Promise<void> {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error(`Max reconnection attempts (${this.config.maxReconnectAttempts}) reached. Giving up.`);
      this.setConnectionStatus('error');
      this.notifyErrorListeners(new Error('Max reconnection attempts reached'));
      return;
    }

    try {
      console.log(`Attempting reconnection ${this.reconnectAttempts}/${this.config.maxReconnectAttempts}...`);
      await this.connect();
      console.log('Reconnection successful');
    } catch (error) {
      console.error(`Reconnection attempt ${this.reconnectAttempts} failed:`, error);
      
      // 如果还有重试机会，继续尝试
      if (this.reconnectAttempts < this.config.maxReconnectAttempts) {
        this.scheduleReconnect();
      } else {
        this.setConnectionStatus('error');
        this.notifyErrorListeners(new Error(`Reconnection failed after ${this.config.maxReconnectAttempts} attempts`));
      }
    }
  }

  /**
   * 检测连接健康状态
   * Requirements 4.3: 断线检测
   */
  private startConnectionHealthCheck(): void {
    // 定期检查连接状态
    const healthCheckInterval = setInterval(() => {
      if (this.connectionStatus !== 'connected') {
        clearInterval(healthCheckInterval);
        return;
      }

      const now = Date.now();
      const timeSinceLastHeartbeat = now - this.lastHeartbeat;
      
      // 如果超过2个心跳周期没有收到心跳，认为连接可能有问题
      const heartbeatTimeout = this.config.heartbeatInterval * 2;
      
      if (timeSinceLastHeartbeat > heartbeatTimeout) {
        console.warn('Connection health check failed - no heartbeat received');
        
        // 尝试发送ping消息测试连接
        this.sendPingMessage();
        
        // 如果连接真的断开了，WebSocket的onclose会被触发
      }
    }, this.config.heartbeatInterval);

    // 存储定时器以便清理
    this.healthCheckTimer = healthCheckInterval;
  }

  /**
   * 发送ping消息测试连接
   */
  private sendPingMessage(): void {
    try {
      const pingMessage: RealTimeMessage = {
        type: 'heartbeat',
        timestamp: Date.now(),
      };
      this.sendMessage(pingMessage);
    } catch (error) {
      console.error('Failed to send ping message:', error);
      // 如果发送失败，可能连接已经断开
      this.handleConnectionLoss();
    }
  }

  /**
   * 处理连接丢失
   */
  private handleConnectionLoss(): void {
    if (this.connectionStatus === 'connected') {
      console.warn('Connection loss detected');
      this.setConnectionStatus('disconnected');
      
      // 标记所有订阅为非活跃
      for (const subscription of this.subscriptions.values()) {
        subscription.isActive = false;
      }

      // 开始重连流程
      if (this.reconnectAttempts < this.config.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    }
  }

  /**
   * 重置重连状态
   */
  private resetReconnectionState(): void {
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * 设置连接状态
   */
  private setConnectionStatus(status: ConnectionStatus): void {
    if (this.connectionStatus !== status) {
      this.connectionStatus = status;
      this.notifyConnectionListeners(status);
    }
  }

  /**
   * 通知连接状态监听器
   */
  private notifyConnectionListeners(status: ConnectionStatus): void {
    for (const listener of this.connectionListeners) {
      try {
        listener(status);
      } catch (error) {
        console.error('Error in connection listener:', error);
      }
    }
  }

  /**
   * 通知错误监听器
   */
  private notifyErrorListeners(error: Error): void {
    for (const listener of this.errorListeners) {
      try {
        listener(error);
      } catch (err) {
        console.error('Error in error listener:', err);
      }
    }
  }

  /**
   * 清理定时器
   */
  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
    
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
  }

  /**
   * 解析符号获取代币信息
   */
  private async parseSymbol(symbol: string): Promise<{ tokenIn: TokenInfo; tokenOut: TokenInfo }> {
    const [baseSymbol, quoteSymbol] = symbol.split('/');
    if (!baseSymbol || !quoteSymbol) {
      throw new Error(`Invalid symbol format: ${symbol}`);
    }

    const [tokenIn, tokenOut] = await Promise.all([
      symbolResolver.resolveToken(baseSymbol, 1), // 默认以太坊
      symbolResolver.resolveToken(quoteSymbol, 1),
    ]);

    return { tokenIn, tokenOut };
  }

  /**
   * 生成连接ID
   */
  private generateConnectionId(): string {
    return `conn_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * 生成订阅ID
   */
  private generateSubscriptionId(): string {
    return `sub_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * 清理资源
   */
  public cleanup(): void {
    this.disconnect();
    this.subscriptions.clear();
    this.connectionListeners.clear();
    this.errorListeners.clear();
    this.messageQueue = [];
  }
}

// 导出单例实例
export const realTimeService = new RealTimeService();

// 页面卸载时清理
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    realTimeService.cleanup();
  });
}