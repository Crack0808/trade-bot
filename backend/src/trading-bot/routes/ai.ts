/**
 * AI Strategy Assistant Routes
 * 
 * API endpoints for AI-powered strategy generation and validation
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4, 12.5
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  getAIStrategyAssistant,
  type AIGenerateRequest,
  type AIValidateRequest,
} from '../services/AIStrategyAssistant.js';
import type { Timeframe, StrategyConfig } from '../types/index.js';

const router = Router();

/**
 * POST /api/trading-bot/ai/strategy/generate
 * 
 * Generate a strategy config from natural language description
 * 
 * Request body:
 * - prompt: string - Natural language description of the strategy
 * - symbol?: string - Trading pair (default: WETH/USDC)
 * - riskTolerance?: 'conservative' | 'moderate' | 'aggressive'
 * - preferredTimeframe?: Timeframe
 * 
 * Response:
 * - success: boolean
 * - config?: StrategyConfig - Generated config if successful
 * - explanation: StrategyExplanation - Human-readable explanation
 * - riskWarnings: string[] - Risk warnings and disclaimers
 * - parameterSuggestions: ParameterSuggestion[] - Improvement suggestions
 * - validationResult?: ConfigValidationResult - Validation details
 * - correctionSuggestions?: string[] - How to fix validation errors
 */
router.post('/strategy/generate', async (req: Request, res: Response) => {
  try {
    const { prompt, symbol, riskTolerance, preferredTimeframe } = req.body;

    // Validate required fields
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '请提供策略描述 (prompt)',
      });
    }

    if (prompt.length < 5) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '策略描述太短，请提供更详细的描述',
      });
    }

    if (prompt.length > 2000) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '策略描述太长，请控制在2000字符以内',
      });
    }

    // Validate optional fields
    if (riskTolerance && !['conservative', 'moderate', 'aggressive'].includes(riskTolerance)) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '无效的风险偏好，可选值: conservative, moderate, aggressive',
      });
    }

    if (preferredTimeframe && !['1m', '5m', '15m', '1h', '4h', '1d'].includes(preferredTimeframe)) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '无效的时间周期，可选值: 1m, 5m, 15m, 1h, 4h, 1d',
      });
    }

    const request: AIGenerateRequest = {
      prompt,
      symbol,
      riskTolerance,
      preferredTimeframe: preferredTimeframe as Timeframe,
    };

    const assistant = getAIStrategyAssistant();
    const result = await assistant.generate(request);

    res.json(result);
  } catch (error) {
    console.error('AI strategy generation error:', error);
    res.status(500).json({
      error: 'GENERATION_FAILED',
      message: '策略生成失败，请稍后重试',
    });
  }
});

/**
 * POST /api/trading-bot/ai/strategy/validate
 * 
 * Validate a strategy config and get improvement suggestions
 * 
 * Request body:
 * - config: StrategyConfig - Strategy configuration to validate
 * 
 * Response:
 * - valid: boolean
 * - errors: string[] - Validation errors
 * - suggestions: string[] - Improvement suggestions
 * - riskAssessment: RiskAssessment - Risk level and factors
 */
router.post('/strategy/validate', async (req: Request, res: Response) => {
  try {
    const { config } = req.body;

    if (!config || typeof config !== 'object') {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '请提供策略配置 (config)',
      });
    }

    const request: AIValidateRequest = { config: config as StrategyConfig };

    const assistant = getAIStrategyAssistant();
    const result = await assistant.validate(request);

    res.json(result);
  } catch (error) {
    console.error('AI strategy validation error:', error);
    res.status(500).json({
      error: 'VALIDATION_FAILED',
      message: '策略验证失败，请稍后重试',
    });
  }
});

/**
 * GET /api/trading-bot/ai/templates
 * 
 * Get available strategy templates
 * 
 * Response:
 * - templates: Array<{ name, description, type }>
 */
router.get('/templates', (_req: Request, res: Response) => {
  try {
    const assistant = getAIStrategyAssistant();
    const templates = assistant.getTemplates();

    res.json({ templates });
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: '获取模板失败',
    });
  }
});

/**
 * GET /api/trading-bot/ai/templates/:type
 * 
 * Get a specific template configuration
 * 
 * Path params:
 * - type: string - Template type (trend_following, mean_reversion, momentum, breakout)
 * 
 * Query params:
 * - symbol?: string - Trading pair (default: WETH/USDC)
 * 
 * Response:
 * - config: StrategyConfig
 */
router.get('/templates/:type', (req: Request, res: Response) => {
  try {
    const { type } = req.params;
    const symbol = (req.query.symbol as string) || 'WETH/USDC';

    const assistant = getAIStrategyAssistant();
    const config = assistant.getTemplateConfig(type, symbol);

    if (!config) {
      return res.status(404).json({
        error: 'NOT_FOUND',
        message: `未找到模板: ${type}`,
        availableTypes: ['trend_following', 'mean_reversion', 'momentum', 'breakout'],
      });
    }

    res.json({ config });
  } catch (error) {
    console.error('Get template config error:', error);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: '获取模板配置失败',
    });
  }
});

/**
 * POST /api/trading-bot/ai/explain
 * 
 * Get a human-readable explanation of a strategy config
 * 
 * Request body:
 * - config: StrategyConfig
 * 
 * Response:
 * - explanation: StrategyExplanation
 */
router.post('/explain', async (req: Request, res: Response) => {
  try {
    const { config } = req.body;

    if (!config || typeof config !== 'object') {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: '请提供策略配置 (config)',
      });
    }

    // Generate explanation by running through the generate flow with a dummy prompt
    const assistant = getAIStrategyAssistant();
    
    // Validate first
    const validationResult = await assistant.validate({ config: config as StrategyConfig });
    
    if (!validationResult.valid) {
      return res.status(400).json({
        error: 'INVALID_CONFIG',
        message: '策略配置无效',
        errors: validationResult.errors,
      });
    }

    // Generate a simple explanation based on the config
    const result = await assistant.generate({
      prompt: '解释这个策略',
      symbol: (config as StrategyConfig).symbol,
      preferredTimeframe: (config as StrategyConfig).timeframe,
    });

    res.json({
      explanation: result.explanation,
      riskAssessment: validationResult.riskAssessment,
    });
  } catch (error) {
    console.error('Strategy explanation error:', error);
    res.status(500).json({
      error: 'EXPLANATION_FAILED',
      message: '生成解释失败',
    });
  }
});

export default router;
