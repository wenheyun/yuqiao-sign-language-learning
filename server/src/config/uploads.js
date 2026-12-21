import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

// 上传文件保存在服务端本地目录。容器部署需为该目录挂载持久卷，否则重新部署会丢失。
// 无服务器平台使用临时目录；持久图片已由 stored_file 表提供。
export const uploadsDir = process.env.UPLOADS_DIR
  || (process.env.NETLIFY ? path.join('/tmp', 'uploads') : path.resolve(currentDir, '../../uploads'));
fs.mkdirSync(uploadsDir, { recursive: true });
