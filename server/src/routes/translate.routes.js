import { Router } from 'express';
import {
  createTranslationHistory,
  listTranslationHistory,
  listTranslationWords,
} from '../entities/translation.entity.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { splitTextToSigns } from '../services/text-to-sign.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { success } from '../utils/response.js';
import { assertText, readPagination } from '../utils/validation.js';

export const translateRouter = Router();

// 游客也能使用整句翻译；只有登录用户的翻译结果写入历史。
translateRouter.post('/', optionalAuth, asyncHandler(async (req, res) => {
  const text = assertText(req.body.text, '待翻译文本', { min: 1, max: 200 });
  const words = await listTranslationWords();
  const result = splitTextToSigns(text, words);
  const historyId = req.user
    ? await createTranslationHistory(req.user.id, text, result)
    : null;
  return success(res, {
    historyId,
    saved: Boolean(req.user),
    inputText: text,
    ...result,
  });
}));

translateRouter.get('/history', requireAuth, asyncHandler(async (req, res) => {
  const pagination = readPagination(req.query);
  const result = await listTranslationHistory(req.user.id, pagination);
  return success(res, {
    list: result.list,
    page: pagination.page,
    pageSize: pagination.pageSize,
    total: result.total,
  });
}));