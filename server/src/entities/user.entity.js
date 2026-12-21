import { db } from '../config/db.js';

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password,
    nickname: row.nickname,
    role: row.role,
  };
}

export function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    role: user.role,
  };
}

export async function findUserById(id) {
  const [rows] = await db.execute(
    'SELECT id, username, password, nickname, role FROM `user` WHERE id = ? LIMIT 1',
    [id],
  );
  return mapUser(rows[0]);
}

export async function findUserByUsername(username) {
  const [rows] = await db.execute(
    'SELECT id, username, password, nickname, role FROM `user` WHERE username = ? LIMIT 1',
    [username],
  );
  return mapUser(rows[0]);
}

export async function createUser({ username, passwordHash, nickname, role = 'user' }) {
  const [result] = await db.execute(
    'INSERT INTO `user` (username, password, nickname, role) VALUES (?, ?, ?, ?)',
    [username, passwordHash, nickname, role],
  );
  return result.insertId;
}

export async function listUsers({ keyword, role, page, pageSize, offset }) {
  const conditions = [];
  const params = [];
  if (keyword) {
    conditions.push('(username LIKE ? OR nickname LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like);
  }
  if (role) {
    conditions.push('role = ?');
    params.push(role);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total FROM \`user\` ${where}`,
    params,
  );
  const [rows] = await db.execute(
    `SELECT id, username, nickname, role, create_time
     FROM \`user\`
     ${where}
     ORDER BY CASE role
       WHEN 'admin' THEN 1
       WHEN 'sub_admin' THEN 2
       WHEN 'user' THEN 3
       ELSE 4
     END, id ASC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset],
  );
  return {
    total: countRows[0].total,
    list: rows.map((row) => ({
      id: row.id,
      username: row.username,
      nickname: row.nickname,
      role: row.role,
      createTime: row.create_time,
    })),
  };
}

export async function updateUserRole(id, role) {
  await db.execute('UPDATE `user` SET role = ? WHERE id = ?', [role, id]);
  const user = await findUserById(id);
  return user ? toPublicUser(user) : null;
}
