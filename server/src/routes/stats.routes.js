import { Router } from 'express';
import { getLearningStats } from '../entities/stats.entity.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';
import { success } from '../utils/response.js';

export const statsRouter = Router();
statsRouter.use(requireAuth);

statsRouter.get('/overview', asyncHandler(async (req, res) => {
  const stats = await getLearningStats(req.user.id);
  return success(res, { stats });
}));
