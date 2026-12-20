import 'dotenv/config';
import { app } from './app.js';
import { db } from './config/db.js';

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET必须配置为至少32个字符的随机字符串');
  }

  await db.query('SELECT 1');
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    console.log(`手语学习后端已启动：http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error(`服务启动失败：${error.message}`);
  process.exitCode = 1;
});
