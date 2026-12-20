import { db } from '../config/db.js';

function clamp(value, length) {
  return Array.from(String(value ?? '')).slice(0, length).join('');
}

// 日志写入采用尽力而为策略：审计失败不覆盖主操作的业务结果，但会记录服务端错误。
export async function writeOperationLog({
  user,
  action,
  targetType,
  targetId = '',
  detail = '',
  ip = '',
}) {
  try {
    await db.execute(
      `INSERT INTO operation_log
        (user_id, username, role, action, target_type, target_id, detail, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user?.id || null,
        clamp(user?.username || 'unknown', 50),
        clamp(user?.role || 'unknown', 20),
        clamp(action, 50),
        clamp(targetType, 30),
        clamp(targetId, 64),
        clamp(detail, 500),
        clamp(ip, 64),
      ],
    );
  } catch (error) {
    console.error('[operation-log-failed]', error.code || error.name, error.message);
  }
}

export async function listOperationLogs({
  page,
  pageSize,
  offset,
  action,
  keyword,
}) {
  const conditions = [];
  const params = [];
  if (action) {
    conditions.push('action = ?');
    params.push(action);
  }
  if (keyword) {
    conditions.push('(username LIKE ? OR target_id LIKE ? OR detail LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total FROM operation_log ${where}`,
    params,
  );
  const [rows] = await db.execute(
    `SELECT id, user_id, username, role, action, target_type, target_id, detail, ip, create_time
     FROM operation_log
     ${where}
     ORDER BY create_time DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset],
  );
  return {
    total: countRows[0].total,
    list: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      username: row.username,
      role: row.role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail: row.detail,
      ip: row.ip,
      createTime: row.create_time,
    })),
  };
}
