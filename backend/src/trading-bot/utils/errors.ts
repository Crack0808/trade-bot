/**
 * Trading Bot Error Types and Handling
 * 
 * Unified error handling for the trading bot system
 * Requirements: 14.1, 14.2, 14.3, 14.4
 */

export enum ErrorCode {
  // Authentication errors
  INVALID_SESSION = 'INVALID_SESSION',
  UNAUTHORIZED = 'UNAUTHORIZED',
  
  // Authorization errors
  INSUFFICIENT_ALLOWANCE = 'INSUFFICIENT_ALLOWANCE',
  DAILY_LIMIT_EXCEEDED = 'DAILY_LIMIT_EXCEEDED',
  TOKEN_REVOKED = 'TOKEN_REVOKED',
  
  // Risk errors
  RISK_RULE_VIOLATION = 'RISK_RULE_VIOLATION',
  KILL_SWITCH_ACTIVE = 'KILL_SWITCH_ACTIVE',
  COOLDOWN_ACTIVE = 'COOLDOWN_ACTIVE',
  
  // Strategy errors
  INVALID_STRATEGY_CONFIG = 'INVALID_STRATEGY_CONFIG',
  STRATEGY_NOT_FOUND = 'STRATEGY_NOT_FOUND',
  INVALID_STATUS_TRANSITION = 'INVALID_STATUS_TRANSITION',
  
  // Market data errors
  INSUFFICIENT_DATA = 'INSUFFICIENT_DATA',
  PRICE_FEED_ERROR = 'PRICE_FEED_ERROR',
  NO_LIQUIDITY_POOL = 'NO_LIQUIDITY_POOL',
  
  // Execution errors
  EXECUTION_FAILED = 'EXECUTION_FAILED',
  SLIPPAGE_EXCEEDED = 'SLIPPAGE_EXCEEDED',
  DEADLINE_EXCEEDED = 'DEADLINE_EXCEEDED',
  GAS_ESTIMATION_FAILED = 'GAS_ESTIMATION_FAILED',
  
  // Connection errors
  RPC_CONNECTION_FAILED = 'RPC_CONNECTION_FAILED',
  REDIS_CONNECTION_FAILED = 'REDIS_CONNECTION_FAILED',
  DATABASE_ERROR = 'DATABASE_ERROR',
  
  // General errors
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  RATE_LIMITED = 'RATE_LIMITED',
}

export interface TradingBotErrorDetails {
  code: ErrorCode;
  message: string;
  userMessage: string;
  details?: Record<string, unknown>;
  retryable: boolean;
  retryAfterMs?: number;
}

/**
 * Custom error class for trading bot errors
 */
export class TradingBotError extends Error {
  public readonly code: ErrorCode;
  public readonly userMessage: string;
  public readonly details?: Record<string, unknown>;
  public readonly retryable: boolean;
  public readonly retryAfterMs?: number;
  public readonly statusCode: number;

  constructor(errorDetails: TradingBotErrorDetails, statusCode: number = 400) {
    super(errorDetails.message);
    this.name = 'TradingBotError';
    this.code = errorDetails.code;
    this.userMessage = errorDetails.userMessage;
    this.details = errorDetails.details;
    this.retryable = errorDetails.retryable;
    this.retryAfterMs = errorDetails.retryAfterMs;
    this.statusCode = statusCode;
  }

  toJSON() {
    return {
      error: this.code,
      message: this.userMessage,
      details: this.details,
      retryable: this.retryable,
      retryAfterMs: this.retryAfterMs,
    };
  }
}

/**
 * Error factory functions for common errors
 */
export const Errors = {
  invalidSession: () => new TradingBotError({
    code: ErrorCode.INVALID_SESSION,
    message: 'Authorization session invalid or expired',
    userMessage: '会话已过期，请重新连接钱包',
    retryable: false,
  }, 401),

  unauthorized: () => new TradingBotError({
    code: ErrorCode.UNAUTHORIZED,
    message: 'Unauthorized access',
    userMessage: '未授权访问',
    retryable: false,
  }, 401),

  insufficientAllowance: (required: string, available: string) => new TradingBotError({
    code: ErrorCode.INSUFFICIENT_ALLOWANCE,
    message: `Insufficient allowance: required ${required}, available ${available}`,
    userMessage: '代币授权额度不足，请增加授权',
    details: { required, available },
    retryable: false,
  }, 400),

  dailyLimitExceeded: (limit: string, used: string) => new TradingBotError({
    code: ErrorCode.DAILY_LIMIT_EXCEEDED,
    message: `Daily limit exceeded: limit ${limit}, used ${used}`,
    userMessage: '已超过每日交易限额',
    details: { limit, used },
    retryable: false,
  }, 400),

  tokenRevoked: () => new TradingBotError({
    code: ErrorCode.TOKEN_REVOKED,
    message: 'Token authorization has been revoked',
    userMessage: '代币授权已被撤销',
    retryable: false,
  }, 400),

  riskRuleViolation: (rule: string, reason: string) => new TradingBotError({
    code: ErrorCode.RISK_RULE_VIOLATION,
    message: `Risk rule violation: ${rule} - ${reason}`,
    userMessage: `风控规则触发: ${reason}`,
    details: { rule, reason },
    retryable: false,
  }, 400),

  killSwitchActive: (reason: string) => new TradingBotError({
    code: ErrorCode.KILL_SWITCH_ACTIVE,
    message: `Kill switch is active: ${reason}`,
    userMessage: '紧急停止已激活，所有交易暂停',
    details: { reason },
    retryable: false,
  }, 503),

  cooldownActive: (remainingMinutes: number) => new TradingBotError({
    code: ErrorCode.COOLDOWN_ACTIVE,
    message: `Cooldown active: ${remainingMinutes} minutes remaining`,
    userMessage: `冷却期中，还需等待 ${remainingMinutes} 分钟`,
    details: { remainingMinutes },
    retryable: true,
    retryAfterMs: remainingMinutes * 60 * 1000,
  }, 429),

  invalidStrategyConfig: (errors: string[]) => new TradingBotError({
    code: ErrorCode.INVALID_STRATEGY_CONFIG,
    message: `Invalid strategy configuration: ${errors.join(', ')}`,
    userMessage: '策略配置无效',
    details: { errors },
    retryable: false,
  }, 400),

  strategyNotFound: (id: string) => new TradingBotError({
    code: ErrorCode.STRATEGY_NOT_FOUND,
    message: `Strategy not found: ${id}`,
    userMessage: '策略不存在',
    details: { id },
    retryable: false,
  }, 404),

  invalidStatusTransition: (from: string, to: string, valid: string[]) => new TradingBotError({
    code: ErrorCode.INVALID_STATUS_TRANSITION,
    message: `Invalid status transition from ${from} to ${to}`,
    userMessage: `无法从 ${from} 状态切换到 ${to}`,
    details: { from, to, validTransitions: valid },
    retryable: false,
  }, 400),

  insufficientData: (required: number, available: number) => new TradingBotError({
    code: ErrorCode.INSUFFICIENT_DATA,
    message: `Insufficient data: required ${required}, available ${available}`,
    userMessage: '历史数据不足，无法计算指标',
    details: { required, available },
    retryable: true,
    retryAfterMs: 60000,
  }, 400),

  priceFeedError: (pair: string, reason: string) => new TradingBotError({
    code: ErrorCode.PRICE_FEED_ERROR,
    message: `Price feed error for ${pair}: ${reason}`,
    userMessage: '获取价格失败，请稍后重试',
    details: { pair, reason },
    retryable: true,
    retryAfterMs: 5000,
  }, 503),

  noLiquidityPool: (tokenIn: string, tokenOut: string) => new TradingBotError({
    code: ErrorCode.NO_LIQUIDITY_POOL,
    message: `No liquidity pool found for ${tokenIn}/${tokenOut}`,
    userMessage: '未找到该交易对的流动性池',
    details: { tokenIn, tokenOut },
    retryable: false,
  }, 404),

  executionFailed: (reason: string, txHash?: string) => new TradingBotError({
    code: ErrorCode.EXECUTION_FAILED,
    message: `Execution failed: ${reason}`,
    userMessage: '交易执行失败',
    details: { reason, txHash },
    retryable: true,
    retryAfterMs: 10000,
  }, 500),

  slippageExceeded: (expected: string, actual: string, maxSlippage: number) => new TradingBotError({
    code: ErrorCode.SLIPPAGE_EXCEEDED,
    message: `Slippage exceeded: expected ${expected}, actual ${actual}`,
    userMessage: '滑点超过设定值，交易已取消',
    details: { expected, actual, maxSlippage },
    retryable: true,
    retryAfterMs: 5000,
  }, 400),

  rpcConnectionFailed: (chainId: number, attempts: number) => new TradingBotError({
    code: ErrorCode.RPC_CONNECTION_FAILED,
    message: `RPC connection failed for chain ${chainId} after ${attempts} attempts`,
    userMessage: '区块链连接失败，请稍后重试',
    details: { chainId, attempts },
    retryable: true,
    retryAfterMs: 10000,
  }, 503),

  rateLimited: (retryAfterMs: number) => new TradingBotError({
    code: ErrorCode.RATE_LIMITED,
    message: 'Rate limit exceeded',
    userMessage: '请求过于频繁，请稍后重试',
    retryable: true,
    retryAfterMs,
  }, 429),

  internalError: (message: string) => new TradingBotError({
    code: ErrorCode.INTERNAL_ERROR,
    message: `Internal error: ${message}`,
    userMessage: '系统内部错误，请稍后重试',
    retryable: true,
    retryAfterMs: 5000,
  }, 500),
};

/**
 * Retry helper with exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxAttempts?: number;
    initialDelayMs?: number;
    maxDelayMs?: number;
    backoffMultiplier?: number;
    retryableErrors?: ErrorCode[];
  } = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    initialDelayMs = 1000,
    maxDelayMs = 30000,
    backoffMultiplier = 2,
    retryableErrors,
  } = options;

  let lastError: Error | undefined;
  let delay = initialDelayMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // Check if error is retryable
      if (error instanceof TradingBotError) {
        if (!error.retryable) {
          throw error;
        }
        if (retryableErrors && !retryableErrors.includes(error.code)) {
          throw error;
        }
        if (error.retryAfterMs) {
          delay = error.retryAfterMs;
        }
      }

      if (attempt < maxAttempts) {
        console.warn(`Attempt ${attempt} failed, retrying in ${delay}ms:`, error);
        await sleep(delay);
        delay = Math.min(delay * backoffMultiplier, maxDelayMs);
      }
    }
  }

  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Express error handler middleware
 */
export function errorHandler(
  err: Error,
  _req: any,
  res: any,
  _next: any
): void {
  console.error('Error:', err);

  if (err instanceof TradingBotError) {
    res.status(err.statusCode).json(err.toJSON());
    return;
  }

  // Handle unknown errors
  res.status(500).json({
    error: ErrorCode.INTERNAL_ERROR,
    message: '系统内部错误',
    retryable: true,
  });
}
