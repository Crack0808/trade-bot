/**
 * Risk Engine - Order validation and risk management
 * 
 * Implements strategy-level, account-level, and platform-level risk controls
 * Integrates with wallet authorization system for daily limits
 * 
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6
 */

import type {
  RiskContext,
  RiskCheckResult,
  RiskViolation,
  StrategyRiskConfig,
  OrderRequest,
  Position,
} from '../types/index.js';

// Platform-level blacklisted tokens (low liquidity, scam risk)
const BLACKLISTED_TOKENS = new Set<string>([
  // Add known scam/low-liquidity tokens here
]);

export interface RiskEngineConfig {
  // Platform defaults
  defaultMaxPositionPct: number;
  defaultMaxSingleTradePct: number;
  defaultDailyLossLimitPct: number;
  defaultCooldownMinutes: number;
  // Rate limiting
  maxOrdersPerMinute: number;
  maxOrdersPerHour: number;
}

export interface AccountRiskState {
  userId: string;
  dailyPnL: bigint;
  dailyTrades: number;
  lastTradeTime: number;
  lastStopLossTime: number;
  orderTimestamps: number[];
  positions: Map<string, Position>;
}

const DEFAULT_CONFIG: RiskEngineConfig = {
  defaultMaxPositionPct: 30,
  defaultMaxSingleTradePct: 10,
  defaultDailyLossLimitPct: 5,
  defaultCooldownMinutes: 30,
  maxOrdersPerMinute: 10,
  maxOrdersPerHour: 100,
};

/**
 * Risk Engine - Validates orders against risk rules
 */
export class RiskEngine {
  private config: RiskEngineConfig;
  private accountStates: Map<string, AccountRiskState> = new Map();
  private killSwitchActive = false;
  private killSwitchReason?: string;

  constructor(config: Partial<RiskEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize account risk state
   */
  initializeAccount(userId: string): void {
    if (!this.accountStates.has(userId)) {
      this.accountStates.set(userId, {
        userId,
        dailyPnL: 0n,
        dailyTrades: 0,
        lastTradeTime: 0,
        lastStopLossTime: 0,
        orderTimestamps: [],
        positions: new Map(),
      });
    }
  }

  /**
   * Validate an order against all risk rules
   */
  validateOrder(
    order: OrderRequest,
    strategyRisk: StrategyRiskConfig,
    context: RiskContext
  ): RiskCheckResult {
    const violations: RiskViolation[] = [];

    // Check kill switch
    if (this.killSwitchActive) {
      return {
        allowed: false,
        action: 'kill_switch',
        reason: this.killSwitchReason || 'Kill switch is active',
        violations: [{
          ruleKey: 'kill_switch',
          scope: 'platform',
          message: 'Kill switch is active. All trading is halted.',
          severity: 'critical',
        }],
      };
    }

    // Platform-level checks
    this.checkPlatformRules(order, violations);

    // Account-level checks
    this.checkAccountRules(order, context, violations);

    // Strategy-level checks
    this.checkStrategyRules(order, strategyRisk, context, violations);

    // Determine action based on violations
    const criticalViolations = violations.filter(v => v.severity === 'critical');
    const warningViolations = violations.filter(v => v.severity === 'warning');

    if (criticalViolations.length > 0) {
      return {
        allowed: false,
        action: 'reject',
        reason: criticalViolations[0].message,
        violations,
      };
    }

    if (warningViolations.length > 0) {
      return {
        allowed: true,
        action: undefined,
        reason: warningViolations[0].message,
        violations,
      };
    }

    return {
      allowed: true,
      violations: [],
    };
  }


  /**
   * Platform-level risk checks
   */
  private checkPlatformRules(
    order: OrderRequest,
    violations: RiskViolation[]
  ): void {
    // Check blacklisted tokens
    const tokenIn = order.tokenIn.toLowerCase();
    const tokenOut = order.tokenOut.toLowerCase();
    
    if (BLACKLISTED_TOKENS.has(tokenIn) || BLACKLISTED_TOKENS.has(tokenOut)) {
      violations.push({
        ruleKey: 'blacklisted_token',
        scope: 'platform',
        message: 'Token is blacklisted due to low liquidity or security concerns',
        severity: 'critical',
      });
    }
  }

  /**
   * Account-level risk checks
   */
  private checkAccountRules(
    order: OrderRequest,
    context: RiskContext,
    violations: RiskViolation[]
  ): void {
    const state = this.accountStates.get(context.userId);
    if (!state) {
      this.initializeAccount(context.userId);
    }

    const accountState = this.accountStates.get(context.userId)!;
    const now = Date.now();

    // Check order frequency (rate limiting)
    const oneMinuteAgo = now - 60 * 1000;
    const oneHourAgo = now - 60 * 60 * 1000;
    
    const ordersLastMinute = accountState.orderTimestamps.filter(t => t > oneMinuteAgo).length;
    const ordersLastHour = accountState.orderTimestamps.filter(t => t > oneHourAgo).length;

    if (ordersLastMinute >= this.config.maxOrdersPerMinute) {
      violations.push({
        ruleKey: 'rate_limit_minute',
        scope: 'user',
        message: `Rate limit exceeded: ${ordersLastMinute} orders in last minute`,
        severity: 'critical',
      });
    }

    if (ordersLastHour >= this.config.maxOrdersPerHour) {
      violations.push({
        ruleKey: 'rate_limit_hour',
        scope: 'user',
        message: `Rate limit exceeded: ${ordersLastHour} orders in last hour`,
        severity: 'critical',
      });
    }

    // Check wallet daily limit (integration with authorization system)
    const auth = context.tokenAuthorization;
    if (auth) {
      // Check if token is revoked
      if (auth.isRevoked) {
        violations.push({
          ruleKey: 'token_revoked',
          scope: 'user',
          message: 'Token authorization has been revoked',
          severity: 'critical',
        });
      }

      // Check daily limit
      if (auth.dailyLimit > 0n && order.amountIn > auth.remainingDailyLimit) {
        violations.push({
          ruleKey: 'daily_limit_exceeded',
          scope: 'user',
          message: `Order exceeds remaining daily limit`,
          severity: 'critical',
        });
      }

      // Check allowance
      if (order.amountIn > auth.allowance) {
        violations.push({
          ruleKey: 'insufficient_allowance',
          scope: 'user',
          message: 'Insufficient token allowance',
          severity: 'critical',
        });
      }
    }
  }

  /**
   * Strategy-level risk checks
   */
  private checkStrategyRules(
    _order: OrderRequest,
    risk: StrategyRiskConfig,
    context: RiskContext,
    violations: RiskViolation[]
  ): void {
    const accountState = this.accountStates.get(context.userId);
    const now = Date.now();

    // Check cooldown after stop loss
    if (accountState && context.cooldownMinutes) {
      const cooldownMs = context.cooldownMinutes * 60 * 1000;
      if (now - accountState.lastStopLossTime < cooldownMs) {
        const remainingMinutes = Math.ceil((cooldownMs - (now - accountState.lastStopLossTime)) / 60000);
        violations.push({
          ruleKey: 'cooldown_active',
          scope: 'strategy',
          message: `Cooldown active after stop loss: ${remainingMinutes} minutes remaining`,
          severity: 'critical',
        });
      }
    }

    // Warn about missing stop loss
    if (!risk.stopLossPct || risk.stopLossPct <= 0) {
      violations.push({
        ruleKey: 'no_stop_loss',
        scope: 'strategy',
        message: 'No stop loss configured for this strategy',
        severity: 'warning',
      });
    }
  }


  /**
   * Record a completed trade
   */
  recordTrade(
    userId: string,
    pnl: bigint,
    wasStopLoss: boolean = false
  ): void {
    const state = this.accountStates.get(userId);
    if (!state) return;

    const now = Date.now();
    state.dailyPnL += pnl;
    state.dailyTrades++;
    state.lastTradeTime = now;
    state.orderTimestamps.push(now);

    if (wasStopLoss) {
      state.lastStopLossTime = now;
    }

    // Clean up old timestamps (keep last hour)
    const oneHourAgo = now - 60 * 60 * 1000;
    state.orderTimestamps = state.orderTimestamps.filter(t => t > oneHourAgo);
  }

  /**
   * Update position info
   */
  updatePosition(
    userId: string,
    token: string,
    position: Position | null
  ): void {
    const state = this.accountStates.get(userId);
    if (!state) return;

    if (position) {
      state.positions.set(token, position);
    } else {
      state.positions.delete(token);
    }
  }

  /**
   * Get current position for a token
   */
  getPosition(userId: string, token: string): Position | undefined {
    return this.accountStates.get(userId)?.positions.get(token);
  }

  /**
   * Trigger kill switch - halt all trading
   */
  triggerKillSwitch(reason: string): void {
    this.killSwitchActive = true;
    this.killSwitchReason = reason;
    console.error(`[RISK ENGINE] Kill switch triggered: ${reason}`);
  }

  /**
   * Deactivate kill switch
   */
  deactivateKillSwitch(): void {
    this.killSwitchActive = false;
    this.killSwitchReason = undefined;
    console.log('[RISK ENGINE] Kill switch deactivated');
  }

  /**
   * Check if kill switch is active
   */
  isKillSwitchActive(): boolean {
    return this.killSwitchActive;
  }

  /**
   * Reset daily stats (call at midnight)
   */
  resetDailyStats(userId: string): void {
    const state = this.accountStates.get(userId);
    if (state) {
      state.dailyPnL = 0n;
      state.dailyTrades = 0;
    }
  }

  /**
   * Reset all daily stats
   */
  resetAllDailyStats(): void {
    for (const state of this.accountStates.values()) {
      state.dailyPnL = 0n;
      state.dailyTrades = 0;
    }
  }

  /**
   * Get account risk state (for monitoring)
   */
  getAccountState(userId: string): AccountRiskState | undefined {
    return this.accountStates.get(userId);
  }

  /**
   * Check stop loss condition
   */
  checkStopLoss(
    entryPrice: bigint,
    currentPrice: bigint,
    side: 'BUY' | 'SELL',
    stopLossPct: number
  ): boolean {
    if (entryPrice === 0n) return false;
    
    const pctChange = Number((currentPrice - entryPrice) * 10000n / entryPrice) / 100;
    
    if (side === 'BUY') {
      // Long position: stop loss when price drops
      return pctChange <= -stopLossPct;
    } else {
      // Short position: stop loss when price rises
      return pctChange >= stopLossPct;
    }
  }

  /**
   * Check take profit condition
   */
  checkTakeProfit(
    entryPrice: bigint,
    currentPrice: bigint,
    side: 'BUY' | 'SELL',
    takeProfitPct: number
  ): boolean {
    if (entryPrice === 0n) return false;
    
    const pctChange = Number((currentPrice - entryPrice) * 10000n / entryPrice) / 100;
    
    if (side === 'BUY') {
      // Long position: take profit when price rises
      return pctChange >= takeProfitPct;
    } else {
      // Short position: take profit when price drops
      return pctChange <= -takeProfitPct;
    }
  }

  /**
   * Add token to blacklist
   */
  addToBlacklist(token: string): void {
    BLACKLISTED_TOKENS.add(token.toLowerCase());
  }

  /**
   * Remove token from blacklist
   */
  removeFromBlacklist(token: string): void {
    BLACKLISTED_TOKENS.delete(token.toLowerCase());
  }

  /**
   * Check if token is blacklisted
   */
  isBlacklisted(token: string): boolean {
    return BLACKLISTED_TOKENS.has(token.toLowerCase());
  }
}

// Singleton instance
let riskEngineInstance: RiskEngine | null = null;

export function getRiskEngine(config?: Partial<RiskEngineConfig>): RiskEngine {
  if (!riskEngineInstance) {
    riskEngineInstance = new RiskEngine(config);
  }
  return riskEngineInstance;
}

export function resetRiskEngine(): void {
  riskEngineInstance = null;
}
