/**
 * Trading Bot Routes - Re-export all routes
 */

import { Router } from 'express';
import strategyRoutes from './strategy.js';
import marketRoutes from './market.js';
import orderRoutes from './order.js';
import aiRoutes from './ai.js';

const router = Router();

// Mount routes
router.use('/strategies', strategyRoutes);
router.use('/strategy-runs', strategyRoutes); // For /strategy-runs/:runId/stop
router.use('/market', marketRoutes);
router.use('/orders', orderRoutes);
router.use('/positions', orderRoutes); // For /positions endpoint
router.use('/quick-presets', orderRoutes); // For /quick-presets endpoints
router.use('/ai', aiRoutes); // AI Strategy Assistant

// Health check
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'trading-bot' });
});

export default router;
