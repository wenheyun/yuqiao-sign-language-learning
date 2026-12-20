import { Router } from 'express';
import { listCategories } from '../entities/category.entity.js';
import { asyncHandler } from '../utils/async-handler.js';
import { success } from '../utils/response.js';

export const categoryRouter = Router();

categoryRouter.get('/', asyncHandler(async (req, res) => {
  const list = await listCategories();
  return success(res, { list });
}));
