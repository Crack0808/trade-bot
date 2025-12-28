/**
 * Admin Routes - 管理员后台路由
 */

import { Router } from 'express';
import { getAdminService } from '../services/AdminService.js';
import type { UserListQuery, BatchExecuteRequest } from '../types/admin.js';

export const adminRouter = Router();

// ============ 用户管理 ============

// 获取用户列表
adminRouter.get('/users', async (req, res, next) => {
  try {
    const query: UserListQuery = {
      page: req.query.page ? parseInt(req.query.page as string) : 1,
      pageSize: req.query.pageSize ? parseInt(req.query.pageSize as string) : 20,
      chainId: req.query.chainId ? parseInt(req.query.chainId as string) : undefined,
      isAuthorized: req.query.isAuthorized === 'true' ? true : req.query.isAuthorized === 'false' ? false : undefined,
      sortBy: req.query.sortBy as UserListQuery['sortBy'],
      sortOrder: req.query.sortOrder as UserListQuery['sortOrder'],
    };

    const adminService = getAdminService();
    const result = await adminService.getUserList(query);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// 获取单个用户信息
adminRouter.get('/users/:address', async (req, res, next) => {
  try {
    const { address } = req.params;
    const adminService = getAdminService();
    const user = await adminService.getUser(address);

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// 更新用户信息 (用于同步链上数据)
adminRouter.put('/users/:address', async (req, res, next) => {
  try {
    const { address } = req.params;
    const adminService = getAdminService();
    const user = await adminService.upsertUser({
      walletAddress: address,
      ...req.body,
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// 获取用户跟单状态
adminRouter.get('/users/:address/copy-trading', async (req, res, next) => {
  try {
    const { address } = req.params;
    const adminService = getAdminService();
    const status = await adminService.getUserCopyTradingStatus(address);

    if (!status) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json(status);
  } catch (error) {
    next(error);
  }
});

// 用户心跳
adminRouter.post('/users/:address/heartbeat', async (req, res, next) => {
  try {
    const { address } = req.params;
    const adminService = getAdminService();
    const success = await adminService.heartbeat(address);

    if (!success) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// 用户离线
adminRouter.post('/users/:address/offline', async (req, res, next) => {
  try {
    const { address } = req.params;
    const adminService = getAdminService();
    await adminService.setOffline(address);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// 管理员代客交易
adminRouter.post('/users/:address/trade', async (req, res, next) => {
  try {
    const { address } = req.params;
    const { tokenIn, tokenOut, amountIn, chainId, type } = req.body;

    if (!tokenIn || !tokenOut || !amountIn || !chainId || !type) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const adminService = getAdminService();
    // 由于 OrderResult 包含 BigInt，需要处理序列化
    const result = await adminService.executeTrade(address, {
      tokenIn,
      tokenOut,
      amountIn,
      chainId,
      type,
    });

    // BigInt 序列化处理
    const serializedResult = JSON.parse(JSON.stringify(result, (_, value) =>
      typeof value === 'bigint' ? value.toString() : value
    ));

    res.json(serializedResult);
  } catch (error) {
    next(error);
  }
});

// ============ 策略管理 ============

// 获取管理员策略列表
adminRouter.get('/strategies', async (_req, res, next) => {
  try {
    const adminService = getAdminService();
    const strategies = await adminService.getAdminStrategies();
    res.json(strategies);
  } catch (error) {
    next(error);
  }
});

// 创建管理员策略
adminRouter.post('/strategies', async (req, res, next) => {
  try {
    const { name, type, tokenAddress, baseTokenAddress, chainId, config } = req.body;

    if (!name || !type || !tokenAddress || !baseTokenAddress || !chainId) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const adminService = getAdminService();
    const strategy = await adminService.createAdminStrategy({
      name,
      type,
      tokenAddress,
      baseTokenAddress,
      chainId,
      config: config || {},
      status: 'draft',
    });

    res.status(201).json(strategy);
  } catch (error) {
    next(error);
  }
});

// 获取单个策略
adminRouter.get('/strategies/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminService = getAdminService();
    const strategy = await adminService.getAdminStrategy(id);

    if (!strategy) {
      res.status(404).json({ error: 'Strategy not found' });
      return;
    }

    res.json(strategy);
  } catch (error) {
    next(error);
  }
});

// 更新策略
adminRouter.put('/strategies/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminService = getAdminService();
    const strategy = await adminService.updateAdminStrategy(id, req.body);

    if (!strategy) {
      res.status(404).json({ error: 'Strategy not found' });
      return;
    }

    res.json(strategy);
  } catch (error) {
    next(error);
  }
});

// 删除策略
adminRouter.delete('/strategies/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminService = getAdminService();
    const deleted = await adminService.deleteAdminStrategy(id);

    if (!deleted) {
      res.status(404).json({ error: 'Strategy not found' });
      return;
    }

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// ============ 跟单执行 ============

// 批量执行策略
adminRouter.post('/strategies/:id/execute', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { userAddresses = [] } = req.body as Partial<BatchExecuteRequest>;

    const adminService = getAdminService();
    const result = await adminService.batchExecuteStrategy({
      strategyId: id,
      userAddresses,
    });

    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'Strategy not found') {
      res.status(404).json({ error: error.message });
      return;
    }
    next(error);
  }
});

// 获取执行历史
adminRouter.get('/executions', async (req, res, next) => {
  try {
    const { strategyId, userAddress } = req.query;
    const adminService = getAdminService();
    const executions = await adminService.getExecutionHistory(
      strategyId as string | undefined,
      userAddress as string | undefined
    );

    res.json(executions);
  } catch (error) {
    next(error);
  }
});

// ============ 统计数据 ============

// 获取统计数据
adminRouter.get('/stats', async (_req, res, next) => {
  try {
    const adminService = getAdminService();
    const stats = await adminService.getStats();
    res.json(stats);
  } catch (error) {
    next(error);
  }
});
