import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { categoryExists } from '../entities/category.entity.js';
import { listOperationLogs, writeOperationLog } from '../entities/operation-log.entity.js';
import {
  findUserById,
  listUsers,
  toPublicUser,
  updateUserRole,
} from '../entities/user.entity.js';
import {
  countWordsMissingImage,
  createWord,
  deleteWord,
  findWordById,
  findWordByWord,
  listWords,
  listWordsForExport,
  listWordsMissingImage,
  updateWord,
  updateWordImage,
} from '../entities/word.entity.js';
import { importWords } from '../entities/word-import.entity.js';
import { requireAdmin, requireAuth, requireEditor } from '../middleware/auth.js';
import { uploadsDir } from '../config/uploads.js';
import { PLACEHOLDER_IMAGE_URL, searchWordImage } from '../services/image-search.service.js';
import {
  isSafeCaptionUrl,
  isSafeImageUrl,
  isSafeVideoUrl,
  parseWordCsv,
  wordsToCsv,
} from '../services/word-csv.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { success } from '../utils/response.js';
import { assertText, readPagination, requireIntegerId } from '../utils/validation.js';

export const adminRouter = Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!file.originalname.toLowerCase().endsWith('.csv')) {
      return callback(new HttpError(400, '请上传CSV文件'));
    }
    return callback(null, true);
  },
});

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedExtension = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(extension);
    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.mimetype);
    if (!allowedExtension || !allowedMime) {
      return callback(new HttpError(400, '仅支持PNG、JPEG、WebP或GIF图片'));
    }
    return callback(null, true);
  },
});

function logAction(req, action, targetType, targetId, detail) {
  return writeOperationLog({
    user: req.user,
    action,
    targetType,
    targetId,
    detail,
    ip: req.ip || req.socket?.remoteAddress || '',
  });
}

function readOptionalText(value, name, max) {
  if (value === undefined || value === null || value === '') return '';
  return assertText(value, name, { min: 0, max });
}

async function readWordPayload(body) {
  const categoryId = requireIntegerId(body.categoryId, '分类ID');
  if (!(await categoryExists(categoryId))) throw new HttpError(400, '分类不存在');
  const word = assertText(body.word, '词条', { min: 1, max: 100 });
  const videoUrl = readOptionalText(body.videoUrl, '视频地址', 255);
  const imageUrl = readOptionalText(body.imageUrl, '图片地址', 500);
  const captionUrl = readOptionalText(body.captionUrl, '字幕地址', 500);
  const description = readOptionalText(body.description, '词条释义', 10000);
  const difficulty = Number(body.difficulty);
  if (![1, 2, 3].includes(difficulty)) throw new HttpError(400, '难度必须为1、2或3');
  if (videoUrl && !isSafeVideoUrl(videoUrl)) {
    throw new HttpError(400, '视频地址必须为安全站内路径或HTTPS地址');
  }
  if (imageUrl && !isSafeImageUrl(imageUrl)) {
    throw new HttpError(400, '图片地址必须为站内或HTTPS图片（png/jpg/webp/gif/svg）');
  }
  if (captionUrl && !isSafeCaptionUrl(captionUrl)) {
    throw new HttpError(400, '字幕地址必须为安全站内或HTTPS的.vtt文件');
  }
  return { categoryId, word, videoUrl, imageUrl, captionUrl, description, difficulty };
}

function detectImageType(buffer) {
  if (buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return 'gif';
  }
  if (buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  return null;
}

adminRouter.get(
  '/sign-words',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const categoryId = req.query.categoryId === undefined
      ? undefined
      : requireIntegerId(req.query.categoryId, '分类ID');
    let difficulty;
    if (req.query.difficulty !== undefined) {
      difficulty = Number(req.query.difficulty);
      if (![1, 2, 3].includes(difficulty)) throw new HttpError(400, '难度必须为1、2或3');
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
  }),
);

adminRouter.get(
  '/sign-words/export',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const rows = await listWordsForExport();
    const csv = wordsToCsv(rows);
    const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    await logAction(req, 'word.export', 'sign_word', `csv-${stamp}`, `导出全部 ${rows.length} 条词条为CSV`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sign-words-${stamp}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(csv);
  }),
);

adminRouter.post(
  '/sign-words/import',
  requireAuth,
  requireEditor,
  csvUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, '请选择字段名为file的CSV文件');
    const rows = parseWordCsv(req.file.buffer);
    const result = await importWords(rows);
    await logAction(
      req,
      'word.import',
      'sign_word',
      req.file.originalname,
      `导入CSV：共 ${result.totalRows} 行，新增 ${result.insertedCount} 条，更新 ${result.updatedCount} 条`,
    );
    return success(res, result);
  }),
);

adminRouter.post(
  '/uploads/image',
  requireAuth,
  requireEditor,
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, '请选择字段名为image的图片文件');
    const type = detectImageType(req.file.buffer);
    if (!type) throw new HttpError(400, '图片内容不是支持的PNG、JPEG、WebP或GIF格式');
    const fileName = `${Date.now()}-${crypto.randomUUID()}.${type}`;
    await fs.writeFile(path.join(uploadsDir, fileName), req.file.buffer, { flag: 'wx' });
    const url = `/uploads/${fileName}`;
    await logAction(req, 'word.image_upload', 'upload', fileName, `上传词条图片 ${fileName}，大小 ${req.file.size} 字节`);
    return success(res, {
      url,
      fileName,
      size: req.file.size,
    });
  }),
);

// 自动配图：先联网检索，失败或链接不可用时回退到统一占位图，再由管理员手动替换。
async function assignAutoImage(wordRow) {
  let found = null;
  try {
    found = await searchWordImage(wordRow.word);
  } catch (error) {
    console.error('[auto-image-failed]', wordRow.id, error.message);
  }
  const imageUrl = found?.imageUrl || PLACEHOLDER_IMAGE_URL;
  const word = await updateWordImage(wordRow.id, imageUrl);
  return { word, found };
}

adminRouter.post(
  '/sign-words/auto-images',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const limit = Number(req.body.limit ?? 5);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
      throw new HttpError(400, 'limit必须为1至10的整数');
    }
    const rows = await listWordsMissingImage(limit);
    const items = new Array(rows.length);
    let cursor = 0;
    // 两路并发即可，避免对搜索源造成过大压力。
    const worker = async () => {
      while (cursor < rows.length) {
        const index = cursor;
        cursor += 1;
        const { word, found } = await assignAutoImage(rows[index]);
        items[index] = {
          id: word.id,
          word: word.word,
          imageUrl: word.imageUrl,
          matched: Boolean(found),
          sourcePage: found?.pageUrl || '',
        };
      }
    };
    await Promise.all([worker(), worker()]);
    const fallbackCount = items.filter((item) => !item.matched).length;
    const matchedCount = items.length - fallbackCount;
    const remaining = await countWordsMissingImage();
    await logAction(
      req,
      'word.auto_image',
      'sign_word',
      'batch',
      `批量自动配图：处理 ${items.length} 条，命中 ${matchedCount} 条，回退占位 ${fallbackCount} 条`,
    );
    return success(res, {
      processed: items.length,
      matchedCount,
      fallbackCount,
      remaining,
      items,
    });
  }),
);

adminRouter.post(
  '/sign-words/:id/auto-image',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const id = requireIntegerId(req.params.id, '词条ID');
    const existing = await findWordById(id);
    if (!existing) throw new HttpError(400, '词条不存在');
    const { word, found } = await assignAutoImage(existing);
    const host = found ? new URL(found.imageUrl).hostname : '';
    await logAction(
      req,
      'word.auto_image',
      'sign_word',
      id,
      found
        ? `自动配图「${word.word}」：命中网络图片 ${host}`
        : `自动配图「${word.word}」：未命中，使用统一占位图`,
    );
    return success(res, {
      word,
      matched: Boolean(found),
      imageUrl: word.imageUrl,
      sourcePage: found?.pageUrl || '',
      query: found?.query || '',
    });
  }),
);

adminRouter.post(
  '/sign-words',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const payload = await readWordPayload(req.body);
    if (await findWordByWord(payload.word)) throw new HttpError(400, '词条已存在');
    let word = await createWord(payload);
    // 新增词条没有填写图片时，自动检索一次网络示意图；失败则写入统一占位图，之后仍可手动替换。
    if (!payload.imageUrl) {
      const auto = await assignAutoImage(word);
      word = auto.word;
      await logAction(
        req,
        'word.auto_image',
        'sign_word',
        word.id,
        auto.found ? `新增词条自动配图「${word.word}」` : `新增词条「${word.word}」未找到图片，使用统一占位图`,
      );
    }
    await logAction(req, 'word.create', 'sign_word', word.id, `新增词条「${word.word}」`);
    return success(res, { word });
  }),
);

adminRouter.get(
  '/sign-words/:id',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const id = requireIntegerId(req.params.id, '词条ID');
    const word = await findWordById(id);
    if (!word) throw new HttpError(400, '词条不存在');
    return success(res, { word });
  }),
);

adminRouter.put(
  '/sign-words/:id',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const id = requireIntegerId(req.params.id, '词条ID');
    const existing = await findWordById(id);
    if (!existing) throw new HttpError(400, '词条不存在');
    const payload = await readWordPayload(req.body);
    const duplicate = await findWordByWord(payload.word);
    if (duplicate && duplicate.id !== id) throw new HttpError(400, '词条已存在');
    const word = await updateWord(id, payload);
    await logAction(req, 'word.update', 'sign_word', id, `修改词条「${word.word}」`);
    return success(res, { word });
  }),
);

adminRouter.delete(
  '/sign-words/:id',
  requireAuth,
  requireEditor,
  asyncHandler(async (req, res) => {
    const id = requireIntegerId(req.params.id, '词条ID');
    const existing = await findWordById(id);
    if (!existing) throw new HttpError(400, '词条不存在');
    await deleteWord(id);
    await logAction(req, 'word.delete', 'sign_word', id, `删除词条「${existing.word}」及其关联自测题`);
    return success(res, { deletedId: id });
  }),
);

adminRouter.get(
  '/logs',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const pagination = readPagination(req.query);
    const action = readOptionalText(req.query.action, '操作类型', 50);
    const keyword = readOptionalText(req.query.keyword, '关键词', 50);
    const result = await listOperationLogs({ ...pagination, action, keyword });
    return success(res, {
      list: result.list,
      page: pagination.page,
      pageSize: pagination.pageSize,
      total: result.total,
    });
  }),
);

adminRouter.get(
  '/users',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const pagination = readPagination(req.query);
    const keyword = readOptionalText(req.query.keyword, '关键词', 50);
    const role = readOptionalText(req.query.role, '角色', 20);
    if (role && !['user', 'sub_admin', 'admin'].includes(role)) {
      throw new HttpError(400, '角色筛选必须为user、sub_admin或admin');
    }
    const result = await listUsers({ ...pagination, keyword, role });
    return success(res, {
      list: result.list,
      page: pagination.page,
      pageSize: pagination.pageSize,
      total: result.total,
    });
  }),
);

adminRouter.put(
  '/users/:id/role',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = requireIntegerId(req.params.id, '用户ID');
    const role = assertText(req.body.role, '角色', { min: 1, max: 20 });
    if (!['user', 'sub_admin'].includes(role)) {
      throw new HttpError(400, '角色只能调整为普通用户或子管理员');
    }
    if (id === req.user.id) throw new HttpError(400, '不能修改自己的角色');
    const target = await findUserById(id);
    if (!target) throw new HttpError(400, '用户不存在');
    if (target.role === 'admin') throw new HttpError(400, '主管理员角色不能在后台修改');
    if (target.role === role) return success(res, { user: toPublicUser(target) });

    const user = await updateUserRole(id, role);
    const roleName = role === 'sub_admin' ? '子管理员' : '普通用户';
    await logAction(
      req,
      'user.role_update',
      'user',
      id,
      `将账号「${target.username}」的角色调整为${roleName}`,
    );
    return success(res, { user });
  }),
);
