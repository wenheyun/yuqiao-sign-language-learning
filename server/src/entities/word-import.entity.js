import { db } from '../config/db.js';
import { HttpError } from '../utils/http-error.js';
import { toCollationKey } from '../utils/collation-key.js';
import { regenerateWordTests } from '../services/question-generator.service.js';

export async function importWords(rows) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [categories] = await connection.execute('SELECT id FROM sign_category');
    const categoryIds = new Set(categories.map((item) => item.id));
    const invalidCategory = rows.find((row) => !categoryIds.has(row.categoryId));
    if (invalidCategory) throw new HttpError(400, `分类${invalidCategory.categoryId}不存在`);

    const words = rows.map((row) => row.word);
    const placeholders = words.map(() => '?').join(',');
    const [existingRows] = await connection.execute(
      `SELECT word, category_id, description FROM sign_word WHERE word IN (${placeholders})`,
      words,
    );
    const existingMap = new Map(existingRows.map((item) => [toCollationKey(item.word), item]));
    const insertedCount = rows.filter((row) => !existingMap.has(toCollationKey(row.word))).length;
    const updatedCount = rows.length - insertedCount;
    const changedWords = [...new Set(rows
      .filter((row) => {
        const existing = existingMap.get(toCollationKey(row.word));
        return !existing
          || Number(existing.category_id) !== row.categoryId
          || String(existing.description || '') !== String(row.description || '');
      })
      .map((row) => row.word))];

    // 每批最多500条，避免单条SQL和参数数量过大。
    for (let start = 0; start < rows.length; start += 500) {
      const batch = rows.slice(start, start + 500);
      const values = [];
      const placeholders = batch.map((row) => {
        values.push(
          row.categoryId,
          row.word,
          row.videoUrl,
          row.imageUrl,
          row.captionUrl || '',
          row.description,
          row.difficulty,
        );
        return '(?, ?, ?, ?, ?, ?, ?)';
      }).join(',');
      await connection.query(
        `INSERT INTO sign_word (category_id, word, video_url, image_url, caption_url, description, difficulty)
         VALUES ${placeholders}
         ON CONFLICT (word) DO UPDATE SET
           category_id = EXCLUDED.category_id,
           video_url = EXCLUDED.video_url,
           image_url = EXCLUDED.image_url,
           caption_url = EXCLUDED.caption_url,
           description = EXCLUDED.description,
           difficulty = EXCLUDED.difficulty`,
        values,
      );
    }

    // 导入后同步题库，新增词条立即可用于自测；只有新增或释义/分类变化的词条需要重建。
    for (let start = 0; start < changedWords.length; start += 500) {
      const batchWords = changedWords.slice(start, start + 500);
      const batchPlaceholders = batchWords.map(() => '?').join(',');
      const [idRows] = await connection.execute(
        `SELECT id FROM sign_word WHERE word IN (${batchPlaceholders})`,
        batchWords,
      );
      for (const idRow of idRows) {
        await regenerateWordTests(idRow.id, connection);
      }
    }

    await connection.commit();
    return { totalRows: rows.length, insertedCount, updatedCount };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
