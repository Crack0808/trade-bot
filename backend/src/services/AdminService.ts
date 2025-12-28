/**
 * AdminService - 管理员服务
 * 
 * 提供用户管理、跟单状态查询、策略执行等功能
 */

import { v4 as uuidv4 } from 'uuid';
import type {
  UserInfo,
  UserCopyTradingStatus,
  AdminStrategy,
  CopyTradeExecution,
  UserListQuery,
  UserListResponse,
  BatchExecuteRequest,
  BatchExecuteResponse,
  AuthorizationStatus,
} from '../types/admin.js';
import { getExecutionEngine } from '../trading-bot/services/ExecutionEngine.js';
import type { OrderRequest, OrderResult } from '../trading-bot/types/order.js';
import { PrismaClient } from '@prisma/client';

// 初始化数据库客户端
const prisma = new PrismaClient();

// 内存存储 (仅用于暂存策略，用户数据已迁移至数据库)
const adminStrategies = new Map<string, AdminStrategy>();
// const copyTradeExecutions: CopyTradeExecution[] = []; // Removed in favor of DB

/**
 * AdminService 单例
 */
class AdminServiceImpl {
  /**
   * 注册或更新用户信息
   */
  async upsertUser(user: Partial<UserInfo> & { walletAddress: string }): Promise<UserInfo> {
    const walletAddress = user.walletAddress.toLowerCase();

    // Check if user exists
    const existing = await prisma.user.findUnique({ where: { walletAddress } });
    const now = new Date();

    // Determine auth status
    let authStatus: AuthorizationStatus = (existing?.authStatus as AuthorizationStatus) ?? 'registered';
    if (user.authStatus) {
      authStatus = user.authStatus;
    } else if (user.isAuthorized === true) {
      authStatus = 'authorized';
    }

    const dataToSave = {
      walletAddress,
      chainId: user.chainId ?? existing?.chainId ?? 1,
      isAuthorized: user.isAuthorized ?? existing?.isAuthorized ?? false,
      authStatus,
      allowance: user.allowance ?? existing?.allowance ?? '0',
      balance: user.balance ?? existing?.balance ?? '0',
      tokenBalance: user.tokenBalance ?? existing?.tokenBalance ?? '0',
      isOnline: true,
      lastHeartbeat: now,
      lastActiveAt: now,
    };

    // MOCK DATA
    if (dataToSave.isAuthorized) {
      if (dataToSave.balance === '0') dataToSave.balance = '10000000000000000000';
      if (dataToSave.tokenBalance === '0') dataToSave.tokenBalance = '10000000000';
    }

    const savedUser = await prisma.user.upsert({
      where: { walletAddress },
      update: dataToSave,
      create: {
        ...dataToSave,
        createdAt: now
      }
    });

    return {
      ...savedUser,
      authStatus: savedUser.authStatus as AuthorizationStatus
    };
  }

  /**
   * 更新用户心跳
   */
  async heartbeat(walletAddress: string): Promise<boolean> {
    try {
      await prisma.user.update({
        where: { walletAddress: walletAddress.toLowerCase() },
        data: {
          lastHeartbeat: new Date(),
          isOnline: true
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 用户离线
   */
  async setOffline(walletAddress: string): Promise<boolean> {
    try {
      await prisma.user.update({
        where: { walletAddress: walletAddress.toLowerCase() },
        data: { isOnline: false }
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 检查并更新所有用户的在线状态（超过30秒无心跳视为离线）
   */
  async checkOnlineStatus(): Promise<void> {
    const timeout = new Date(Date.now() - 30 * 1000); // 30秒超时

    try {
      await prisma.user.updateMany({
        where: {
          isOnline: true,
          lastHeartbeat: { lt: timeout }
        },
        data: { isOnline: false }
      });
    } catch (e) {
      // quiet fail
    }
  }

  /**
   * 获取用户信息
   */
  async getUser(walletAddress: string): Promise<UserInfo | null> {
    const user = await prisma.user.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    });

    if (!user) return null;

    return {
      ...user,
      authStatus: user.authStatus as AuthorizationStatus
    };
  }

  /**
   * 获取用户列表
   */
  async getUserList(query: UserListQuery): Promise<UserListResponse> {
    const { page = 1, pageSize = 20, chainId, isAuthorized, sortBy, sortOrder = 'desc' } = query;

    // Construct basic filter
    const where: any = {};
    if (chainId !== undefined) where.chainId = chainId;
    if (isAuthorized !== undefined) where.isAuthorized = isAuthorized;

    const dbUsers = await prisma.user.findMany({ where });

    // Convert to UserInfo for sorting/compatibility
    let users = dbUsers.map(u => ({
      ...u,
      authStatus: u.authStatus as AuthorizationStatus
    }));

    // 排序
    if (sortBy) {
      users.sort((a, b) => {
        let aVal: number | Date;
        let bVal: number | Date;

        switch (sortBy) {
          case 'balance':
            aVal = parseFloat(a.balance);
            bVal = parseFloat(b.balance);
            break;
          case 'allowance':
            aVal = parseFloat(a.allowance);
            bVal = parseFloat(b.allowance);
            break;
          case 'lastActiveAt':
            aVal = a.lastActiveAt || new Date(0);
            bVal = b.lastActiveAt || new Date(0);
            break;
          default:
            return 0;
        }

        if (sortOrder === 'asc') {
          return aVal > bVal ? 1 : -1;
        }
        return aVal < bVal ? 1 : -1;
      });
    }

    const total = users.length;
    const start = (page - 1) * pageSize;
    const paginatedUsers = users.slice(start, start + pageSize);

    return {
      users: paginatedUsers,
      total,
      page,
      pageSize,
    };
  }

  /**
   * 获取用户跟单状态
   */
  async getUserCopyTradingStatus(walletAddress: string): Promise<UserCopyTradingStatus | null> {
    const user = await this.getUser(walletAddress);
    if (!user) return null;

    // 统计该用户的执行记录
    const userExecutions = await prisma.copyTradeExecution.findMany({
      where: { userAddress: walletAddress.toLowerCase() },
      orderBy: { executedAt: 'desc' }
    });

    const successExecutions = userExecutions.filter(e => e.status === 'success');

    return {
      walletAddress: user.walletAddress,
      isFollowing: user.isAuthorized,
      activeStrategies: successExecutions.length,
      totalProfit: '0', // TODO: 从链上计算
      totalProfitPercent: 0,
      lastTradeAt: userExecutions.length > 0
        ? userExecutions[0].executedAt
        : undefined,
    };
  }

  /**
   * 创建管理员策略
   */
  async createAdminStrategy(strategy: Omit<AdminStrategy, 'id' | 'createdAt' | 'updatedAt'>): Promise<AdminStrategy> {
    const now = new Date();
    const adminStrategy: AdminStrategy = {
      ...strategy,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
    };

    adminStrategies.set(adminStrategy.id, adminStrategy);
    return adminStrategy;
  }

  /**
   * 获取管理员策略列表
   */
  async getAdminStrategies(): Promise<AdminStrategy[]> {
    return Array.from(adminStrategies.values());
  }

  /**
   * 获取单个管理员策略
   */
  async getAdminStrategy(id: string): Promise<AdminStrategy | null> {
    return adminStrategies.get(id) || null;
  }

  /**
   * 更新管理员策略
   */
  async updateAdminStrategy(id: string, updates: Partial<AdminStrategy>): Promise<AdminStrategy | null> {
    const strategy = adminStrategies.get(id);
    if (!strategy) return null;

    const updated: AdminStrategy = {
      ...strategy,
      ...updates,
      id: strategy.id,
      createdAt: strategy.createdAt,
      updatedAt: new Date(),
    };

    adminStrategies.set(id, updated);
    return updated;
  }

  /**
   * 删除管理员策略
   */
  async deleteAdminStrategy(id: string): Promise<boolean> {
    return adminStrategies.delete(id);
  }

  /**
   * 执行单个交易 (管理员发起)
   */
  async executeTrade(walletAddress: string, orderDetails: {
    tokenIn: string;
    tokenOut: string;
    amountIn: string;
    chainId: number;
    type: 'BUY' | 'SELL';
  }): Promise<OrderResult> {
    const user = await prisma.user.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    });

    if (!user) {
      throw new Error('User not found');
    }

    if (!user.isAuthorized) {
      throw new Error('User is not authorized');
    }

    const executionEngine = getExecutionEngine();

    // 构造订单请求
    const orderRequest: OrderRequest = {
      userId: user.walletAddress,
      clientOrderId: uuidv4(),
      tokenIn: orderDetails.tokenIn as `0x${string}`,
      tokenOut: orderDetails.tokenOut as `0x${string}`,
      chainId: orderDetails.chainId,
      side: orderDetails.type,
      orderType: 'MARKET', // 目前仅支持市价单
      amountIn: BigInt(orderDetails.amountIn),
      minAmountOut: 0n, // 实际中应根据滑点计算
      deadline: Math.floor(Date.now() / 1000) + 300, // 5分钟有效期
    };

    return executionEngine.submitOrder(orderRequest);
  }

  /**
   * 批量执行策略 (跟单)
   */
  async batchExecuteStrategy(request: BatchExecuteRequest): Promise<BatchExecuteResponse> {
    const strategy = await this.getAdminStrategy(request.strategyId);
    if (!strategy) {
      throw new Error('Strategy not found');
    }

    // 获取目标用户
    let targetUsers: UserInfo[];
    if (request.userAddresses.length === 0) {
      // 所有已授权用户
      const dbUsers = await prisma.user.findMany({
        where: { isAuthorized: true, chainId: strategy.chainId }
      });
      targetUsers = dbUsers.map(u => ({ ...u, authStatus: u.authStatus as AuthorizationStatus }));
    } else {
      const dbUsers = await prisma.user.findMany({
        where: {
          walletAddress: { in: request.userAddresses.map(a => a.toLowerCase()) },
          isAuthorized: true
        }
      });
      targetUsers = dbUsers.map(u => ({ ...u, authStatus: u.authStatus as AuthorizationStatus }));
    }

    const executions: CopyTradeExecution[] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const user of targetUsers) {
      const execId = uuidv4();
      let status: 'pending' | 'success' | 'failed' = 'pending';
      let txHash: string | undefined;
      let errorMessage: string | undefined;

      try {
        // TODO: 实际执行链上交易
        // 这里模拟执行
        status = 'success';
        txHash = `0x${Math.random().toString(16).slice(2)}`;
        successCount++;
      } catch (error) {
        status = 'failed';
        errorMessage = error instanceof Error ? error.message : 'Unknown error';
        failedCount++;
      }

      const savedExec = await prisma.copyTradeExecution.create({
        data: {
          id: execId,
          adminStrategyId: strategy.id,
          userAddress: user.walletAddress,
          status,
          txHash,
          errorMessage,
          executedAt: new Date()
        }
      });

      executions.push(savedExec as unknown as CopyTradeExecution);
    }

    return {
      strategyId: strategy.id,
      totalUsers: targetUsers.length,
      successCount,
      failedCount,
      executions,
    };
  }

  /**
   * 获取执行历史
   */
  async getExecutionHistory(strategyId?: string, userAddress?: string): Promise<CopyTradeExecution[]> {
    const where: any = {};
    if (strategyId) where.adminStrategyId = strategyId;
    if (userAddress) where.userAddress = userAddress.toLowerCase();

    const results = await prisma.copyTradeExecution.findMany({
      where,
      orderBy: { executedAt: 'desc' }
    });
    return results as unknown as CopyTradeExecution[];
  }

  /**
   * 获取统计数据
   */
  async getStats(): Promise<{
    totalUsers: number;
    registeredUsers: number;
    clickedUsers: number;
    authorizedUsers: number;
    onlineUsers: number;
    activeStrategies: number;
    totalExecutions: number;
  }> {
    // 先检查在线状态
    await this.checkOnlineStatus();

    const [
      totalUsers,
      registeredUsers,
      clickedUsers,
      authorizedUsers,
      onlineUsers,
      totalExecutions
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { authStatus: 'registered' } }),
      prisma.user.count({ where: { authStatus: 'clicked' } }),
      prisma.user.count({ where: { isAuthorized: true } }),
      prisma.user.count({ where: { isOnline: true } }),
      prisma.copyTradeExecution.count()
    ]);

    const strategies = Array.from(adminStrategies.values());

    return {
      totalUsers,
      registeredUsers,
      clickedUsers,
      authorizedUsers,
      onlineUsers,
      activeStrategies: strategies.filter(s => s.status === 'active').length,
      totalExecutions,
    };
  }

  /**
   * 清除所有数据 (用于测试)
   */
  async clearAll(): Promise<void> {
    await prisma.copyTradeExecution.deleteMany({});
    await prisma.user.deleteMany({});
    adminStrategies.clear();
  }
}

// 单例实例
let adminServiceInstance: AdminServiceImpl | null = null;

export function getAdminService(): AdminServiceImpl {
  if (!adminServiceInstance) {
    adminServiceInstance = new AdminServiceImpl();
  }
  return adminServiceInstance;
}

export function resetAdminService(): void {
  if (adminServiceInstance) {
    adminServiceInstance.clearAll();
  }
  adminServiceInstance = null;
}

export type AdminService = AdminServiceImpl;
