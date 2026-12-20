import { Router } from 'express';
import { findWordById } from '../entities/word.entity.js';
import {
  listFavorites,
  listLearningProgress,
  setCollected,
  setLearned,
} from '../entities/progress.entity.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { success } from '../utils/response.js';
import { readBoolean, readPagination, requireIntegerId } from '../utils/validation.js';

export const progressRouter = Router();
export const favoriteRouter = Router();

progressRouter.use(requireAuth);
favoriteRouter.use(requireAuth);

async function requireWord(wordId) {
  const word = await findWordById(wordId);
  if (!word) throw new HttpError(400, '词条不存在');
}

progressRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = readPagination(req.query);
  const result = await listLearningProgress({ userId: req.user.id, ...pagination });
  return success(res, {
    list: result.list,
    page: pagination.page,
    pageSize: pagination.pageSize,
    total: result.total,
  });
}));

progressRouter.put('/:wordId', asyncHandler(async (req, res) => {
  const wordId = requireIntegerId(req.params.wordId, '词条ID');
  const isLearned = readBoolean(req.body.isLearned, 'isLearned');
  await requireWord(wordId);
  const state = await setLearned(req.user.id, wordId, isLearned);
  return success(res, { state });
}));

favoriteRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = readPagination(req.query);
  const result = await listFavorites({ userId: req.user.id, ...pagination });
  return success(res, {
    list: result.list,
    page: pagination.page,
    pageSize: pagination.pageSize,
    total: result.total,
  });
}));

favoriteRouter.put('/:wordId', asyncHandler(async (req, res) => {
  const wordId = requireIntegerId(req.params.wordId, '词条ID');
  const isCollect = readBoolean(req.body.isCollect, 'isCollect');
  await requireWord(wordId);
  const state = await setCollected(req.user.id, wordId, isCollect);
  return success(res, { state });
}));
