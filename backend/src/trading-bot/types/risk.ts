/**
 * Risk Management Types for DEX Quant Trading Bot
 */

import type { Address } from './market.js';
// OrderRequest imported for documentation purposes
import type { Position } from './order.js';

export type RiskRuleScope = 'platform' | 'user' | 'strategy';

export type RiskAction = 'reject' | 'reduce_only' | 'pause_strategy' | 'kill_switch';

export type RiskEventLevel = 'info' | 'warning' | 'critical';

export interface RiskRule {
  id: string;
  scope: RiskRuleScope;
  ownerId?: string; // userId or strategyId
  ruleKey: string;
  ruleValue: Record<string, unknown>;
  enabled: boolean;
  createdAt: Date;
}

export interface TokenAuthorization {
  token: Address;
  allowance: bigint;
  dailyLimit: bigint;
  dailyUsed: bigint;
  remainingDailyLimit: bigint;
  isRevoked: boolean;
}

export interface RiskContext {
  userId: string;
  strategyId?: string;
  strategyRunId?: string;
  currentPosition: Position | null;
  dailyPnL: bigint;
  dailyOrderCount: number;
  tokenAuthorization: TokenAuthorization;
  lastStopLossTime?: number;
  cooldownMinutes?: number;
}

export interface RiskCheckResult {
  allowed: boolean;
  action?: RiskAction;
  reason?: string;
  adjustedSize?: bigint;
  violations: RiskViolation[];
}

export interface RiskViolation {
  ruleKey: string;
  scope: RiskRuleScope;
  message: string;
  severity: RiskEventLevel;
}

export interface RiskEvent {
  id: string;
  userId: string;
  strategyRunId?: string;
  level: RiskEventLevel;
  eventType: string;
  detail: Record<string, unknown>;
  createdAt: Date;
}

// Platform-level risk configuration
export interface PlatformRiskConfig {
  blacklistedTokens: Address[];
  maxOrderFrequencyPerMinute: number;
  maintenanceMode: boolean;
}

// Strategy-level risk configuration
export interface StrategyRiskConfig {
  maxPositionPct: number;
  maxSingleTradePct: number;
  stopLossPct: number;
  takeProfitPct: number;
  dailyLossLimitPct: number;
  cooldownMinutes: number;
}

// Account-level risk configuration
export interface AccountRiskConfig {
  dailyLossLimitPct: number;
  maxDrawdownPct: number;
  maxOrdersPerDay: number;
}

// User risk status
export interface UserRiskStatus {
  userId: string;
  isKillSwitchActive: boolean;
  killSwitchReason?: string;
  killSwitchTime?: Date;
  dailyLossAmount: bigint;
  dailyOrderCount: number;
  activeStrategies: number;
  cooldownUntil?: Date;
}
