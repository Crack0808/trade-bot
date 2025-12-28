/**
 * Order API Routes
 * 
 * Order management, positions, and quick order endpoints
 * Requirements: 9.1-9.7, 10.1-10.4
 */

import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import type {
  Address,
  Order,
  OrderRequest,
  Position,
  QuickOrderPreset,
  QuickOrderRequest,
} from '../types/index.js';
import {
  getExecutionEngine,
  getRiskEngine,
  getMarketDataService,
} from '../services/index.js';

const router = Router();

// In-memory storage (replace with database in production)
const orders: Map<string, Order> = new Map();
const positions: Map<string, Position> = new Map();
const quickPresets: Map<string, QuickOrderPreset> = new Map();

// Middleware to validate user authentication
const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing x-user-id header' });
    return;
  }
  (req as any).userId = userId;
  next();
};

/**
 * GET /api/orders - List user's orders
 */
router.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { status, strategyRunId, limit = '50', offset = '0' } = req.query;

    let userOrders = Array.from(orders.values())
      .filter(o => o.userId === userId);

    if (status) {
      userOrders = userOrders.filter(o => o.status === status);
    }
    if (strategyRunId) {
      userOrders = userOrders.filter(o => o.strategyRunId === strategyRunId);
    }

    // Sort by createdAt descending
    userOrders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    // Pagination
    const limitNum = Math.min(parseInt(limit as string), 100);
    const offsetNum = parseInt(offset as string);
    const paginatedOrders = userOrders.slice(offsetNum, offsetNum + limitNum);

    res.json({
      total: userOrders.length,
      limit: limitNum,
      offset: offsetNum,
      orders: paginatedOrders.map(o => ({
        ...o,
        amountIn: o.amountIn.toString(),
        minAmountOut: o.minAmountOut.toString(),
        amountOut: o.amountOut?.toString(),
        gasUsed: o.gasUsed?.toString(),
      })),
    });
  } catch (error) {
    console.error('Error listing orders:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/orders/:id - Get order by ID
 */
router.get('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const order = orders.get(id);
    if (!order) {
      res.status(404).json({ error: 'Not Found', message: 'Order not found' });
      return;
    }

    if (order.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    res.json({
      ...order,
      amountIn: order.amountIn.toString(),
      minAmountOut: order.minAmountOut.toString(),
      amountOut: order.amountOut?.toString(),
      gasUsed: order.gasUsed?.toString(),
    });
  } catch (error) {
    console.error('Error getting order:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/orders - Submit a new order
 */
router.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const {
      tokenIn,
      tokenOut,
      chainId,
      side,
      orderType,
      amountIn,
      minAmountOut,
      limitPrice,
      deadline,
      stopLossPct,
      takeProfitPct,
      maxSlippagePct,
    } = req.body;

    // Validate required fields
    if (!tokenIn || !tokenOut || !chainId || !side || !orderType || !amountIn) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields: tokenIn, tokenOut, chainId, side, orderType, amountIn',
      });
      return;
    }

    const orderRequest: OrderRequest = {
      userId,
      tokenIn: tokenIn as Address,
      tokenOut: tokenOut as Address,
      chainId,
      side,
      orderType,
      amountIn: BigInt(amountIn),
      minAmountOut: BigInt(minAmountOut || '0'),
      limitPrice: limitPrice ? BigInt(limitPrice) : undefined,
      deadline: deadline || Math.floor(Date.now() / 1000) + 300, // 5 min default
      clientOrderId: uuidv4(),
      stopLossPct,
      takeProfitPct,
      maxSlippagePct,
    };

    // Risk check
    const riskEngine = getRiskEngine();
    const riskCheck = riskEngine.validateOrder(orderRequest, {
      maxPositionPct: 30,
      maxSingleTradePct: 10,
      stopLossPct: orderRequest.stopLossPct || 0,
      takeProfitPct: orderRequest.takeProfitPct || 0,
      dailyLossLimitPct: 5,
      cooldownMinutes: 0,
    }, {
      userId,
      currentPosition: null,
      dailyPnL: 0n,
      dailyOrderCount: Array.from(orders.values())
        .filter(o => o.userId === userId && isToday(o.createdAt))
        .length,
      tokenAuthorization: {
        token: tokenIn as Address,
        allowance: BigInt('1000000000000000000000000'), // Mock allowance
        dailyLimit: BigInt('1000000000000000000000'), // Mock daily limit
        dailyUsed: BigInt('0'),
        remainingDailyLimit: BigInt('1000000000000000000000'),
        isRevoked: false,
      },
    });

    if (!riskCheck.allowed) {
      res.status(400).json({
        error: 'Risk Check Failed',
        message: riskCheck.reason,
        action: riskCheck.action,
        violations: riskCheck.violations,
      });
      return;
    }

    // Submit order
    const executionEngine = getExecutionEngine();
    const result = await executionEngine.submitOrder(orderRequest);

    // Store order
    const order: Order = {
      id: result.orderId,
      userId,
      clientOrderId: orderRequest.clientOrderId,
      tokenIn: orderRequest.tokenIn,
      tokenOut: orderRequest.tokenOut,
      chainId: orderRequest.chainId,
      side: orderRequest.side,
      orderType: orderRequest.orderType,
      amountIn: orderRequest.amountIn,
      minAmountOut: orderRequest.minAmountOut,
      status: result.status,
      txHash: result.txHash,
      amountOut: result.amountOut,
      errorMessage: result.error,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    orders.set(order.id, order);

    res.status(201).json({
      ...order,
      amountIn: order.amountIn.toString(),
      minAmountOut: order.minAmountOut.toString(),
      amountOut: order.amountOut?.toString(),
    });
  } catch (error) {
    console.error('Error submitting order:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/orders/:id/cancel - Cancel an order
 */
router.post('/:id/cancel', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const order = orders.get(id);
    if (!order) {
      res.status(404).json({ error: 'Not Found', message: 'Order not found' });
      return;
    }

    if (order.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    // Can only cancel pending or submitted orders
    if (order.status !== 'PENDING' && order.status !== 'SUBMITTED') {
      res.status(400).json({
        error: 'Bad Request',
        message: `Cannot cancel order with status ${order.status}`,
      });
      return;
    }

    const executionEngine = getExecutionEngine();
    const cancelled = await executionEngine.cancelOrder(id);

    if (cancelled) {
      order.status = 'CANCELLED';
      order.updatedAt = new Date();
    }

    res.json({
      ...order,
      amountIn: order.amountIn.toString(),
      minAmountOut: order.minAmountOut.toString(),
      amountOut: order.amountOut?.toString(),
    });
  } catch (error) {
    console.error('Error cancelling order:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/positions - Get user's positions
 */
router.get('/positions', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { chainId } = req.query;

    let userPositions = Array.from(positions.values())
      .filter(p => p.userId === userId);

    if (chainId) {
      userPositions = userPositions.filter(p => p.chainId === parseInt(chainId as string));
    }

    // Filter out zero positions
    userPositions = userPositions.filter(p => p.amount > 0n);

    res.json(userPositions.map(p => ({
      ...p,
      amount: p.amount.toString(),
      avgEntryPrice: p.avgEntryPrice?.toString(),
    })));
  } catch (error) {
    console.error('Error listing positions:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/orders/quick - Quick order (one-click trading)
 */
router.post('/quick', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const {
      tokenIn,
      tokenOut,
      chainId,
      side,
      orderType = 'MARKET',
      amountType,
      amountValue,
      stopLossPct,
      takeProfitPct,
      maxSlippagePct = 1,
    } = req.body as QuickOrderRequest & { maxSlippagePct?: number };

    // Validate required fields
    if (!tokenIn || !tokenOut || !chainId || !side || !amountType || !amountValue) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields',
      });
      return;
    }

    // Calculate actual amount
    let amountIn: bigint;
    if (amountType === 'percent') {
      // Get user's balance (mock for now)
      const mockBalance = BigInt('1000000000000000000000'); // 1000 tokens
      amountIn = (mockBalance * BigInt(Math.floor(amountValue * 100))) / 10000n;
    } else {
      amountIn = BigInt(Math.floor(amountValue * 1e18).toString());
    }

    // Get current price for slippage calculation
    const marketDataService = getMarketDataService();
    const priceData = await marketDataService.getPrice(
      tokenIn as Address,
      tokenOut as Address,
      chainId
    );

    // Calculate min amount out with slippage
    const expectedOut = (amountIn * priceData.price) / BigInt(10 ** priceData.decimals);
    const slippageFactor = BigInt(10000 - Math.floor(maxSlippagePct * 100));
    const minAmountOut = (expectedOut * slippageFactor) / 10000n;

    const orderRequest: OrderRequest = {
      userId,
      tokenIn: tokenIn as Address,
      tokenOut: tokenOut as Address,
      chainId,
      side,
      orderType,
      amountIn,
      minAmountOut,
      deadline: Math.floor(Date.now() / 1000) + 300,
      clientOrderId: uuidv4(),
      stopLossPct,
      takeProfitPct,
      maxSlippagePct,
    };

    // Risk check
    const riskEngine = getRiskEngine();
    const riskCheck = riskEngine.validateOrder(orderRequest, {
      maxPositionPct: 30,
      maxSingleTradePct: 10,
      stopLossPct: stopLossPct || 0,
      takeProfitPct: takeProfitPct || 0,
      dailyLossLimitPct: 5,
      cooldownMinutes: 0,
    }, {
      userId,
      currentPosition: null,
      dailyPnL: 0n,
      dailyOrderCount: 0,
      tokenAuthorization: {
        token: tokenIn as Address,
        allowance: BigInt('1000000000000000000000000'),
        dailyLimit: BigInt('1000000000000000000000'),
        dailyUsed: BigInt('0'),
        remainingDailyLimit: BigInt('1000000000000000000000'),
        isRevoked: false,
      },
    });

    if (!riskCheck.allowed) {
      res.status(400).json({
        error: 'Risk Check Failed',
        message: riskCheck.reason,
      });
      return;
    }

    // Submit order
    const executionEngine = getExecutionEngine();
    const result = await executionEngine.submitOrder(orderRequest);

    // Store order
    const order: Order = {
      id: result.orderId,
      userId,
      clientOrderId: orderRequest.clientOrderId,
      tokenIn: orderRequest.tokenIn,
      tokenOut: orderRequest.tokenOut,
      chainId: orderRequest.chainId,
      side: orderRequest.side,
      orderType: orderRequest.orderType,
      amountIn: orderRequest.amountIn,
      minAmountOut: orderRequest.minAmountOut,
      status: result.status,
      txHash: result.txHash,
      amountOut: result.amountOut,
      errorMessage: result.error,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    orders.set(order.id, order);

    res.status(201).json({
      ...order,
      amountIn: order.amountIn.toString(),
      minAmountOut: order.minAmountOut.toString(),
      amountOut: order.amountOut?.toString(),
    });
  } catch (error) {
    console.error('Error submitting quick order:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/quick-presets - Get user's quick order presets
 */
router.get('/quick-presets', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;

    const userPresets = Array.from(quickPresets.values())
      .filter(p => p.userId === userId);

    res.json(userPresets);
  } catch (error) {
    console.error('Error listing presets:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/quick-presets - Create a quick order preset
 */
router.post('/quick-presets', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const {
      name,
      tokenIn,
      tokenOut,
      chainId,
      side,
      orderType = 'MARKET',
      amountType,
      amountValue,
      stopLossPct,
      takeProfitPct,
      maxSlippagePct,
    } = req.body;

    if (!name || !tokenIn || !tokenOut || !chainId || !side || !amountType || !amountValue) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields',
      });
      return;
    }

    const preset: QuickOrderPreset = {
      id: uuidv4(),
      userId,
      name,
      tokenIn: tokenIn as Address,
      tokenOut: tokenOut as Address,
      chainId,
      side,
      orderType,
      amountType,
      amountValue,
      stopLossPct,
      takeProfitPct,
      maxSlippagePct,
      createdAt: new Date(),
    };

    quickPresets.set(preset.id, preset);

    res.status(201).json(preset);
  } catch (error) {
    console.error('Error creating preset:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * DELETE /api/quick-presets/:id - Delete a preset
 */
router.delete('/quick-presets/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const preset = quickPresets.get(id);
    if (!preset) {
      res.status(404).json({ error: 'Not Found', message: 'Preset not found' });
      return;
    }

    if (preset.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    quickPresets.delete(id);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting preset:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

// Helper function
function isToday(date: Date): boolean {
  const today = new Date();
  return date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();
}

export default router;
