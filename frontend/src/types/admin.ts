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
  authStatus: AuthorizationStatus;  // 授权状态
  allowance: string;
  balance: string;
  tokenBalance: string;
  isOnline: boolean;           // 是否在线
  lastHeartbeat?: string;      // 最后心跳时间
  lastActiveAt?: string;
  createdAt: string;
}

// 用户跟单状态
export interface UserCopyTradingStatus {
  walletAddress: string;
  isFollowing: boolean;
  activeStrategies: number;
  totalProfit: string;
  totalProfitPercent: number;
  lastTradeAt?: string;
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
  createdAt: string;
  updatedAt: string;
}

// 跟单执行记录
export interface CopyTradeExecution {
  id: string;
  adminStrategyId: string;
  userAddress: string;
  status: 'pending' | 'executing' | 'success' | 'failed';
  txHash?: string;
  errorMessage?: string;
  executedAt: string;
}

// 用户列表响应
export interface UserListResponse {
  users: UserInfo[];
  total: number;
  page: number;
  pageSize: number;
}

// 批量执行响应
export interface BatchExecuteResponse {
  strategyId: string;
  totalUsers: number;
  successCount: number;
  failedCount: number;
  executions: CopyTradeExecution[];
}

// 统计数据
export interface AdminStats {
  totalUsers: number;
  registeredUsers: number;
  clickedUsers: number;
  authorizedUsers: number;
  onlineUsers: number;
  activeStrategies: number;
  totalExecutions: number;
}

// 链配置
export interface ChainConfig {
  id: number;
  name: string;
  symbol: string;
  usdcAddress: string;
  usdtAddress: string;
}

// 支持的链
export const SUPPORTED_CHAINS: ChainConfig[] = [
  { 
    id: 1, 
    name: 'Ethereum', 
    symbol: 'ETH', 
    usdcAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    usdtAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7'
  },
  { 
    id: 8453, 
    name: 'Base', 
    symbol: 'ETH', 
    usdcAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    usdtAddress: '0x0000000000000000000000000000000000000000' // Base 暂无官方 USDT
  },
  { 
    id: 42161, 
    name: 'Arbitrum', 
    symbol: 'ETH', 
    usdcAddress: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    usdtAddress: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9'
  },
  { 
    id: 10, 
    name: 'Optimism', 
    symbol: 'ETH', 
    usdcAddress: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
    usdtAddress: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58'
  },
  { 
    id: 137, 
    name: 'Polygon', 
    symbol: 'MATIC', 
    usdcAddress: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    usdtAddress: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F'
  },
  { 
    id: 56, 
    name: 'BNB Chain', 
    symbol: 'BNB', 
    usdcAddress: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    usdtAddress: '0x55d398326f99059fF775485246999027B3197955'
  },
];

// 用户链上资产
export interface UserChainAsset {
  chainId: number;
  chainName: string;
  ethBalance: string;
  usdcBalance: string;
  usdtBalance: string;
  usdcAllowance: string;
  usdtAllowance: string;
  isUsdcAuthorized: boolean;
  isUsdtAuthorized: boolean;
}
