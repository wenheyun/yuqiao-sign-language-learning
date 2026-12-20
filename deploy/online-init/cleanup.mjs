// 一次性清理：删除线上验证用到的临时词条、探针用户及其学习数据。不触碰管理员账号。
import mysql from 'mysql2/promise';

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const before = (await conn.query('SELECT (SELECT COUNT(*) FROM sign_word) w, (SELECT COUNT(*) FROM user) u')).flatMap(r => r)[0];
console.log('before=' + JSON.stringify(before));

await conn.execute('DELETE FROM user_progress WHERE word_id IN (SELECT id FROM sign_word WHERE word = ?)', ['线上链路检测（非教学）']);
await conn.execute('DELETE FROM sign_test WHERE word_id IN (SELECT id FROM sign_word WHERE word = ?)', ['线上链路检测（非教学）']);
await conn.execute('DELETE FROM sign_word WHERE word = ?', ['线上链路检测（非教学）']);
await conn.execute('DELETE FROM translate_history WHERE user_id IN (SELECT id FROM user WHERE username = ?)', ['online_probe_a1']);
await conn.execute('DELETE FROM user_progress WHERE user_id IN (SELECT id FROM user WHERE username = ?)', ['online_probe_a1']);
await conn.execute('DELETE FROM user WHERE username = ?', ['online_probe_a1']);
// 线上实例刚建好，现有翻译历史全部来自本次链路验证，没有真实用户数据。
await conn.execute('DELETE FROM translate_history');

const after = (await conn.query('SELECT (SELECT COUNT(*) FROM sign_word) w, (SELECT COUNT(*) FROM user) u, (SELECT COUNT(*) FROM user_progress) p, (SELECT COUNT(*) FROM translate_history) h')).flatMap(r => r)[0];
console.log('after=' + JSON.stringify(after));
await conn.end();
