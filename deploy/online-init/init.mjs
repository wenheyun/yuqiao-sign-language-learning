// 一次性线上初始化脚本：只在 Railway 等托管 MySQL 上运行一次。
// 与本地 LOCAL_DEPLOYMENT.md 第 3 节等价：建库建表 + 最小权限应用账号 + 管理员账号。
// 不删除任何已有数据；已存在的表、账号和管理员会被跳过并给出提示。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

const required = ['MYSQLHOST', 'MYSQLROOTUSER', 'MYSQLROOTPASSWORD', 'DB_NAME', 'APP_DB_USER', 'APP_DB_PASSWORD', 'ADMIN_USERNAME', 'ADMIN_PASSWORD'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`缺少环境变量 ${key}`);
    process.exit(1);
  }
}
if (process.env.ADMIN_PASSWORD.length < 12 || process.env.ADMIN_PASSWORD.length > 72) {
  console.error('ADMIN_PASSWORD 长度必须在 12 到 72 之间');
  process.exit(1);
}
if (!/^[A-Za-z0-9_]+$/.test(process.env.ADMIN_USERNAME)) {
  console.error('ADMIN_USERNAME 只能包含字母、数字和下划线');
  process.exit(1);
}

const dbName = process.env.DB_NAME;
const appUser = process.env.APP_DB_USER;

const root = await mysql.createConnection({
  host: process.env.MYSQLHOST,
  port: Number(process.env.MYSQLPORT || 3306),
  user: process.env.MYSQLROOTUSER,
  password: process.env.MYSQLROOTPASSWORD,
  multipleStatements: true,
});

await root.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);

const [tables] = await root.execute(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?',
  [dbName],
);
if (tables[0].n === 0) {
  const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8').replace(/^USE .*$/m, `USE \`${dbName}\`;`);
  await root.query(sql);
  console.log(`已创建 ${dbName} 的业务表`);
} else {
  console.log(`${dbName} 已存在 ${tables[0].n} 张表，跳过建表`);
}

await root.query(`CREATE USER IF NOT EXISTS '${appUser}'@'%' IDENTIFIED BY ?`, [process.env.APP_DB_PASSWORD]);
await root.query(`ALTER USER '${appUser}'@'%' IDENTIFIED BY ?`, [process.env.APP_DB_PASSWORD]);
await root.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON \`${dbName}\`.* TO '${appUser}'@'%'`);
await root.query('FLUSH PRIVILEGES');
console.log(`应用账号 ${appUser} 已就绪（仅 DML 权限）`);

const app = await mysql.createConnection({
  host: process.env.MYSQLHOST,
  port: Number(process.env.MYSQLPORT || 3306),
  user: appUser,
  password: process.env.APP_DB_PASSWORD,
  database: dbName,
});
const [existing] = await app.execute('SELECT id FROM `user` WHERE username = ?', [process.env.ADMIN_USERNAME]);
if (existing.length === 0) {
  const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  const [res] = await app.execute(
    'INSERT INTO `user` (username, password, nickname, role) VALUES (?, ?, ?, ?)',
    [process.env.ADMIN_USERNAME, hash, process.env.ADMIN_NICKNAME || '管理员', 'admin'],
  );
  console.log(`管理员已创建，ID：${res.insertId}`);
} else {
  console.log(`管理员 ${process.env.ADMIN_USERNAME} 已存在（ID ${existing[0].id}），未重复创建`);
}

const [check] = await app.query(
  `SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()) AS tables_now,
          (SELECT COUNT(*) FROM \`user\`) AS users,
          (SELECT COUNT(*) FROM sign_word) AS words,
          (SELECT COUNT(*) FROM sign_category) AS categories`,
);
console.log(`初始化结果：${JSON.stringify(check[0])}`);
console.log('提示：words 为 0 是正常的，教学词条需要由管理员用已授权素材的 CSV 导入。');

await app.end();
await root.end();
