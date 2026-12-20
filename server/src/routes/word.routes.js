import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { findWordById, listWords, updateWordImage } from '../entities/word.entity.js';
import { isPlaceholderImageUrl, searchWordImage } from '../services/image-search.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { failure, success } from '../utils/response.js';
import { assertText, readPagination, requireIntegerId } from '../utils/validation.js';

export const wordRouter = Router();

// 页面按需补图是公开操作，但会触发外部搜索，因此限制频率并做失败缓存。
const autoImageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => failure(res, 400, '图片检索过于频繁，请稍后再试'),
});

const AUTO_IMAGE_FAILURE_TTL_MS = 10 * 60 * 1000;
const AUTO_IMAGE_CONCURRENCY = 2;
const autoImageFailures = new Map();
const autoImagePending = new Map();
let activeAutoImages = 0;
const autoImageWaiters = [];

function acquireAutoImageSlot() {
  return new Promise((resolve) => {
    if (activeAutoImages < AUTO_IMAGE_CONCURRENCY) {
      activeAutoImages += 1;
      resolve();
      return;
    }
    autoImageWaiters.push(resolve);
  });
}

function releaseAutoImageSlot() {
  const next = autoImageWaiters.shift();
  if (next) next();
  else activeAutoImages -= 1;
}

async function resolvePublicWordImage(word) {
  await acquireAutoImageSlot();
  try {
    let found = null;
    try {
      found = await searchWordImage(word.word);
    } catch (error) {
      console.error('[auto-image-public-failed]', word.id, error.message);
    }
    if (found) {
      try {
        const updated = await updateWordImage(word.id, found.imageUrl);
        autoImageFailures.delete(word.id);
        return {
          imageUrl: updated.imageUrl,
          matched: true,
          cached: false,
          sourcePage: found.pageUrl,
        };
      } catch (error) {
        console.error('[auto-image-save-failed]', word.id, error.message);
      }
    }
    autoImageFailures.set(word.id, Date.now());
    return {
      imageUrl: word.imageUrl,
      matched: false,
      cached: false,
      sourcePage: '',
    };
  } finally {
    releaseAutoImageSlot();
  }
}

wordRouter.get('/', asyncHandler(async (req, res) => {
  const categoryId = req.query.categoryId === undefined
    ? undefined
    : requireIntegerId(req.query.categoryId, '分类ID');
  let difficulty;
  if (req.query.difficulty !== undefined) {
    difficulty = Number(req.query.difficulty);
    if (![1, 2, 3].includes(difficulty)) {
      throw new HttpError(400, '难度必须为1、2或3');
    }
  }
  const keyword = req.query.keyword === undefined
    ? ''
    : assertText(req.query.keyword, '关键词', { min: 1, max: 50 });
  const pagination = readPagination(req.query);
  const result = await listWords({ categoryId, difficulty, keyword, ...pagination });
  return success(res, {
    list: result.list,
    page: pagination.page,
    pageSize: pagination.pageSize,
    total: result.total,
  });
}));

// 学习页/自测页遇到占位图时按需补图：命中后写回数据库，失败只做短期缓存，不写入占位图。
wordRouter.get('/:id/auto-image', autoImageLimiter, asyncHandler(async (req, res) => {
  const id = requireIntegerId(req.params.id, '词条ID');
  const word = await findWordById(id);
  if (!word) throw new HttpError(400, '词条不存在');
  if (!isPlaceholderImageUrl(word.imageUrl)) {
    return success(res, { imageUrl: word.imageUrl, matched: true, cached: true, sourcePage: '' });
  }
  const failedAt = autoImageFailures.get(id);
  if (failedAt && Date.now() - failedAt < AUTO_IMAGE_FAILURE_TTL_MS) {
    return success(res, { imageUrl: word.imageUrl, matched: false, cached: true, sourcePage: '' });
  }
  let task = autoImagePending.get(id);
  if (!task) {
    task = resolvePublicWordImage(word);
    autoImagePending.set(id, task);
    task.finally(() => autoImagePending.delete(id)).catch(() => {});
  }
  return success(res, await task);
}));

wordRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = requireIntegerId(req.params.id, '词条ID');
  const word = await findWordById(id);
  if (!word) throw new HttpError(400, '词条不存在');
  return success(res, { word });
}));
