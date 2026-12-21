import { db } from '../config/db.js';

function mapState(row) {
  return {
    userId: row.user_id,
    wordId: row.word_id,
    isLearned: Boolean(row.is_learned),
    isCollect: Boolean(row.is_collect),
    lastStudyTime: row.last_study_time,
  };
}

export async function findProgress(userId, wordId) {
  const [rows] = await db.execute(
    'SELECT * FROM user_progress WHERE user_id = ? AND word_id = ? LIMIT 1',
    [userId, wordId],
  );
  return rows[0] ? mapState(rows[0]) : null;
}

export async function setLearned(userId, wordId, isLearned) {
  await db.execute(
    `INSERT INTO user_progress (user_id, word_id, is_learned, last_study_time)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id, word_id) DO UPDATE SET
       is_learned = EXCLUDED.is_learned,
       last_study_time = CURRENT_TIMESTAMP`,
    [userId, wordId, isLearned ? 1 : 0],
  );
  return findProgress(userId, wordId);
}

export async function setCollected(userId, wordId, isCollect) {
  // 不触碰 last_study_time，收藏或取消收藏不计为学习行为。
  await db.execute(
    `INSERT INTO user_progress (user_id, word_id, is_collect)
     VALUES (?, ?, ?)
     ON CONFLICT (user_id, word_id) DO UPDATE SET is_collect = EXCLUDED.is_collect`,
    [userId, wordId, isCollect ? 1 : 0],
  );
  return findProgress(userId, wordId);
}

async function listUserWords({ userId, favoriteOnly, page, pageSize, offset }) {
  const condition = favoriteOnly
    ? 'p.is_collect = 1'
    : 'p.last_study_time IS NOT NULL';
  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total FROM user_progress p WHERE p.user_id = ? AND ${condition}`,
    [userId],
  );
  const [rows] = await db.execute(
    `SELECT p.*, w.word, w.video_url, w.image_url, w.caption_url, w.difficulty, c.category_name
     FROM user_progress p
     JOIN sign_word w ON w.id = p.word_id
     JOIN sign_category c ON c.id = w.category_id
     WHERE p.user_id = ? AND ${condition}
     ORDER BY p.last_study_time DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [userId, pageSize, offset],
  );
  return {
    total: countRows[0].total,
    list: rows.map((row) => ({
      ...mapState(row),
      word: row.word,
      videoUrl: row.video_url || '',
      imageUrl: row.image_url || '',
      captionUrl: row.caption_url || '',
      difficulty: row.difficulty,
      categoryName: row.category_name,
    })),
  };
}

export function listFavorites(params) {
  return listUserWords({ ...params, favoriteOnly: true });
}

export function listLearningProgress(params) {
  return listUserWords({ ...params, favoriteOnly: false });
}
