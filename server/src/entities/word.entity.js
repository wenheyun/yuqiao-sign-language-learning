import { db } from '../config/db.js';
import { regenerateWordTests } from '../services/question-generator.service.js';

function mapWord(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    word: row.word,
    videoUrl: row.video_url || '',
    imageUrl: row.image_url || '',
    captionUrl: row.caption_url || '',
    description: row.description || '',
    difficulty: row.difficulty,
    createTime: row.create_time,
  };
}

export async function listWords({ categoryId, difficulty, keyword, page, pageSize, offset }) {
  const conditions = [];
  const params = [];
  if (categoryId !== undefined) {
    conditions.push('w.category_id = ?');
    params.push(categoryId);
  }
  if (difficulty !== undefined) {
    conditions.push('w.difficulty = ?');
    params.push(difficulty);
  }
  if (keyword) {
    conditions.push('w.word LIKE ?');
    params.push(`%${keyword}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total FROM sign_word w ${where}`,
    params,
  );
  const [rows] = await db.execute(
    `SELECT w.*, c.category_name
     FROM sign_word w
     JOIN sign_category c ON c.id = w.category_id
     ${where}
     ORDER BY c.sort ASC, w.id ASC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset],
  );
  return { list: rows.map(mapWord), total: countRows[0].total };
}

export async function findWordById(id) {
  const [rows] = await db.execute(
    `SELECT w.*, c.category_name
     FROM sign_word w
     JOIN sign_category c ON c.id = w.category_id
     WHERE w.id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ? mapWord(rows[0]) : null;
}

export async function findWordByWord(word) {
  const [rows] = await db.execute(
    `SELECT w.*, c.category_name
     FROM sign_word w
     JOIN sign_category c ON c.id = w.category_id
     WHERE w.word = ? LIMIT 1`,
    [word],
  );
  return rows[0] ? mapWord(rows[0]) : null;
}

export async function createWord({
  categoryId,
  word,
  videoUrl,
  imageUrl,
  captionUrl,
  description,
  difficulty,
}) {
  const [result] = await db.execute(
    `INSERT INTO sign_word
      (category_id, word, video_url, image_url, caption_url, description, difficulty)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [categoryId, word, videoUrl, imageUrl, captionUrl, description, difficulty],
  );
  await regenerateWordTests(result.insertId);
  return findWordById(result.insertId);
}

export async function updateWord(id, {
  categoryId,
  word,
  videoUrl,
  imageUrl,
  captionUrl,
  description,
  difficulty,
}) {
  await db.execute(
    `UPDATE sign_word
     SET category_id = ?, word = ?, video_url = ?, image_url = ?,
         caption_url = ?, description = ?, difficulty = ?
     WHERE id = ?`,
    [categoryId, word, videoUrl, imageUrl, captionUrl, description, difficulty, id],
  );
  await regenerateWordTests(id);
  return findWordById(id);
}

// 删除词条时同步清理其自测题，避免 sign_test 外键阻止删除或留下孤儿题目。
export async function deleteWord(id) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('DELETE FROM sign_test WHERE word_id = ?', [id]);
    const [result] = await connection.execute('DELETE FROM sign_word WHERE id = ?', [id]);
    await connection.commit();
    return result.affectedRows > 0;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listWordsForExport() {
  const [rows] = await db.execute(
    `SELECT category_id, word, video_url, image_url, caption_url, description, difficulty
     FROM sign_word
     ORDER BY category_id ASC, id ASC`,
  );
  return rows.map((row) => ({
    categoryId: row.category_id,
    word: row.word,
    videoUrl: row.video_url || '',
    imageUrl: row.image_url || '',
    captionUrl: row.caption_url || '',
    description: row.description || '',
    difficulty: row.difficulty,
  }));
}

// 自动配图只填充“还没有真实图片”的词条；已有人工图片不覆盖。
// 旧版分类占位图也视为待补图；统一占位图代表已经尝试失败，避免反复请求外部搜索。
const MISSING_IMAGE_CONDITION = `(image_url = '' OR (
  image_url LIKE '/test-images/placeholder-%'
  AND image_url <> '/test-images/placeholder-sign.svg'
))`;

export async function listWordsMissingImage(limit) {
  const [rows] = await db.execute(
    `SELECT id, word FROM sign_word WHERE ${MISSING_IMAGE_CONDITION} ORDER BY id ASC LIMIT ?`,
    [limit],
  );
  return rows;
}

export async function countWordsMissingImage() {
  const [rows] = await db.execute(
    `SELECT COUNT(*) AS total FROM sign_word WHERE ${MISSING_IMAGE_CONDITION}`,
  );
  return Number(rows[0]?.total) || 0;
}

export async function updateWordImage(id, imageUrl) {
  await db.execute('UPDATE sign_word SET image_url = ? WHERE id = ?', [imageUrl, id]);
  return findWordById(id);
}
