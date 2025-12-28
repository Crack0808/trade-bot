/**
 * Admin API Service - 管理员后台 API 服务
 */

import type {
  UserInfo,
  UserCopyTradingStatus,
  AdminStrategy,
  CopyTradeExecution,
  UserListResponse,
  BatchExecuteResponse,
  AdminStats,
} from '../types/admin';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/api/admin${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

// ============ 用户管理 ============

export async function getUserList(params?: {
  page?: number;
  pageSize?: number;
  chainId?: number;
  isAuthorized?: boolean;
  sortBy?: 'balance' | 'allowance' | 'lastActiveAt';
  sortOrder?: 'asc' | 'desc';
}): Promise<UserListResponse> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.pageSize) searchParams.set('pageSize', params.pageSize.toString());
  if (params?.chainId) searchParams.set('chainId', params.chainId.toString());
  if (params?.isAuthorized !== undefined) searchParams.set('isAuthorized', params.isAuthorized.toString());
  if (params?.sortBy) searchParams.set('sortBy', params.sortBy);
  if (params?.sortOrder) searchParams.set('sortOrder', params.sortOrder);

  const query = searchParams.toString();
  return fetchApi<UserListResponse>(`/users${query ? `?${query}` : ''}`);
}

export async function getUser(address: string): Promise<UserInfo> {
  return fetchApi<UserInfo>(`/users/${address}`);
}

export async function updateUser(address: string, data: Partial<UserInfo>): Promise<UserInfo> {
  return fetchApi<UserInfo>(`/users/${address}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function getUserCopyTradingStatus(address: string): Promise<UserCopyTradingStatus> {
  return fetchApi<UserCopyTradingStatus>(`/users/${address}/copy-trading`);
}

export async function sendHeartbeat(address: string): Promise<void> {
  return fetchApi<void>(`/users/${address}/heartbeat`, {
    method: 'POST',
  });
}

export async function setUserOffline(address: string): Promise<void> {
  return fetchApi<void>(`/users/${address}/offline`, {
    method: 'POST',
  });
}

// ============ 策略管理 ============

export async function getAdminStrategies(): Promise<AdminStrategy[]> {
  return fetchApi<AdminStrategy[]>('/strategies');
}

export async function createAdminStrategy(data: {
  name: string;
  type: 'grid' | 'dca' | 'stop-loss';
  tokenAddress: string;
  baseTokenAddress: string;
  chainId: number;
  config?: Record<string, unknown>;
}): Promise<AdminStrategy> {
  return fetchApi<AdminStrategy>('/strategies', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getAdminStrategy(id: string): Promise<AdminStrategy> {
  return fetchApi<AdminStrategy>(`/strategies/${id}`);
}

export async function updateAdminStrategy(id: string, data: Partial<AdminStrategy>): Promise<AdminStrategy> {
  return fetchApi<AdminStrategy>(`/strategies/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteAdminStrategy(id: string): Promise<void> {
  return fetchApi<void>(`/strategies/${id}`, {
    method: 'DELETE',
  });
}

// ============ 跟单执行 ============

export async function executeStrategy(strategyId: string, userAddresses?: string[]): Promise<BatchExecuteResponse> {
  return fetchApi<BatchExecuteResponse>(`/strategies/${strategyId}/execute`, {
    method: 'POST',
    body: JSON.stringify({ userAddresses: userAddresses || [] }),
  });
}

export async function getExecutionHistory(params?: {
  strategyId?: string;
  userAddress?: string;
}): Promise<CopyTradeExecution[]> {
  const searchParams = new URLSearchParams();
  if (params?.strategyId) searchParams.set('strategyId', params.strategyId);
  if (params?.userAddress) searchParams.set('userAddress', params.userAddress);

  const query = searchParams.toString();
  return fetchApi<CopyTradeExecution[]>(`/executions${query ? `?${query}` : ''}`);
}

// 执行代客交易
export async function executeTrade(address: string, data: {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  chainId: number;
  type: 'BUY' | 'SELL';
}): Promise<any> {
  const response = await fetch(`${API_BASE}/api/admin/users/${address}/trade`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }
  return response.json();
}

// ============ 统计数据 ============

export async function getAdminStats(): Promise<AdminStats> {
  return fetchApi<AdminStats>('/stats');
}
