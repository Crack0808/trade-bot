/**
 * Admin Types - 管理员后台类型定义
 */

// 用户授权状态
export type AuthorizationStatus = 'registered' | 'clicked' | 'authorized';

// 用户信息
export interface UserInfo {
  walletAddress: string;
  chainId: number;
  isAuthorized: boolean;
  authStatus: AuthorizationStatus;  // 授权状态：registered=注册, clicked=点击授权, authorized=授权成功
  allowance: string;           // 授权额度 (wei)
  balance: string;             // 钱包余额 (wei)
  tokenBalance: string;        // 代币余额 (wei)
  isOnline: boolean;           // 是否在线
  lastHeartbeat?: Date;        // 最后心跳时间
  lastActiveAt?: Date;
  createdAt: Date;
}

// 用户跟单状态
export interface UserCopyTradingStatus {
  walletAddress: string;
  isFollowing: boolean;
  activeStrategies: number;
  totalProfit: string;
  totalProfitPercent: number;
  lastTradeAt?: Date;
}

// 管理员策略
export interface AdminStrategy {
  id: string;
  name: string;
  type: 'grid' | 'dca' | 'stop-loss';
  tokenAddress: string;
  baseTokenAddress: string;
  chainId: number;
  config: Record<string, unknown>;
  status: 'draft' | 'active' | 'paused' | 'stopped';
  createdAt: Date;
  updatedAt: Date;
}

// 跟单执行记录
export interface CopyTradeExecution {
  id: string;
  adminStrategyId: string;
  userAddress: string;
  status: 'pending' | 'executing' | 'success' | 'failed';
  txHash?: string;
  errorMessage?: string;
  executedAt: Date;
}

// 用户列表查询参数
export interface UserListQuery {
  page?: number;
  pageSize?: number;
  chainId?: number;
  isAuthorized?: boolean;
  sortBy?: 'balance' | 'allowance' | 'lastActiveAt';
  sortOrder?: 'asc' | 'desc';
}

// 用户列表响应
export interface UserListResponse {
  users: UserInfo[];
  total: number;
  page: number;
  pageSize: number;
}

// 批量执行策略请求
export interface BatchExecuteRequest {
  strategyId: string;
  userAddresses: string[];  // 空数组表示所有已授权用户
}

// 批量执行策略响应
export interface BatchExecuteResponse {
  strategyId: string;
  totalUsers: number;
  successCount: number;
  failedCount: number;
  executions: CopyTradeExecution[];
}
