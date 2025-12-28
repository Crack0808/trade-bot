/**
 * AI Strategy Assistant - Generates trading strategies from natural language
 * 
 * Uses LLM to convert user descriptions into valid StrategyConfig JSON
 * Provides risk explanations and parameter recommendations
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4, 12.5
 */

import type {
  StrategyConfig,
  Timeframe,
  IndicatorType,
  RiskConfig,
} from '../types/index.js';
import {
  getStrategyConfigValidator,
  type ConfigValidationResult,
} from './StrategyConfigValidator.js';

export interface AIGenerateRequest {
  prompt: string;
  symbol?: string;
  riskTolerance?: 'conservative' | 'moderate' | 'aggressive';
  preferredTimeframe?: Timeframe;
}

export interface AIGenerateResponse {
  success: boolean;
  config?: StrategyConfig;
  explanation: StrategyExplanation;
  riskWarnings: string[];
  parameterSuggestions: ParameterSuggestion[];
  validationResult?: ConfigValidationResult;
  correctionSuggestions?: string[];
}

export interface StrategyExplanation {
  summary: string;
  entryLogic: string;
  exitLogic: string;
  indicators: IndicatorExplanation[];
  riskManagement: string;
}

export interface IndicatorExplanation {
  name: string;
  type: IndicatorType;
  purpose: string;
  parameters: string;
}

export interface ParameterSuggestion {
  parameter: string;
  currentValue: unknown;
  suggestedValue: unknown;
  reason: string;
}

export interface AIValidateRequest {
  config: StrategyConfig;
}

export interface AIValidateResponse {
  valid: boolean;
  errors: string[];
  suggestions: string[];
  riskAssessment: RiskAssessment;
}

export interface RiskAssessment {
  level: 'low' | 'medium' | 'high' | 'very_high';
  factors: string[];
  recommendations: string[];
}

// Strategy templates for common patterns
const STRATEGY_TEMPLATES: Record<string, Partial<StrategyConfig>> = {
  trend_following: {
    indicators: {
      ema_fast: { type: 'EMA', period: 20, source: 'close' },
      ema_slow: { type: 'EMA', period: 60, source: 'close' },
      atr: { type: 'ATR', period: 14 },
    },
    entry: {
      when: 'cross_up(ema_fast, ema_slow)',
      action: { side: 'BUY', orderType: 'MARKET', size: { mode: 'PCT_BALANCE', value: 10 } },
    },
    exit: [
      {
        when: 'cross_down(ema_fast, ema_slow)',
        action: { side: 'SELL', orderType: 'MARKET', size: { mode: 'ALL_POSITION' } },
      },
    ],
  },
  mean_reversion: {
    indicators: {
      rsi: { type: 'RSI', period: 14, source: 'close' },
      boll: { type: 'BOLL', period: 20, stdDev: 2 },
    },
    entry: {
      when: 'rsi < 30 AND close < boll_lower',
      action: { side: 'BUY', orderType: 'MARKET', size: { mode: 'PCT_BALANCE', value: 10 } },
    },
    exit: [
      {
        when: 'rsi > 70 OR close > boll_upper',
        action: { side: 'SELL', orderType: 'MARKET', size: { mode: 'ALL_POSITION' } },
      },
    ],
  },
  momentum: {
    indicators: {
      rsi: { type: 'RSI', period: 14, source: 'close' },
      macd: { type: 'MACD', fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
    },
    entry: {
      when: 'rsi > 50 AND macd > macd_signal',
      action: { side: 'BUY', orderType: 'MARKET', size: { mode: 'PCT_BALANCE', value: 10 } },
    },
    exit: [
      {
        when: 'rsi < 50 OR macd < macd_signal',
        action: { side: 'SELL', orderType: 'MARKET', size: { mode: 'ALL_POSITION' } },
      },
    ],
  },
  breakout: {
    indicators: {
      atr: { type: 'ATR', period: 14 },
      ema: { type: 'EMA', period: 20, source: 'close' },
    },
    entry: {
      when: 'close > highest(20) AND close > ema',
      action: { side: 'BUY', orderType: 'MARKET', size: { mode: 'PCT_BALANCE', value: 10 } },
    },
    exit: [
      {
        when: 'close < lowest(10) OR close < ema',
        action: { side: 'SELL', orderType: 'MARKET', size: { mode: 'ALL_POSITION' } },
      },
    ],
  },
};

// Risk profiles
const RISK_PROFILES: Record<string, RiskConfig> = {
  conservative: {
    maxPositionPct: 15,
    maxSingleTradePct: 5,
    stopLossPct: 1.5,
    takeProfitPct: 3,
    dailyLossLimitPct: 3,
    cooldownMinutes: 60,
  },
  moderate: {
    maxPositionPct: 30,
    maxSingleTradePct: 10,
    stopLossPct: 2.5,
    takeProfitPct: 5,
    dailyLossLimitPct: 5,
    cooldownMinutes: 30,
  },
  aggressive: {
    maxPositionPct: 50,
    maxSingleTradePct: 20,
    stopLossPct: 5,
    takeProfitPct: 10,
    dailyLossLimitPct: 10,
    cooldownMinutes: 15,
  },
};


// Keyword patterns for strategy detection
const STRATEGY_PATTERNS = {
  trend_following: [
    '趋势', 'trend', '均线', 'ma', 'ema', '金叉', '死叉', 'cross', '跟随',
    'following', '顺势', '移动平均',
  ],
  mean_reversion: [
    '均值回归', 'mean reversion', '超买', '超卖', 'overbought', 'oversold',
    '布林', 'bollinger', 'boll', '反转', 'reversal', 'rsi',
  ],
  momentum: [
    '动量', 'momentum', 'macd', '强势', '弱势', '加速', '力度',
  ],
  breakout: [
    '突破', 'breakout', '新高', '新低', 'highest', 'lowest', '阻力', '支撑',
    'resistance', 'support',
  ],
};

// Timeframe keywords
const TIMEFRAME_PATTERNS: Record<Timeframe, string[]> = {
  '1m': ['1分钟', '1min', '1m', '超短线', 'scalp'],
  '5m': ['5分钟', '5min', '5m', '短线'],
  '15m': ['15分钟', '15min', '15m', '短线'],
  '1h': ['1小时', '1hour', '1h', '小时', '日内'],
  '4h': ['4小时', '4hour', '4h', '中线'],
  '1d': ['日线', '1day', '1d', 'daily', '中长线', '波段'],
};

/**
 * AI Strategy Assistant class
 */
export class AIStrategyAssistant {
  private validator = getStrategyConfigValidator();

  /**
   * Generate a strategy config from natural language prompt
   */
  async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const { prompt, symbol = 'WETH/USDC', riskTolerance = 'moderate', preferredTimeframe } = request;

    // Detect strategy type from prompt
    const strategyType = this.detectStrategyType(prompt);
    
    // Detect timeframe from prompt or use preferred
    const timeframe = preferredTimeframe || this.detectTimeframe(prompt) || '15m';

    // Get base template
    const template = STRATEGY_TEMPLATES[strategyType] || STRATEGY_TEMPLATES.trend_following;
    
    // Get risk profile
    const riskConfig = RISK_PROFILES[riskTolerance];

    // Build strategy config
    const config: StrategyConfig = {
      symbol,
      timeframe,
      indicators: template.indicators || {},
      entry: template.entry!,
      exit: template.exit || [],
      risk: riskConfig,
    };

    // Apply customizations based on prompt analysis
    this.applyPromptCustomizations(config, prompt);

    // Validate the generated config
    const validationResult = this.validator.validate(config);

    // Generate explanation
    const explanation = this.generateExplanation(config, strategyType);

    // Generate risk warnings
    const riskWarnings = this.generateRiskWarnings(config, riskTolerance);

    // Generate parameter suggestions
    const parameterSuggestions = this.generateParameterSuggestions(config, prompt);

    // Generate correction suggestions if validation failed
    const correctionSuggestions = validationResult.valid 
      ? undefined 
      : this.generateCorrectionSuggestions(validationResult);

    return {
      success: validationResult.valid,
      config: validationResult.valid ? config : undefined,
      explanation,
      riskWarnings,
      parameterSuggestions,
      validationResult,
      correctionSuggestions,
    };
  }

  /**
   * Validate a strategy config and provide suggestions
   */
  async validate(request: AIValidateRequest): Promise<AIValidateResponse> {
    const { config } = request;

    // Run validation
    const validationResult = this.validator.validate(config);

    // Assess risk
    const riskAssessment = this.assessRisk(config);

    // Generate suggestions
    const suggestions = this.generateValidationSuggestions(config, validationResult);

    return {
      valid: validationResult.valid,
      errors: validationResult.errors.map(e => e.message),
      suggestions,
      riskAssessment,
    };
  }

  /**
   * Detect strategy type from prompt keywords
   */
  private detectStrategyType(prompt: string): string {
    const lowerPrompt = prompt.toLowerCase();
    
    let bestMatch = 'trend_following';
    let maxScore = 0;

    for (const [type, keywords] of Object.entries(STRATEGY_PATTERNS)) {
      const score = keywords.filter(kw => lowerPrompt.includes(kw.toLowerCase())).length;
      if (score > maxScore) {
        maxScore = score;
        bestMatch = type;
      }
    }

    return bestMatch;
  }

  /**
   * Detect timeframe from prompt
   */
  private detectTimeframe(prompt: string): Timeframe | null {
    const lowerPrompt = prompt.toLowerCase();

    for (const [timeframe, keywords] of Object.entries(TIMEFRAME_PATTERNS)) {
      if (keywords.some(kw => lowerPrompt.includes(kw.toLowerCase()))) {
        return timeframe as Timeframe;
      }
    }

    return null;
  }

  /**
   * Apply customizations based on prompt analysis
   */
  private applyPromptCustomizations(config: StrategyConfig, prompt: string): void {
    const lowerPrompt = prompt.toLowerCase();

    // Adjust RSI thresholds if mentioned
    if (lowerPrompt.includes('rsi') && config.indicators.rsi) {
      // Check for custom RSI values
      const rsiMatch = prompt.match(/rsi\s*[<>]=?\s*(\d+)/i);
      if (rsiMatch) {
        const threshold = parseInt(rsiMatch[1], 10);
        if (threshold < 50) {
          // Oversold condition
          config.entry.when = config.entry.when.replace(/rsi\s*<\s*\d+/, `rsi < ${threshold}`);
        } else {
          // Overbought condition
          config.exit[0].when = config.exit[0].when.replace(/rsi\s*>\s*\d+/, `rsi > ${threshold}`);
        }
      }
    }

    // Adjust EMA periods if mentioned
    const emaMatch = prompt.match(/ema\s*(\d+)/gi);
    if (emaMatch && emaMatch.length >= 2) {
      const periods = emaMatch.map(m => parseInt(m.replace(/\D/g, ''), 10)).sort((a, b) => a - b);
      if (config.indicators.ema_fast) {
        config.indicators.ema_fast.period = periods[0];
      }
      if (config.indicators.ema_slow) {
        config.indicators.ema_slow.period = periods[1];
      }
    }

    // Adjust position size if mentioned
    const sizeMatch = prompt.match(/(\d+)\s*%/);
    if (sizeMatch) {
      const size = parseInt(sizeMatch[1], 10);
      if (size > 0 && size <= 100) {
        config.entry.action.size.value = size;
      }
    }

    // Adjust stop loss if mentioned
    const slMatch = prompt.match(/止损\s*(\d+(?:\.\d+)?)\s*%|stop\s*loss\s*(\d+(?:\.\d+)?)\s*%/i);
    if (slMatch) {
      const sl = parseFloat(slMatch[1] || slMatch[2]);
      if (sl > 0) {
        config.risk.stopLossPct = sl;
      }
    }

    // Adjust take profit if mentioned
    const tpMatch = prompt.match(/止盈\s*(\d+(?:\.\d+)?)\s*%|take\s*profit\s*(\d+(?:\.\d+)?)\s*%/i);
    if (tpMatch) {
      const tp = parseFloat(tpMatch[1] || tpMatch[2]);
      if (tp > 0) {
        config.risk.takeProfitPct = tp;
      }
    }
  }


  /**
   * Generate human-readable explanation of the strategy
   */
  private generateExplanation(config: StrategyConfig, strategyType: string): StrategyExplanation {
    const indicatorExplanations: IndicatorExplanation[] = [];

    for (const [name, indicator] of Object.entries(config.indicators)) {
      indicatorExplanations.push({
        name,
        type: indicator.type,
        purpose: this.getIndicatorPurpose(indicator.type, name),
        parameters: this.formatIndicatorParams(indicator),
      });
    }

    const strategyDescriptions: Record<string, string> = {
      trend_following: '趋势跟随策略，通过均线交叉识别趋势方向，顺势交易',
      mean_reversion: '均值回归策略，在价格偏离均值时反向交易，等待价格回归',
      momentum: '动量策略，追踪价格动量变化，在动量增强时入场',
      breakout: '突破策略，在价格突破关键位置时入场，捕捉趋势启动',
    };

    return {
      summary: strategyDescriptions[strategyType] || '自定义交易策略',
      entryLogic: this.explainCondition(config.entry.when, '入场'),
      exitLogic: config.exit.map(e => this.explainCondition(e.when, '出场')).join('；'),
      indicators: indicatorExplanations,
      riskManagement: this.explainRiskConfig(config.risk),
    };
  }

  /**
   * Get indicator purpose description
   */
  private getIndicatorPurpose(type: IndicatorType, name: string): string {
    const purposes: Record<IndicatorType, string> = {
      MA: '简单移动平均线，用于识别趋势方向和支撑阻力',
      EMA: '指数移动平均线，对近期价格更敏感，用于趋势跟踪',
      RSI: '相对强弱指数，衡量超买超卖状态（0-100）',
      MACD: '移动平均收敛发散指标，用于识别趋势和动量变化',
      BOLL: '布林带，显示价格波动范围和超买超卖区域',
      ATR: '平均真实波幅，衡量市场波动性，用于设置止损',
      VOLUME_MA: '成交量移动平均，用于确认价格走势',
      OBV: '能量潮指标，通过成交量变化预测价格走势',
    };

    let purpose = purposes[type] || '技术指标';
    
    if (name.includes('fast')) {
      purpose += '（快线）';
    } else if (name.includes('slow')) {
      purpose += '（慢线）';
    }

    return purpose;
  }

  /**
   * Format indicator parameters for display
   */
  private formatIndicatorParams(indicator: { type: IndicatorType; period?: number; [key: string]: unknown }): string {
    const params: string[] = [];

    if (indicator.period) {
      params.push(`周期: ${indicator.period}`);
    }
    if (indicator.fastPeriod) {
      params.push(`快线周期: ${indicator.fastPeriod}`);
    }
    if (indicator.slowPeriod) {
      params.push(`慢线周期: ${indicator.slowPeriod}`);
    }
    if (indicator.signalPeriod) {
      params.push(`信号线周期: ${indicator.signalPeriod}`);
    }
    if (indicator.stdDev) {
      params.push(`标准差倍数: ${indicator.stdDev}`);
    }
    if (indicator.source) {
      const sourceNames: Record<string, string> = {
        open: '开盘价',
        high: '最高价',
        low: '最低价',
        close: '收盘价',
        volume: '成交量',
      };
      params.push(`数据源: ${sourceNames[indicator.source as string] || indicator.source}`);
    }

    return params.join(', ') || '默认参数';
  }

  /**
   * Explain a DSL condition in plain language
   */
  private explainCondition(condition: string, context: string): string {
    let explanation = `${context}条件: `;
    
    // Replace DSL syntax with Chinese explanations
    let readable = condition
      .replace(/cross_up\(([^,]+),\s*([^)]+)\)/g, '$1 上穿 $2')
      .replace(/cross_down\(([^,]+),\s*([^)]+)\)/g, '$1 下穿 $2')
      .replace(/highest\((\d+)\)/g, '最近$1根K线最高价')
      .replace(/lowest\((\d+)\)/g, '最近$1根K线最低价')
      .replace(/AND/g, '且')
      .replace(/OR/g, '或')
      .replace(/NOT/g, '非')
      .replace(/>/g, ' > ')
      .replace(/</g, ' < ')
      .replace(/==/g, ' = ')
      .replace(/close/g, '收盘价')
      .replace(/open/g, '开盘价')
      .replace(/high/g, '最高价')
      .replace(/low/g, '最低价')
      .replace(/volume/g, '成交量');

    return explanation + readable;
  }

  /**
   * Explain risk configuration
   */
  private explainRiskConfig(risk: RiskConfig): string {
    const parts: string[] = [];

    if (risk.maxPositionPct) {
      parts.push(`最大持仓比例 ${risk.maxPositionPct}%`);
    }
    if (risk.maxSingleTradePct) {
      parts.push(`单笔最大 ${risk.maxSingleTradePct}%`);
    }
    if (risk.stopLossPct) {
      parts.push(`止损 ${risk.stopLossPct}%`);
    }
    if (risk.takeProfitPct) {
      parts.push(`止盈 ${risk.takeProfitPct}%`);
    }
    if (risk.dailyLossLimitPct) {
      parts.push(`每日最大亏损 ${risk.dailyLossLimitPct}%`);
    }
    if (risk.cooldownMinutes) {
      parts.push(`止损后冷却 ${risk.cooldownMinutes} 分钟`);
    }

    return parts.join('，') || '使用默认风控参数';
  }

  /**
   * Generate risk warnings based on config
   */
  private generateRiskWarnings(config: StrategyConfig, riskTolerance: string): string[] {
    const warnings: string[] = [];

    // Always add disclaimer
    warnings.push('⚠️ 量化交易存在风险，历史表现不代表未来收益');
    warnings.push('⚠️ 建议先使用回测和模拟盘验证策略');

    // Check for high risk settings
    if (config.risk.maxPositionPct && config.risk.maxPositionPct > 50) {
      warnings.push('⚠️ 持仓比例较高，可能面临较大波动风险');
    }

    if (config.risk.stopLossPct && config.risk.stopLossPct > 5) {
      warnings.push('⚠️ 止损幅度较大，单笔亏损可能较高');
    }

    if (!config.risk.stopLossPct) {
      warnings.push('⚠️ 未设置止损，建议添加止损保护');
    }

    if (riskTolerance === 'aggressive') {
      warnings.push('⚠️ 激进风险模式，适合有经验的交易者');
    }

    // Timeframe warnings
    if (config.timeframe === '1m' || config.timeframe === '5m') {
      warnings.push('⚠️ 短周期策略交易频繁，手续费成本较高');
    }

    return warnings;
  }

  /**
   * Generate parameter suggestions
   */
  private generateParameterSuggestions(config: StrategyConfig, _prompt: string): ParameterSuggestion[] {
    const suggestions: ParameterSuggestion[] = [];

    // Check EMA periods
    const emaFast = config.indicators.ema_fast;
    const emaSlow = config.indicators.ema_slow;
    if (emaFast && emaSlow && emaFast.period && emaSlow.period) {
      const ratio = emaSlow.period / emaFast.period;
      if (ratio < 2) {
        suggestions.push({
          parameter: 'EMA周期比例',
          currentValue: `${emaFast.period}/${emaSlow.period}`,
          suggestedValue: `${emaFast.period}/${emaFast.period * 3}`,
          reason: '快慢线周期比例建议至少2:1，以减少假信号',
        });
      }
    }

    // Check RSI period
    const rsi = config.indicators.rsi;
    if (rsi && rsi.period && rsi.period < 7) {
      suggestions.push({
        parameter: 'RSI周期',
        currentValue: rsi.period,
        suggestedValue: 14,
        reason: 'RSI周期过短可能产生过多噪音，建议使用14周期',
      });
    }

    // Check risk/reward ratio
    if (config.risk.stopLossPct && config.risk.takeProfitPct) {
      const ratio = config.risk.takeProfitPct / config.risk.stopLossPct;
      if (ratio < 1.5) {
        suggestions.push({
          parameter: '盈亏比',
          currentValue: ratio.toFixed(2),
          suggestedValue: '2:1',
          reason: '建议盈亏比至少1.5:1，以提高长期盈利概率',
        });
      }
    }

    // Check position size
    if (config.entry.action.size.mode === 'PCT_BALANCE' && config.entry.action.size.value) {
      if (config.entry.action.size.value > 20) {
        suggestions.push({
          parameter: '单笔仓位',
          currentValue: `${config.entry.action.size.value}%`,
          suggestedValue: '10-15%',
          reason: '单笔仓位过大会增加风险，建议控制在10-15%',
        });
      }
    }

    return suggestions;
  }


  /**
   * Generate correction suggestions for validation errors
   */
  private generateCorrectionSuggestions(validationResult: ConfigValidationResult): string[] {
    const suggestions: string[] = [];

    for (const error of validationResult.errors) {
      if (error.suggestion) {
        suggestions.push(`${error.path}: ${error.suggestion}`);
      } else {
        // Generate generic suggestions based on error type
        if (error.path.includes('indicator')) {
          suggestions.push(`检查指标配置 ${error.path}，确保类型和参数正确`);
        } else if (error.path.includes('entry') || error.path.includes('exit')) {
          suggestions.push(`检查条件表达式 ${error.path}，确保语法正确`);
        } else if (error.path.includes('risk')) {
          suggestions.push(`检查风控参数 ${error.path}，确保数值在有效范围内`);
        } else {
          suggestions.push(`修正 ${error.path}: ${error.message}`);
        }
      }
    }

    return suggestions;
  }

  /**
   * Generate validation suggestions
   */
  private generateValidationSuggestions(
    config: StrategyConfig,
    validationResult: ConfigValidationResult
  ): string[] {
    const suggestions: string[] = [];

    // Add correction suggestions for errors
    if (!validationResult.valid) {
      suggestions.push(...this.generateCorrectionSuggestions(validationResult));
    }

    // Add warnings as suggestions
    for (const warning of validationResult.warnings) {
      suggestions.push(`建议: ${warning.message}`);
    }

    // Add general improvement suggestions
    if (!config.risk.stopLossPct) {
      suggestions.push('建议添加止损设置以控制风险');
    }

    if (config.exit.length === 0) {
      suggestions.push('建议添加至少一个出场条件');
    }

    if (Object.keys(config.indicators).length === 0) {
      suggestions.push('建议添加技术指标以生成交易信号');
    }

    return suggestions;
  }

  /**
   * Assess overall risk level of a strategy
   */
  private assessRisk(config: StrategyConfig): RiskAssessment {
    const factors: string[] = [];
    const recommendations: string[] = [];
    let riskScore = 0;

    // Check position size
    if (config.entry.action.size.mode === 'PCT_BALANCE' && config.entry.action.size.value) {
      if (config.entry.action.size.value > 30) {
        riskScore += 3;
        factors.push('单笔仓位较大');
        recommendations.push('建议降低单笔仓位至20%以下');
      } else if (config.entry.action.size.value > 20) {
        riskScore += 2;
        factors.push('单笔仓位中等偏高');
      }
    }

    // Check stop loss
    if (!config.risk.stopLossPct) {
      riskScore += 3;
      factors.push('未设置止损');
      recommendations.push('强烈建议添加止损设置');
    } else if (config.risk.stopLossPct > 5) {
      riskScore += 2;
      factors.push('止损幅度较大');
      recommendations.push('考虑收紧止损以控制单笔亏损');
    }

    // Check max position
    if (config.risk.maxPositionPct && config.risk.maxPositionPct > 50) {
      riskScore += 2;
      factors.push('最大持仓比例较高');
      recommendations.push('建议降低最大持仓比例');
    }

    // Check daily loss limit
    if (!config.risk.dailyLossLimitPct) {
      riskScore += 1;
      factors.push('未设置每日亏损限制');
      recommendations.push('建议设置每日最大亏损限制');
    } else if (config.risk.dailyLossLimitPct > 10) {
      riskScore += 2;
      factors.push('每日亏损限制较宽松');
    }

    // Check timeframe
    if (config.timeframe === '1m') {
      riskScore += 2;
      factors.push('超短周期交易');
      recommendations.push('1分钟周期噪音较大，建议使用更长周期');
    }

    // Check risk/reward ratio
    if (config.risk.stopLossPct && config.risk.takeProfitPct) {
      const ratio = config.risk.takeProfitPct / config.risk.stopLossPct;
      if (ratio < 1) {
        riskScore += 2;
        factors.push('盈亏比小于1');
        recommendations.push('建议提高盈亏比至少1.5:1');
      }
    }

    // Determine risk level
    let level: RiskAssessment['level'];
    if (riskScore >= 8) {
      level = 'very_high';
    } else if (riskScore >= 5) {
      level = 'high';
    } else if (riskScore >= 2) {
      level = 'medium';
    } else {
      level = 'low';
    }

    if (factors.length === 0) {
      factors.push('风控参数设置合理');
    }

    if (recommendations.length === 0) {
      recommendations.push('当前配置风险可控，建议先进行回测验证');
    }

    return { level, factors, recommendations };
  }

  /**
   * Get available strategy templates
   */
  getTemplates(): Array<{ name: string; description: string; type: string }> {
    return [
      {
        name: '趋势跟随',
        description: '使用均线交叉识别趋势，顺势交易',
        type: 'trend_following',
      },
      {
        name: '均值回归',
        description: '在超买超卖区域反向交易，等待价格回归',
        type: 'mean_reversion',
      },
      {
        name: '动量策略',
        description: '追踪价格动量，在动量增强时入场',
        type: 'momentum',
      },
      {
        name: '突破策略',
        description: '在价格突破关键位置时入场',
        type: 'breakout',
      },
    ];
  }

  /**
   * Get a specific template config
   */
  getTemplateConfig(type: string, symbol: string = 'WETH/USDC'): StrategyConfig | null {
    const template = STRATEGY_TEMPLATES[type];
    if (!template) {
      return null;
    }

    return {
      symbol,
      timeframe: '15m',
      indicators: template.indicators || {},
      entry: template.entry!,
      exit: template.exit || [],
      risk: RISK_PROFILES.moderate,
    };
  }
}

// Singleton instance
let assistantInstance: AIStrategyAssistant | null = null;

export function getAIStrategyAssistant(): AIStrategyAssistant {
  if (!assistantInstance) {
    assistantInstance = new AIStrategyAssistant();
  }
  return assistantInstance;
}

export function resetAIStrategyAssistant(): void {
  assistantInstance = null;
}
