/**
 * Strategy Management API Routes
 * 
 * CRUD operations for strategies, backtest, paper/live trading
 * Requirements: 5.1-5.5, 6.1-6.6, 7.1-7.4
 */

import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import type {
  StrategyConfig,
  StrategyStatus,
  Strategy,
  StrategyRun,
  BacktestParams,
} from '../types/index.js';
import {
  getStrategyEngine,
  getBacktestEngine,
  getPaperTradingEngine,
  getStrategyConfigValidator,
  getKlineAggregator,
} from '../services/index.js';

const router = Router();

// In-memory storage (replace with database in production)
const strategies: Map<string, Strategy> = new Map();
const strategyRuns: Map<string, StrategyRun> = new Map();

// Middleware to validate user authentication
const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing x-user-id header' });
    return;
  }
  (req as any).userId = userId;
  next();
};

/**
 * POST /api/strategies - Create a new strategy
 */
router.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { name, type = 'rule', config } = req.body as {
      name: string;
      type?: 'rule' | 'grid' | 'dca';
      config: StrategyConfig;
    };

    if (!name || !config) {
      res.status(400).json({ error: 'Bad Request', message: 'name and config are required' });
      return;
    }

    // Validate strategy config
    const validator = getStrategyConfigValidator();
    const validation = validator.validate(config);
    if (!validation.valid) {
      // 构建更详细的错误信息
      const errorMessages = validation.errors.map(e => {
        let msg = e.message;
        if (e.suggestion) {
          msg += ` (${e.suggestion})`;
        }
        return msg;
      });
      
      res.status(400).json({
        error: 'Invalid Config',
        message: errorMessages.join('; ') || 'Strategy configuration validation failed',
        details: validation.errors,
      });
      return;
    }

    const strategy: Strategy = {
      id: uuidv4(),
      userId,
      name,
      type,
      status: 'draft',
      config,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    strategies.set(strategy.id, strategy);

    res.status(201).json(strategy);
  } catch (error) {
    console.error('Error creating strategy:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/strategies - List user's strategies
 */
router.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { status, type } = req.query;

    let userStrategies = Array.from(strategies.values())
      .filter(s => s.userId === userId);

    if (status) {
      userStrategies = userStrategies.filter(s => s.status === status);
    }
    if (type) {
      userStrategies = userStrategies.filter(s => s.type === type);
    }

    // Sort by updatedAt descending
    userStrategies.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    res.json(userStrategies);
  } catch (error) {
    console.error('Error listing strategies:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/strategies/runs - List strategy runs
 * NOTE: This route MUST be defined BEFORE /:id to avoid route conflicts
 */
router.get('/runs', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { strategyId, mode, status } = req.query;

    let runs = Array.from(strategyRuns.values());

    // Filter by user's strategies
    const userStrategyIds = new Set(
      Array.from(strategies.values())
        .filter(s => s.userId === userId)
        .map(s => s.id)
    );
    runs = runs.filter(r => userStrategyIds.has(r.strategyId));

    if (strategyId) {
      runs = runs.filter(r => r.strategyId === strategyId);
    }
    if (mode) {
      runs = runs.filter(r => r.mode === mode);
    }
    if (status) {
      runs = runs.filter(r => r.status === status);
    }

    // Sort by startedAt descending
    runs.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

    res.json(runs);
  } catch (error) {
    console.error('Error listing strategy runs:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * GET /api/strategies/:id - Get strategy by ID
 */
router.get('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    res.json(strategy);
  } catch (error) {
    console.error('Error getting strategy:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * PUT /api/strategies/:id - Update strategy
 */
router.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    const { name, config } = req.body;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    // Can only update draft strategies
    if (strategy.status !== 'draft' && strategy.status !== 'stopped') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Can only update draft or stopped strategies',
      });
      return;
    }

    // Validate new config if provided
    if (config) {
      const validator = getStrategyConfigValidator();
      const validation = validator.validate(config);
      if (!validation.valid) {
        // 构建更详细的错误信息
        const errorMessages = validation.errors.map(e => {
          let msg = e.message;
          if (e.suggestion) {
            msg += ` (${e.suggestion})`;
          }
          return msg;
        });
        
        res.status(400).json({
          error: 'Invalid Config',
          message: errorMessages.join('; ') || 'Strategy configuration validation failed',
          details: validation.errors,
        });
        return;
      }
      strategy.config = config;
      strategy.version += 1;
    }

    if (name) {
      strategy.name = name;
    }

    strategy.updatedAt = new Date();
    strategies.set(id, strategy);

    res.json(strategy);
  } catch (error) {
    console.error('Error updating strategy:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * DELETE /api/strategies/:id - Delete strategy
 */
router.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    // Can only delete draft or stopped strategies
    if (strategy.status !== 'draft' && strategy.status !== 'stopped') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Can only delete draft or stopped strategies',
      });
      return;
    }

    strategies.delete(id);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting strategy:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/strategies/:id/backtest - Run backtest
 */
router.post('/:id/backtest', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    const {
      startTime,
      endTime,
      initialBalance = 10000,
      feeRate = 30,
      slippage = 10,
    } = req.body;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    if (!startTime || !endTime) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'startTime and endTime are required',
      });
      return;
    }

    // Update strategy status
    strategy.status = 'backtest';
    strategy.updatedAt = new Date();

    // Get historical K-lines
    const [tokenIn, tokenOut] = strategy.config.symbol.split('/');
    const klineAggregator = getKlineAggregator();
    const klines = await klineAggregator.getKlines(
      tokenIn as `0x${string}`,
      tokenOut as `0x${string}`,
      1, // Default to mainnet
      strategy.config.timeframe,
      1000,
      startTime,
      endTime
    );

    // Run backtest
    const backtestEngine = getBacktestEngine();
    const params: BacktestParams = {
      strategyConfig: strategy.config,
      startTime,
      endTime,
      initialBalance,
      feeRate,
      slippage,
    };

    const result = await backtestEngine.run(params, klines);

    // Reset status to draft after backtest
    strategy.status = 'draft';
    strategy.updatedAt = new Date();

    res.json(result);
  } catch (error) {
    console.error('Error running backtest:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/strategies/:id/paper/start - Start paper trading
 */
router.post('/:id/paper/start', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    const { initialBalance = 10000 } = req.body;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    // Check valid transition
    const engine = getStrategyEngine();
    if (!engine.canTransition(strategy.status, 'paper')) {
      res.status(400).json({
        error: 'Bad Request',
        message: `Cannot transition from ${strategy.status} to paper`,
        validTransitions: engine.getValidTransitions(strategy.status),
      });
      return;
    }

    // Create strategy run
    const run: StrategyRun = {
      id: uuidv4(),
      strategyId: id,
      mode: 'paper',
      status: 'running',
      startedAt: new Date(),
      lastHeartbeat: new Date(),
    };

    strategyRuns.set(run.id, run);

    // Initialize paper trading
    const paperEngine = getPaperTradingEngine();
    paperEngine.startRun(run, strategy.config, initialBalance);

    // Update strategy status
    strategy.status = 'paper';
    strategy.updatedAt = new Date();

    res.json({ strategy, run });
  } catch (error) {
    console.error('Error starting paper trading:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/strategies/:id/live/start - Start live trading
 */
router.post('/:id/live/start', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const strategy = strategies.get(id);
    if (!strategy) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy not found' });
      return;
    }

    if (strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    // Check valid transition
    const engine = getStrategyEngine();
    if (!engine.canTransition(strategy.status, 'live')) {
      res.status(400).json({
        error: 'Bad Request',
        message: `Cannot transition from ${strategy.status} to live`,
        validTransitions: engine.getValidTransitions(strategy.status),
      });
      return;
    }

    // Check paper trading time gate
    const paperEngine = getPaperTradingEngine();
    const paperRuns = Array.from(strategyRuns.values())
      .filter(r => r.strategyId === id && r.mode === 'paper');
    
    const totalPaperTime = paperRuns.reduce((sum, run) => {
      const endTime = run.stoppedAt?.getTime() || Date.now();
      return sum + (endTime - run.startedAt.getTime());
    }, 0);

    const minPaperTimeMs = 24 * 60 * 60 * 1000; // 24 hours
    if (totalPaperTime < minPaperTimeMs) {
      const remainingHours = Math.ceil((minPaperTimeMs - totalPaperTime) / (60 * 60 * 1000));
      res.status(400).json({
        error: 'Time Gate',
        message: `Need ${remainingHours} more hours of paper trading before going live`,
        paperTradingHours: Math.floor(totalPaperTime / (60 * 60 * 1000)),
        requiredHours: 24,
      });
      return;
    }

    // Create strategy run
    const run: StrategyRun = {
      id: uuidv4(),
      strategyId: id,
      mode: 'live',
      status: 'running',
      startedAt: new Date(),
      lastHeartbeat: new Date(),
    };

    strategyRuns.set(run.id, run);

    // Initialize strategy engine
    engine.initializeRun(run, strategy.config);

    // Update strategy status
    strategy.status = 'live';
    strategy.updatedAt = new Date();

    res.json({ strategy, run });
  } catch (error) {
    console.error('Error starting live trading:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

/**
 * POST /api/strategy-runs/:runId/stop - Stop a running strategy
 */
router.post('/runs/:runId/stop', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).userId;
    const { runId } = req.params;

    const run = strategyRuns.get(runId);
    if (!run) {
      res.status(404).json({ error: 'Not Found', message: 'Strategy run not found' });
      return;
    }

    const strategy = strategies.get(run.strategyId);
    if (!strategy || strategy.userId !== userId) {
      res.status(403).json({ error: 'Forbidden', message: 'Access denied' });
      return;
    }

    if (run.status !== 'running') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Strategy run is not running',
      });
      return;
    }

    // Stop the run
    run.status = 'stopped';
    run.stoppedAt = new Date();

    // Cleanup based on mode
    if (run.mode === 'paper') {
      const paperEngine = getPaperTradingEngine();
      paperEngine.stopRun(runId);
    } else {
      const engine = getStrategyEngine();
      engine.cleanupRun(runId);
    }

    // Update strategy status
    strategy.status = 'stopped';
    strategy.updatedAt = new Date();

    res.json({ strategy, run });
  } catch (error) {
    console.error('Error stopping strategy:', error);
    res.status(500).json({ error: 'Internal Server Error', message: (error as Error).message });
  }
});

export default router;
