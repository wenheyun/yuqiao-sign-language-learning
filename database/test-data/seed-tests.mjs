// 为“测试数据（非教学）”词条补充自测题，使用真实 MySQL 连接。
// 用法：node D:/Codex/sign-language-learning/database/test-data/seed-tests.mjs
// 只删除并重建带“【测试数据】”前缀的题目，不触碰未来的真实题目与学习数据。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(here, '../../server/.env');
process.loadEnvFile(envPath);
const require = createRequire(path.resolve(here, '../../server/package.json'));
const mysql = require('mysql2/promise');

const connection = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
});

try {
  const [words] = await connection.query(
    "SELECT id, word FROM sign_word WHERE description LIKE '测试数据（非教学）%' ORDER BY id",
  );
  if (words.length < 4) throw new Error(`测试词条不足 4 条（当前 ${words.length} 条），请先导入 words.csv`);

  await connection.beginTransaction();
  await connection.query("DELETE FROM sign_test WHERE question LIKE '【测试数据】%'");

  const placeholders = words.flatMap((word, index) => {
    const others = words.filter((item) => item.id !== word.id);
    const start = index % others.length;
    const distractors = [0, 1, 2].map((offset) => others[(start + offset * 3) % others.length].word);
    const options = [word.word, ...distractors];
    const question = `【测试数据】请选择词条“${word.word}”的名称（数据校验用）`;
    return [word.id, question, word.word, ...options];
  });
  const rowSql = words.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
  await connection.query(
    `INSERT INTO sign_test (word_id, question, answer, option_a, option_b, option_c, option_d) VALUES ${rowSql}`,
    placeholders,
  );
  await connection.commit();

  const [[counts]] = await connection.query(
    "SELECT COUNT(*) AS tests FROM sign_test WHERE question LIKE '【测试数据】%'",
  );
  console.log(`已重建测试自测题：${counts.tests} 道，覆盖 ${words.length} 个测试词条`);
} catch (error) {
  await connection.rollback().catch(() => {});
  throw error;
} finally {
  await connection.end();
}
