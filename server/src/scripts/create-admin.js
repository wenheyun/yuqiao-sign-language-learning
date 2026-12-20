import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { createUser } from '../entities/user.entity.js';
import { assertText } from '../utils/validation.js';

async function main() {
  const username = assertText(process.env.ADMIN_USERNAME, '管理员账号', { min: 3, max: 50 });
  const password = assertText(process.env.ADMIN_PASSWORD, '管理员密码', { min: 12, max: 72 });
  const nickname = assertText(process.env.ADMIN_NICKNAME || '管理员', '管理员昵称', { min: 1, max: 50 });
  if (!/^[A-Za-z0-9_]+$/.test(username)) {
    throw new Error('管理员账号只能包含字母、数字和下划线');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const id = await createUser({ username, passwordHash, nickname, role: 'admin' });
  console.log(`管理员创建成功，ID：${id}`);
}

main()
  .catch((error) => {
    console.error(`管理员创建失败：${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.end());
