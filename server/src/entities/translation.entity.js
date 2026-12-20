import { db } from '../config/db.js';

export async function listTranslationWords() {
  const [rows] = await db.execute(
    'SELECT id, word, video_url, image_url, caption_url, description, difficulty FROM sign_word ORDER BY id ASC',
  );
  return rows.map((row) => ({
    id: row.id,
    word: row.word,
    videoUrl: row.video_url || '',
    imageUrl: row.image_url || '',
    captionUrl: row.caption_url || '',
    description: row.description || '',
    difficulty: row.difficulty,
  }));
}

export async function createTranslationHistory(userId, inputText, result) {
  const [queryResult] = await db.execute(
    'INSERT INTO translate_history (user_id, input_text, result_json) VALUES (?, ?, ?)',
    [userId, inputText, JSON.stringify(result)],
  );
  return queryResult.insertId;
}

export async function listTranslationHistory(userId, { page, pageSize, offset }) {
  const [countRows] = await db.execute(
    'SELECT COUNT(*) AS total FROM translate_history WHERE user_id = ?',
    [userId],
  );
  const [rows] = await db.execute(
    `SELECT id, input_text, result_json, create_time
     FROM translate_history
     WHERE user_id = ?
     ORDER BY create_time DESC, id DESC
     LIMIT ? OFFSET ?`,
    [userId, pageSize, offset],
  );
  return {
    total: countRows[0].total,
    list: rows.map((row) => ({
      id: row.id,
      inputText: row.input_text,
      result: JSON.parse(row.result_json),
      createTime: row.create_time,
    })),
  };
}
