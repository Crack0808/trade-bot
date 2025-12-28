/**
 * Strategy Config Validator - Validates and serializes strategy configurations
 * 
 * Implements JSON Schema validation for strategy configs
 * Ensures configs are valid before saving or executing
 * 
 * Requirements: 4.6, 4.7, 4.8
 */

import type {
  StrategyConfig,
  Timeframe,
  IndicatorType,
} from '../types/index.js';
import { validate as validateDSL } from './DSLInterpreter.js';

export interface ConfigValidationResult {
  valid: boolean;
  errors: ConfigValidationError[];
  warnings: ConfigValidationWarning[];
}

export interface ConfigValidationError {
  path: string;
  message: string;
  suggestion?: string;
}

export interface ConfigValidationWarning {
  path: string;
  message: string;
}

// Valid values
const VALID_TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
const VALID_INDICATOR_TYPES: IndicatorType[] = ['MA', 'EMA', 'RSI', 'MACD', 'BOLL', 'ATR', 'VOLUME_MA', 'OBV'];
const VALID_SOURCES = ['open', 'high', 'low', 'close', 'volume'];
const VALID_SIZE_MODES = ['PCT_BALANCE', 'FIXED_AMOUNT', 'ALL_POSITION'];
const VALID_ORDER_TYPES = ['MARKET', 'LIMIT'];
const VALID_SIDES = ['BUY', 'SELL'];

// Symbol pattern: BASE/QUOTE (e.g., WETH/USDC)
const SYMBOL_PATTERN = /^[A-Z0-9]+\/[A-Z0-9]+$/;

/**
 * Validates a complete strategy configuration
 */
export function validateStrategyConfig(config: unknown): ConfigValidationResult {
  const errors: ConfigValidationError[] = [];
  const warnings: ConfigValidationWarning[] = [];

  if (!config || typeof config !== 'object') {
    errors.push({ path: '', message: 'Config must be an object' });
    return { valid: false, errors, warnings };
  }

  const cfg = config as Record<string, unknown>;

  // Validate required fields
  validateSymbol(cfg.symbol, errors);
  validateTimeframe(cfg.timeframe, errors);
  validateIndicators(cfg.indicators, errors, warnings);
  validateEntry(cfg.entry, errors, warnings);
  validateExits(cfg.exit, errors, warnings);
  validateRisk(cfg.risk, errors, warnings);

  return { valid: errors.length === 0, errors, warnings };
}

function validateSymbol(symbol: unknown, errors: ConfigValidationError[]): void {
  if (!symbol) {
    errors.push({ path: 'symbol', message: 'Symbol is required' });
    return;
  }
  if (typeof symbol !== 'string') {
    errors.push({ path: 'symbol', message: 'Symbol must be a string' });
    return;
  }
  if (!SYMBOL_PATTERN.test(symbol)) {
    errors.push({
      path: 'symbol',
      message: 'Symbol must be in BASE/QUOTE format (e.g., WETH/USDC)',
      suggestion: 'Use uppercase letters and numbers only',
    });
  }
}

function validateTimeframe(timeframe: unknown, errors: ConfigValidationError[]): void {
  if (!timeframe) {
    errors.push({ path: 'timeframe', message: 'Timeframe is required' });
    return;
  }
  if (!VALID_TIMEFRAMES.includes(timeframe as Timeframe)) {
    errors.push({
      path: 'timeframe',
      message: `Invalid timeframe: ${timeframe}`,
      suggestion: `Valid values: ${VALID_TIMEFRAMES.join(', ')}`,
    });
  }
}


function validateIndicators(
  indicators: unknown,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  if (!indicators) {
    errors.push({ path: 'indicators', message: 'Indicators are required' });
    return;
  }
  if (typeof indicators !== 'object' || Array.isArray(indicators)) {
    errors.push({ path: 'indicators', message: 'Indicators must be an object' });
    return;
  }

  const indicatorMap = indicators as Record<string, unknown>;
  const indicatorNames = Object.keys(indicatorMap);

  if (indicatorNames.length === 0) {
    warnings.push({ path: 'indicators', message: 'No indicators defined' });
  }

  for (const [name, config] of Object.entries(indicatorMap)) {
    validateIndicatorConfig(name, config, errors, warnings);
  }
}

function validateIndicatorConfig(
  name: string,
  config: unknown,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  const path = `indicators.${name}`;

  if (!config || typeof config !== 'object') {
    errors.push({ path, message: 'Indicator config must be an object' });
    return;
  }

  const cfg = config as Record<string, unknown>;

  // Validate type
  if (!cfg.type) {
    errors.push({ path: `${path}.type`, message: 'Indicator type is required' });
    return;
  }
  if (!VALID_INDICATOR_TYPES.includes(cfg.type as IndicatorType)) {
    errors.push({
      path: `${path}.type`,
      message: `Invalid indicator type: ${cfg.type}`,
      suggestion: `Valid types: ${VALID_INDICATOR_TYPES.join(', ')}`,
    });
    return;
  }

  const indicatorType = cfg.type as IndicatorType;

  // Validate source if provided
  if (cfg.source && !VALID_SOURCES.includes(cfg.source as string)) {
    errors.push({
      path: `${path}.source`,
      message: `Invalid source: ${cfg.source}`,
      suggestion: `Valid sources: ${VALID_SOURCES.join(', ')}`,
    });
  }

  // Type-specific validation
  switch (indicatorType) {
    case 'MA':
    case 'EMA':
    case 'RSI':
    case 'ATR':
    case 'VOLUME_MA':
      validatePeriod(cfg.period, path, errors);
      break;
    case 'MACD':
      validateMACDConfig(cfg, path, errors);
      break;
    case 'BOLL':
      validateBOLLConfig(cfg, path, errors, warnings);
      break;
    case 'OBV':
      // OBV doesn't require period
      break;
  }
}

function validatePeriod(period: unknown, path: string, errors: ConfigValidationError[]): void {
  if (period === undefined) {
    errors.push({ path: `${path}.period`, message: 'Period is required for this indicator' });
    return;
  }
  if (typeof period !== 'number' || !Number.isInteger(period) || period < 1) {
    errors.push({
      path: `${path}.period`,
      message: 'Period must be a positive integer',
    });
  }
  if (typeof period === 'number' && period > 500) {
    errors.push({
      path: `${path}.period`,
      message: 'Period cannot exceed 500',
    });
  }
}

function validateMACDConfig(
  cfg: Record<string, unknown>,
  path: string,
  errors: ConfigValidationError[]
): void {
  const { fastPeriod, slowPeriod, signalPeriod } = cfg;

  if (fastPeriod === undefined) {
    errors.push({ path: `${path}.fastPeriod`, message: 'fastPeriod is required for MACD' });
  } else if (typeof fastPeriod !== 'number' || fastPeriod < 1) {
    errors.push({ path: `${path}.fastPeriod`, message: 'fastPeriod must be a positive number' });
  }

  if (slowPeriod === undefined) {
    errors.push({ path: `${path}.slowPeriod`, message: 'slowPeriod is required for MACD' });
  } else if (typeof slowPeriod !== 'number' || slowPeriod < 1) {
    errors.push({ path: `${path}.slowPeriod`, message: 'slowPeriod must be a positive number' });
  }

  if (signalPeriod === undefined) {
    errors.push({ path: `${path}.signalPeriod`, message: 'signalPeriod is required for MACD' });
  } else if (typeof signalPeriod !== 'number' || signalPeriod < 1) {
    errors.push({ path: `${path}.signalPeriod`, message: 'signalPeriod must be a positive number' });
  }

  // Validate fast < slow
  if (typeof fastPeriod === 'number' && typeof slowPeriod === 'number' && fastPeriod >= slowPeriod) {
    errors.push({
      path: `${path}`,
      message: 'fastPeriod must be less than slowPeriod',
    });
  }
}

function validateBOLLConfig(
  cfg: Record<string, unknown>,
  path: string,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  validatePeriod(cfg.period, path, errors);

  if (cfg.stdDev !== undefined) {
    if (typeof cfg.stdDev !== 'number' || cfg.stdDev <= 0) {
      errors.push({ path: `${path}.stdDev`, message: 'stdDev must be a positive number' });
    }
  } else {
    warnings.push({ path: `${path}.stdDev`, message: 'stdDev not specified, defaulting to 2' });
  }
}


function validateEntry(
  entry: unknown,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  if (!entry) {
    errors.push({ path: 'entry', message: 'Entry config is required' });
    return;
  }
  if (typeof entry !== 'object') {
    errors.push({ path: 'entry', message: 'Entry must be an object' });
    return;
  }

  const cfg = entry as Record<string, unknown>;
  validateCondition(cfg.when, 'entry.when', errors, warnings);
  validateAction(cfg.action, 'entry.action', errors);
}

function validateExits(
  exits: unknown,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  if (!exits) {
    errors.push({ path: 'exit', message: 'Exit config is required' });
    return;
  }
  if (!Array.isArray(exits)) {
    errors.push({ path: 'exit', message: 'Exit must be an array' });
    return;
  }
  if (exits.length === 0) {
    warnings.push({ path: 'exit', message: 'No exit conditions defined' });
  }

  exits.forEach((exit, index) => {
    const path = `exit[${index}]`;
    if (!exit || typeof exit !== 'object') {
      errors.push({ path, message: 'Exit config must be an object' });
      return;
    }
    const cfg = exit as Record<string, unknown>;
    validateCondition(cfg.when, `${path}.when`, errors, warnings);
    validateAction(cfg.action, `${path}.action`, errors);
  });
}

function validateCondition(
  condition: unknown,
  path: string,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  if (!condition) {
    errors.push({ path, message: 'Condition (when) is required' });
    return;
  }
  if (typeof condition !== 'string') {
    errors.push({ path, message: 'Condition must be a string (DSL expression)' });
    return;
  }

  // Validate DSL expression
  const dslResult = validateDSL(condition);
  if (!dslResult.valid) {
    dslResult.errors.forEach(err => {
      errors.push({
        path,
        message: `DSL error: ${err.message}`,
        suggestion: err.suggestion,
      });
    });
  }
  dslResult.warnings.forEach(warn => {
    warnings.push({ path, message: `DSL warning: ${warn.message}` });
  });
}

function validateAction(
  action: unknown,
  path: string,
  errors: ConfigValidationError[]
): void {
  if (!action) {
    errors.push({ path, message: 'Action is required' });
    return;
  }
  if (typeof action !== 'object') {
    errors.push({ path, message: 'Action must be an object' });
    return;
  }

  const cfg = action as Record<string, unknown>;

  // Validate side
  if (!cfg.side) {
    errors.push({ path: `${path}.side`, message: 'Side is required' });
  } else if (!VALID_SIDES.includes(cfg.side as string)) {
    errors.push({
      path: `${path}.side`,
      message: `Invalid side: ${cfg.side}`,
      suggestion: `Valid values: ${VALID_SIDES.join(', ')}`,
    });
  }

  // Validate orderType
  if (!cfg.orderType) {
    errors.push({ path: `${path}.orderType`, message: 'Order type is required' });
  } else if (!VALID_ORDER_TYPES.includes(cfg.orderType as string)) {
    errors.push({
      path: `${path}.orderType`,
      message: `Invalid order type: ${cfg.orderType}`,
      suggestion: `Valid values: ${VALID_ORDER_TYPES.join(', ')}`,
    });
  }

  // Validate size
  validateSize(cfg.size, `${path}.size`, errors);

  // Validate limitPrice for LIMIT orders
  if (cfg.orderType === 'LIMIT' && cfg.limitPrice === undefined) {
    errors.push({
      path: `${path}.limitPrice`,
      message: 'Limit price is required for LIMIT orders',
    });
  }
}

function validateSize(size: unknown, path: string, errors: ConfigValidationError[]): void {
  if (!size) {
    errors.push({ path, message: 'Size config is required' });
    return;
  }
  if (typeof size !== 'object') {
    errors.push({ path, message: 'Size must be an object' });
    return;
  }

  const cfg = size as Record<string, unknown>;

  if (!cfg.mode) {
    errors.push({ path: `${path}.mode`, message: 'Size mode is required' });
  } else if (!VALID_SIZE_MODES.includes(cfg.mode as string)) {
    errors.push({
      path: `${path}.mode`,
      message: `Invalid size mode: ${cfg.mode}`,
      suggestion: `Valid values: ${VALID_SIZE_MODES.join(', ')}`,
    });
  }

  // Validate value for modes that require it
  if (cfg.mode !== 'ALL_POSITION') {
    if (cfg.value === undefined) {
      errors.push({ path: `${path}.value`, message: 'Value is required for this size mode' });
    } else if (typeof cfg.value !== 'number' || cfg.value <= 0) {
      errors.push({ path: `${path}.value`, message: 'Value must be a positive number' });
    }

    // Validate percentage range
    if (cfg.mode === 'PCT_BALANCE' && typeof cfg.value === 'number') {
      if (cfg.value > 100) {
        errors.push({ path: `${path}.value`, message: 'Percentage cannot exceed 100' });
      }
    }
  }
}


function validateRisk(
  risk: unknown,
  errors: ConfigValidationError[],
  warnings: ConfigValidationWarning[]
): void {
  if (!risk) {
    warnings.push({ path: 'risk', message: 'No risk config defined, using defaults' });
    return;
  }
  if (typeof risk !== 'object') {
    errors.push({ path: 'risk', message: 'Risk must be an object' });
    return;
  }

  const cfg = risk as Record<string, unknown>;

  // Validate percentage fields
  const pctFields = [
    'maxPositionPct',
    'maxSingleTradePct',
    'stopLossPct',
    'takeProfitPct',
    'dailyLossLimitPct',
  ];

  for (const field of pctFields) {
    if (cfg[field] !== undefined) {
      if (typeof cfg[field] !== 'number' || cfg[field] as number <= 0) {
        errors.push({
          path: `risk.${field}`,
          message: `${field} must be a positive number`,
        });
      } else if ((cfg[field] as number) > 100) {
        errors.push({
          path: `risk.${field}`,
          message: `${field} cannot exceed 100%`,
        });
      }
    }
  }

  // Validate cooldownMinutes
  if (cfg.cooldownMinutes !== undefined) {
    if (typeof cfg.cooldownMinutes !== 'number' || cfg.cooldownMinutes < 0) {
      errors.push({
        path: 'risk.cooldownMinutes',
        message: 'cooldownMinutes must be a non-negative number',
      });
    }
  }

  // Warn if no stop loss
  if (cfg.stopLossPct === undefined) {
    warnings.push({
      path: 'risk.stopLossPct',
      message: 'No stop loss defined. Consider adding one for risk management.',
    });
  }
}

/**
 * Serializes a StrategyConfig to JSON string
 */
export function serializeStrategyConfig(config: StrategyConfig): string {
  return JSON.stringify(config, (_key, value) => {
    // Handle BigInt serialization
    if (typeof value === 'bigint') {
      return value.toString();
    }
    return value;
  }, 2);
}

/**
 * Deserializes a JSON string to StrategyConfig
 */
export function deserializeStrategyConfig(json: string): StrategyConfig {
  const parsed = JSON.parse(json);
  
  // Convert limitPrice strings back to BigInt if present
  if (parsed.entry?.action?.limitPrice) {
    parsed.entry.action.limitPrice = BigInt(parsed.entry.action.limitPrice);
  }
  if (parsed.exit) {
    for (const exit of parsed.exit) {
      if (exit.action?.limitPrice) {
        exit.action.limitPrice = BigInt(exit.action.limitPrice);
      }
    }
  }

  return parsed as StrategyConfig;
}

/**
 * Creates a default strategy config template
 */
export function createDefaultStrategyConfig(symbol: string): StrategyConfig {
  return {
    symbol,
    timeframe: '15m',
    indicators: {
      ema_fast: { type: 'EMA', period: 20, source: 'close' },
      ema_slow: { type: 'EMA', period: 60, source: 'close' },
      rsi: { type: 'RSI', period: 14, source: 'close' },
    },
    entry: {
      when: 'cross_up(ema_fast, ema_slow) AND rsi < 70',
      action: {
        side: 'BUY',
        orderType: 'MARKET',
        size: { mode: 'PCT_BALANCE', value: 10 },
      },
    },
    exit: [
      {
        when: 'cross_down(ema_fast, ema_slow) OR rsi > 75',
        action: {
          side: 'SELL',
          orderType: 'MARKET',
          size: { mode: 'ALL_POSITION' },
        },
      },
    ],
    risk: {
      maxPositionPct: 30,
      maxSingleTradePct: 10,
      stopLossPct: 2,
      takeProfitPct: 4,
      dailyLossLimitPct: 5,
      cooldownMinutes: 30,
    },
  };
}

/**
 * Extracts indicator names used in DSL expressions
 */
export function extractIndicatorNames(config: StrategyConfig): string[] {
  const names = new Set<string>();
  
  // Add defined indicators
  Object.keys(config.indicators).forEach(name => names.add(name));
  
  return Array.from(names);
}

/**
 * Validates that all indicators referenced in DSL are defined
 */
export function validateIndicatorReferences(config: StrategyConfig): ConfigValidationError[] {
  const errors: ConfigValidationError[] = [];
  const definedIndicators = new Set(Object.keys(config.indicators));
  const builtinVars = new Set(['open', 'high', 'low', 'close', 'volume']);

  // Extract variable names from DSL expressions
  const extractVars = (expr: string): string[] => {
    const matches = expr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
    return matches.filter(m => 
      !['AND', 'OR', 'NOT', 'cross_up', 'cross_down', 'highest', 'lowest', 'pct_change'].includes(m)
    );
  };

  // Check entry condition
  const entryVars = extractVars(config.entry.when);
  for (const v of entryVars) {
    if (!definedIndicators.has(v) && !builtinVars.has(v)) {
      errors.push({
        path: 'entry.when',
        message: `Undefined indicator: ${v}`,
        suggestion: `Define '${v}' in the indicators section`,
      });
    }
  }

  // Check exit conditions
  config.exit.forEach((exit, i) => {
    const exitVars = extractVars(exit.when);
    for (const v of exitVars) {
      if (!definedIndicators.has(v) && !builtinVars.has(v)) {
        errors.push({
          path: `exit[${i}].when`,
          message: `Undefined indicator: ${v}`,
          suggestion: `Define '${v}' in the indicators section`,
        });
      }
    }
  });

  return errors;
}

/**
 * Main validator class
 */
export class StrategyConfigValidator {
  validate(config: unknown): ConfigValidationResult {
    const result = validateStrategyConfig(config);
    
    // If basic validation passes, check indicator references
    if (result.valid) {
      const refErrors = validateIndicatorReferences(config as StrategyConfig);
      result.errors.push(...refErrors);
      result.valid = result.errors.length === 0;
    }

    return result;
  }

  serialize(config: StrategyConfig): string {
    return serializeStrategyConfig(config);
  }

  deserialize(json: string): StrategyConfig {
    return deserializeStrategyConfig(json);
  }

  createDefault(symbol: string): StrategyConfig {
    return createDefaultStrategyConfig(symbol);
  }
}

// Singleton instance
let validatorInstance: StrategyConfigValidator | null = null;

export function getStrategyConfigValidator(): StrategyConfigValidator {
  if (!validatorInstance) {
    validatorInstance = new StrategyConfigValidator();
  }
  return validatorInstance;
}
