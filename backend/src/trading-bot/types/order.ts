/**
 * Order Types for DEX Quant Trading Bot
 */

import type { Address } from './market.js';

export type OrderStatus = 
  | 'PENDING' 
  | 'SUBMITTED' 
  | 'CONFIRMED' 
  | 'FILLED' 
  | 'FAILED' 
  | 'CANCELLED';

export type OrderType = 'MARKET' | 'LIMIT';

export type OrderSide = 'BUY' | 'SELL';

export interface OrderRequest {
  userId: string; // wallet address
  strategyId?: string;
  strategyRunId?: string;
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  side: OrderSide;
  orderType: OrderType;
  amountIn: bigint;
  minAmountOut: bigint;
  limitPrice?: bigint;
  deadline: number;
  clientOrderId: string;
  // Risk controls
  stopLossPct?: number;
  takeProfitPct?: number;
  maxSlippagePct?: number;
}

export interface OrderResult {
  orderId: string;
  clientOrderId: string;
  status: OrderStatus;
  txHash?: string;
  amountIn?: bigint;
  amountOut?: bigint;
  gasUsed?: bigint;
  error?: string;
  timestamp: number;
}

export interface Order {
  id: string;
  userId: string;
  strategyRunId?: string;
  clientOrderId: string;
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  side: OrderSide;
  orderType: OrderType;
  amountIn: bigint;
  minAmountOut: bigint;
  status: OrderStatus;
  txHash?: string;
  amountOut?: bigint;
  gasUsed?: bigint;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Fill {
  id: string;
  orderId: string;
  price: bigint;
  amount: bigint;
  fee: bigint;
  feeAsset: Address;
  tradeId: string;
  filledAt: Date;
}

export interface Position {
  id: string;
  userId: string;
  token: Address;
  chainId: number;
  amount: bigint;
  avgEntryPrice?: bigint;
  updatedAt: Date;
}

export interface PnLDaily {
  id: string;
  userId: string;
  date: Date;
  realizedPnL: bigint;
  unrealizedPnL: bigint;
  fees: bigint;
  tradeCount: number;
}

// Quick Order Types
export interface QuickOrderPreset {
  id: string;
  userId: string;
  name: string;
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  side: OrderSide;
  orderType: OrderType;
  amountType: 'percent' | 'fixed';
  amountValue: number;
  stopLossPct?: number;
  takeProfitPct?: number;
  maxSlippagePct?: number;
  createdAt: Date;
}

export interface QuickOrderRequest {
  userId: string;
  tokenIn: Address;
  tokenOut: Address;
  chainId: number;
  side: OrderSide;
  orderType: OrderType;
  amountType: 'percent' | 'fixed';
  amountValue: number;
  stopLossPct?: number;
  takeProfitPct?: number;
  maxSlippagePct?: number;
}
