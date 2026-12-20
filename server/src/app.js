import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import { authRouter } from './routes/auth.routes.js';
import { categoryRouter } from './routes/category.routes.js';
import { wordRouter } from './routes/word.routes.js';
import { progressRouter, favoriteRouter } from './routes/learning.routes.js';
import { testRouter } from './routes/test.routes.js';
import { translateRouter } from './routes/translate.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { sign2textRouter } from './routes/sign2text.routes.js';
import { statsRouter } from './routes/stats.routes.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { uploadsDir } from './config/uploads.js';
import { getStoredFile } from './services/file-store.service.js';
import { asyncHandler } from './utils/async-handler.js';

export const app = express();

app.disable('x-powered-by');
// 仅在反向代理后读取来源IP用于操作日志；权限仍由令牌和数据库角色决定。
app.set('trust proxy', 1);
// Element Plus 会注入内联样式，授权素材可能来自外部 HTTPS 媒体源；
// 这里只放开样式与媒体所需的最小指令，脚本仍然只允许同源、禁用 unsafe-eval。
app.use(helmet({
  // 前端可能部署在独立站点域，词条图片需允许跨站以普通图片方式加载。
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      fontSrc: ["'self'", 'data:', 'https:'],
      mediaSrc: ["'self'", 'https:'],
      manifestSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      baseUri: ["'self'"],
    },
  },
}));
app.use(cors({
  origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(','),
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  // JSON null 按空对象处理，避免参数校验阶段出现空引用。
  if (req.body === null || req.body === undefined) req.body = {};
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/sign-words', wordRouter);
app.use('/api/progress', progressRouter);
app.use('/api/favorites', favoriteRouter);
app.use('/api/tests', testRouter);
app.use('/api/translate', translateRouter);
app.use('/api/admin', adminRouter);
app.use('/api/stats', statsRouter);
app.use('/api/sign2text', sign2textRouter);

// 词条图片上传目录。文件名为服务端随机生成，可安全长缓存；不提供目录列表。
app.get('/uploads/:fileName', asyncHandler(async (req, res, next) => {
  if (!/^[a-zA-Z0-9._-]+$/.test(req.params.fileName)) return next();
  const file = await getStoredFile(req.params.fileName);
  if (!file) return next();
  res.set({
    'Content-Type': file.content_type,
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  return res.send(file.content);
}));
app.use('/uploads', express.static(uploadsDir, {
  index: false,
  dotfiles: 'deny',
  maxAge: '7d',
  immutable: true,
}));

// 可选：同域托管前端构建产物。仅当 CLIENT_DIST_DIR 指向真实目录时启用，
// 本地开发（Vite 5173）不受影响；/api 路由优先注册，静态兜底不会吞掉接口。
const distDir = process.env.CLIENT_DIST_DIR
  ? path.resolve(process.env.CLIENT_DIST_DIR)
  : '';
if (distDir && fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    index: 'index.html',
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (path.basename(filePath) === 'index.html') {
        res.setHeader('Cache-Control', 'no-cache');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
    },
  }));
  app.get(/^\/(?!api(?:\/|$)).*/, (req, res, next) => {
    if (req.method !== 'GET') return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);
