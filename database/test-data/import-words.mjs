// 通过真实的管理员 CSV 导入接口写入测试词条，避免绕过权限与校验逻辑。
// 用法：先启动本地 Express，再在任意目录执行
//   node D:/Codex/sign-language-learning/database/test-data/import-words.mjs
// 需要 server/.env 中已有管理员账号；脚本不会打印密码或令牌。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(here, '../../server/.env');
process.loadEnvFile(envPath);

const apiBase = (process.env.API_BASE || 'http://127.0.0.1:3000/api').replace(/\/$/, '');
const csvPath = path.join(here, 'words.csv');

async function readJson(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body?.data?.errors ? `；${body.data.errors.map((item) => `第${item.row}行 ${item.message}`).join('；')}` : '';
    throw new Error(`${response.status} ${body?.msg || '请求失败'}${detail}`);
  }
  return body;
}

const loginResponse = await fetch(`${apiBase}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: process.env.ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD,
  }),
});
const login = await readJson(loginResponse);
if (login.code !== 200 || !login.data?.token) throw new Error(`管理员登录失败：${login.msg}`);
if (login.data.user?.role !== 'admin') throw new Error('当前账号不是管理员');

const csv = fs.readFileSync(csvPath);
const form = new FormData();
form.append('file', new Blob([csv], { type: 'text/csv' }), 'test-words.csv');

const importResponse = await fetch(`${apiBase}/admin/sign-words/import`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${login.data.token}` },
  body: form,
});
const result = await readJson(importResponse);
console.log(JSON.stringify({ code: result.code, msg: result.msg, data: result.data }, null, 2));
