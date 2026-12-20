import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  IMAGE_INDEX_LENGTH,
  IMAGE_INDEX_META,
  recognizeVectors,
} from '../services/image-recognition.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { failure, success } from '../utils/response.js';

export const sign2textRouter = Router();

const MAX_VECTORS = 5;
const recogniseLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => failure(res, 400, '识图请求过于频繁，请稍后再试'),
});

function readVectors(body) {
  const raw = Array.isArray(body?.vectors)
    ? body.vectors
    : (Array.isArray(body?.vector) ? [body.vector] : null);
  if (!raw || !raw.length) throw new Error('请提供图像指纹 vectors');
  if (raw.length > MAX_VECTORS) throw new Error(`一次最多提交 ${MAX_VECTORS} 组图像指纹`);
  return raw.map((vector, index) => {
    if (!Array.isArray(vector) || vector.length !== IMAGE_INDEX_LENGTH) {
      throw new Error(`第 ${index + 1} 组图像指纹长度必须为 ${IMAGE_INDEX_LENGTH}`);
    }
    return vector.map((value) => {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0 || number > 255) {
        throw new Error('图像指纹数值必须在 0 到 255 之间');
      }
      return Math.round(number);
    });
  });
}

// 只接收浏览器算好的 32×32 灰度指纹，不接收、不保存原始图片。
sign2textRouter.get('/meta', (req, res) => success(res, {
  ...IMAGE_INDEX_META,
  mode: 'diagram-index',
  privacy: '仅接收浏览器计算的灰度指纹，原图不会上传或保存。',
  scope: '站内图示检索，不是通用真人手语照片识别。',
}));

sign2textRouter.post(['/', '/recognize'], recogniseLimiter, asyncHandler(async (req, res) => {
  let vectors;
  try {
    vectors = readVectors(req.body);
  } catch (error) {
    return failure(res, 400, error.message);
  }
  const result = recognizeVectors(vectors, { limit: 3 });
  return success(res, {
    implemented: true,
    mode: 'diagram-index',
    indexSize: IMAGE_INDEX_META.count,
    privacy: '仅接收灰度指纹，原图未上传。',
    ...result,
  });
}));