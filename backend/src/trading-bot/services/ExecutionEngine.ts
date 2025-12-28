/**
 * Execution Engine - Live order execution on DEX
 * 
 * Handles order submission, tracking, and retry logic
 * Integrates with TradingBotContract for on-chain execution
 * 
 * Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7
 */

import type {
  OrderRequest,
  OrderResult,
  OrderStatus,
  Order,
} from '../types/index.js';

export interface ExecutionEngineConfig {
  // Maximum retry attempts for failed orders
  maxRetries: number;
  // Base delay for exponential backoff (ms)
  baseRetryDelayMs: number;
  // Maximum delay between retries (ms)
  maxRetryDelayMs: number;
  // Order timeout (ms)
  orderTimeoutMs: number;
  // Whether to fallback to market order on limit order failure
  fallbackToMarket: boolean;
}

const DEFAULT_CONFIG: ExecutionEngineConfig = {
  maxRetries: 3,
  baseRetryDelayMs: 1000,
  maxRetryDelayMs: 30000,
  orderTimeoutMs: 60000,
  fallbackToMarket: true,
};

// Order status state machine
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['SUBMITTED', 'FAILED', 'CANCELLED'],
  SUBMITTED: ['CONFIRMED', 'FAILED', 'CANCELLED'],
  CONFIRMED: ['FILLED', 'FAILED', 'CANCELLED'],
  FILLED: [], // Terminal state
  FAILED: [], // Terminal state
  CANCELLED: [], // Terminal state
};

interface PendingOrder {
  request: OrderRequest;
  status: OrderStatus;
  retryCount: number;
  createdAt: number;
  lastAttemptAt?: number;
  txHash?: string;
  error?: string;
}

/**
 * Execution Engine - Manages order lifecycle
 */
export class ExecutionEngine {
  private config: ExecutionEngineConfig;
  private pendingOrders: Map<string, PendingOrder> = new Map();
  private orderHistory: Order[] = [];

  constructor(config: Partial<ExecutionEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Submit a new order
   */
  async submitOrder(request: OrderRequest): Promise<OrderResult> {
    const orderId = request.clientOrderId;
    
    // Check for duplicate
    if (this.pendingOrders.has(orderId)) {
      return {
        orderId,
        clientOrderId: orderId,
        status: 'FAILED',
        error: 'Duplicate order ID',
        timestamp: Date.now(),
      };
    }

    // Create pending order
    const pendingOrder: PendingOrder = {
      request,
      status: 'PENDING',
      retryCount: 0,
      createdAt: Date.now(),
    };
    this.pendingOrders.set(orderId, pendingOrder);

    // Execute order
    return this.executeOrder(pendingOrder);
  }

  /**
   * Execute order with retry logic
   */
  private async executeOrder(pendingOrder: PendingOrder): Promise<OrderResult> {
    const { request } = pendingOrder;
    const orderId = request.clientOrderId;

    while (pendingOrder.retryCount <= this.config.maxRetries) {
      try {
        pendingOrder.lastAttemptAt = Date.now();
        pendingOrder.status = 'SUBMITTED';

        // Simulate order execution (in production, this calls the smart contract)
        const result = await this.executeOnChain(request);

        if (result.status === 'FILLED') {
          pendingOrder.status = 'FILLED';
          pendingOrder.txHash = result.txHash;
          this.recordOrder(pendingOrder, result);
          this.pendingOrders.delete(orderId);
          return result;
        }

        if (result.status === 'FAILED') {
          throw new Error(result.error || 'Order execution failed');
        }

        // Order confirmed but not yet filled - wait for confirmation
        pendingOrder.status = 'CONFIRMED';
        pendingOrder.txHash = result.txHash;

        // In production, we would wait for transaction confirmation
        // For now, assume immediate fill
        pendingOrder.status = 'FILLED';
        this.recordOrder(pendingOrder, result);
        this.pendingOrders.delete(orderId);
        return result;

      } catch (error) {
        pendingOrder.retryCount++;
        pendingOrder.error = (error as Error).message;

        if (pendingOrder.retryCount > this.config.maxRetries) {
          // Max retries exceeded
          if (this.config.fallbackToMarket && request.orderType === 'LIMIT') {
            // Try market order as fallback
            const marketRequest = { ...request, orderType: 'MARKET' as const };
            return this.executeOnChain(marketRequest);
          }

          pendingOrder.status = 'FAILED';
          this.recordOrder(pendingOrder, {
            orderId,
            clientOrderId: orderId,
            status: 'FAILED',
            error: pendingOrder.error,
            timestamp: Date.now(),
          });
          this.pendingOrders.delete(orderId);

          return {
            orderId,
            clientOrderId: orderId,
            status: 'FAILED',
            error: `Max retries exceeded: ${pendingOrder.error}`,
            timestamp: Date.now(),
          };
        }

        // Exponential backoff
        const delay = Math.min(
          this.config.baseRetryDelayMs * Math.pow(2, pendingOrder.retryCount - 1),
          this.config.maxRetryDelayMs
        );
        await this.sleep(delay);
      }
    }

    // Should not reach here
    return {
      orderId,
      clientOrderId: orderId,
      status: 'FAILED',
      error: 'Unexpected execution state',
      timestamp: Date.now(),
    };
  }


  /**
   * Execute order on-chain (placeholder for actual contract interaction)
   * In production, this would call the TradingBotContract
   */
  private async executeOnChain(request: OrderRequest): Promise<OrderResult> {
    // Validate allowance before execution
    const allowanceValid = await this.checkAllowance(request);
    if (!allowanceValid) {
      return {
        orderId: request.clientOrderId,
        clientOrderId: request.clientOrderId,
        status: 'FAILED',
        error: 'Insufficient token allowance',
        timestamp: Date.now(),
      };
    }

    // In production, this would:
    // 1. Build the swap transaction
    // 2. Call TradingBotContract.executeSwap()
    // 3. Wait for transaction confirmation
    // 4. Parse the swap result

    // For now, simulate successful execution
    const txHash = `0x${Date.now().toString(16)}${'0'.repeat(40)}`;
    
    return {
      orderId: request.clientOrderId,
      clientOrderId: request.clientOrderId,
      status: 'FILLED',
      txHash,
      amountIn: request.amountIn,
      amountOut: request.minAmountOut, // In production, this comes from the actual swap
      gasUsed: BigInt(150000),
      timestamp: Date.now(),
    };
  }

  /**
   * Check if user has sufficient allowance
   */
  private async checkAllowance(_request: OrderRequest): Promise<boolean> {
    // In production, this would:
    // 1. Query the token contract for allowance
    // 2. Compare with order amount
    // 3. Return true if sufficient

    // For now, assume allowance is sufficient
    return true;
  }

  /**
   * Cancel a pending order
   */
  async cancelOrder(clientOrderId: string): Promise<OrderResult> {
    const pendingOrder = this.pendingOrders.get(clientOrderId);
    
    if (!pendingOrder) {
      return {
        orderId: clientOrderId,
        clientOrderId,
        status: 'FAILED',
        error: 'Order not found',
        timestamp: Date.now(),
      };
    }

    // Check if order can be cancelled
    if (!this.canTransition(pendingOrder.status, 'CANCELLED')) {
      return {
        orderId: clientOrderId,
        clientOrderId,
        status: 'FAILED',
        error: `Cannot cancel order in ${pendingOrder.status} status`,
        timestamp: Date.now(),
      };
    }

    // If order is on-chain, attempt to cancel
    if (pendingOrder.txHash) {
      // In production, this would attempt to cancel the on-chain order
      // For DEX swaps, this is typically not possible once submitted
    }

    pendingOrder.status = 'CANCELLED';
    this.recordOrder(pendingOrder, {
      orderId: clientOrderId,
      clientOrderId,
      status: 'CANCELLED',
      timestamp: Date.now(),
    });
    this.pendingOrders.delete(clientOrderId);

    return {
      orderId: clientOrderId,
      clientOrderId,
      status: 'CANCELLED',
      timestamp: Date.now(),
    };
  }

  /**
   * Get order status
   */
  getOrderStatus(clientOrderId: string): OrderStatus | undefined {
    const pending = this.pendingOrders.get(clientOrderId);
    if (pending) return pending.status;

    const historical = this.orderHistory.find(o => o.clientOrderId === clientOrderId);
    return historical?.status;
  }

  /**
   * Get pending orders
   */
  getPendingOrders(): PendingOrder[] {
    return Array.from(this.pendingOrders.values());
  }

  /**
   * Get order history
   */
  getOrderHistory(userId?: string): Order[] {
    if (userId) {
      return this.orderHistory.filter(o => o.userId === userId);
    }
    return [...this.orderHistory];
  }

  /**
   * Check if status transition is valid
   */
  canTransition(from: OrderStatus, to: OrderStatus): boolean {
    return VALID_TRANSITIONS[from]?.includes(to) ?? false;
  }

  /**
   * Record completed order to history
   */
  private recordOrder(pendingOrder: PendingOrder, result: OrderResult): void {
    const { request } = pendingOrder;
    
    const order: Order = {
      id: result.orderId,
      userId: request.userId,
      strategyRunId: request.strategyRunId,
      clientOrderId: request.clientOrderId,
      tokenIn: request.tokenIn,
      tokenOut: request.tokenOut,
      chainId: request.chainId,
      side: request.side,
      orderType: request.orderType,
      amountIn: request.amountIn,
      minAmountOut: request.minAmountOut,
      status: result.status,
      txHash: result.txHash,
      amountOut: result.amountOut,
      gasUsed: result.gasUsed,
      errorMessage: result.error,
      createdAt: new Date(pendingOrder.createdAt),
      updatedAt: new Date(),
    };

    this.orderHistory.push(order);
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cancel all pending orders for a user
   */
  async cancelAllOrders(userId: string): Promise<number> {
    let cancelled = 0;
    
    for (const [orderId, order] of this.pendingOrders) {
      if (order.request.userId === userId) {
        const result = await this.cancelOrder(orderId);
        if (result.status === 'CANCELLED') {
          cancelled++;
        }
      }
    }

    return cancelled;
  }

  /**
   * Get execution statistics
   */
  getStats(): ExecutionStats {
    const filled = this.orderHistory.filter(o => o.status === 'FILLED');
    const failed = this.orderHistory.filter(o => o.status === 'FAILED');
    const cancelled = this.orderHistory.filter(o => o.status === 'CANCELLED');

    return {
      totalOrders: this.orderHistory.length,
      filledOrders: filled.length,
      failedOrders: failed.length,
      cancelledOrders: cancelled.length,
      pendingOrders: this.pendingOrders.size,
      fillRate: this.orderHistory.length > 0 
        ? (filled.length / this.orderHistory.length) * 100 
        : 0,
    };
  }
}

export interface ExecutionStats {
  totalOrders: number;
  filledOrders: number;
  failedOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  fillRate: number;
}

// Singleton instance
let executionEngineInstance: ExecutionEngine | null = null;

export function getExecutionEngine(config?: Partial<ExecutionEngineConfig>): ExecutionEngine {
  if (!executionEngineInstance) {
    executionEngineInstance = new ExecutionEngine(config);
  }
  return executionEngineInstance;
}

export function resetExecutionEngine(): void {
  executionEngineInstance = null;
}
