import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

// 上传文件保存在服务端本地目录。容器部署需为该目录挂载持久卷，否则重新部署会丢失。
export const uploadsDir = path.resolve(currentDir, '../../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
