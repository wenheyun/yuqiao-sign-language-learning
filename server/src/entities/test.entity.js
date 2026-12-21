import { db } from '../config/db.js';

export const QUESTION_TYPES = [
  'choice_word',
  'choice_meaning',
  'fill_word',
  'fill_meaning',
  'practical',
];

const TYPE_LABELS = {
  choice_word: '看词选释义',
  choice_meaning: '看释义选词',
  fill_word: '释义填词',
  fill_meaning: '补全释义',
  practical: '实操练习',
};

export function isQuestionType(value) {
  return QUESTION_TYPES.includes(value);
}

export function typeLabel(type) {
  return TYPE_LABELS[type] || type;
}

function publicOptions(row) {
  return [row.option_a, row.option_b, row.option_c, row.option_d].filter((item) => item !== null && item !== '');
}

function toPublicQuestion(row) {
  const type = row.type || 'choice_word';
  return {
    id: row.id,
    wordId: row.word_id,
    type,
    typeLabel: typeLabel(type),
    // 看释义选词、释义填词如果直接返回词语就会泄露答案。
    word: ['choice_word', 'fill_meaning', 'practical'].includes(type) ? row.word : '',
    question: row.question,
    videoUrl: row.video_url || '',
    imageUrl: row.image_url || '',
    captionUrl: row.caption_url || '',
    options: publicOptions(row),
    difficulty: row.difficulty || 1,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
  };
}

export async function listRandomTests({ count, categoryId, difficulty, types }) {
  const baseParams = [];
  const baseConditions = [];
  if (categoryId !== undefined) {
    baseConditions.push('w.category_id = ?');
    baseParams.push(categoryId);
  }
  if (difficulty !== undefined) {
    baseConditions.push('w.difficulty = ?');
    baseParams.push(difficulty);
  }

  async function query(limit, type, excludedIds = [], typeFilter = null) {
    const conditions = [...baseConditions];
    const params = [...baseParams];
    if (type) {
      conditions.push('t.type = ?');
      params.push(type);
    } else if (typeFilter?.length) {
      conditions.push(`t.type IN (${typeFilter.map(() => '?').join(',')})`);
      params.push(...typeFilter);
    }
    if (excludedIds.length) {
      conditions.push(`t.id NOT IN (${excludedIds.map(() => '?').join(',')})`);
      params.push(...excludedIds);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await db.execute(
      `SELECT t.*, w.word, w.difficulty, w.category_id, w.video_url, w.image_url,
              w.caption_url, c.category_name
       FROM sign_test t
       JOIN sign_word w ON w.id = t.word_id
       JOIN sign_category c ON c.id = w.category_id
       ${where}
       ORDER BY RAND()
       LIMIT ?`,
      [...params, limit],
    );
    return rows;
  }

  const selectedTypes = types?.length ? [...types] : [...QUESTION_TYPES];
  for (let index = selectedTypes.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [selectedTypes[index], selectedTypes[swapIndex]] = [selectedTypes[swapIndex], selectedTypes[index]];
  }
  // 先按题型平均分配，保证多选题型时不会随机成清一色填空题。
  const allocations = selectedTypes.map((type) => ({ type, limit: Math.floor(count / selectedTypes.length) }));
  for (let index = 0; index < count % selectedTypes.length; index += 1) {
    allocations[index].limit += 1;
  }
  if (count < selectedTypes.length) {
    for (let index = count; index < allocations.length; index += 1) allocations[index].limit = 0;
  }

  const rows = [];
  for (const allocation of allocations) {
    if (!allocation.limit) continue;
    rows.push(...await query(allocation.limit, allocation.type));
  }
  if (rows.length < count) {
    const existingIds = rows.map((row) => row.id);
    rows.push(...await query(count - rows.length, null, existingIds, selectedTypes));
  }

  // 按题型分组取题后再整体洗牌，避免同一题型连续出现。
  for (let index = rows.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [rows[index], rows[swapIndex]] = [rows[swapIndex], rows[index]];
  }
  return rows.slice(0, count).map(toPublicQuestion);
}

export async function findTestsByIds(ids) {
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await db.execute(
    `SELECT t.*, w.word, w.description, w.difficulty, w.category_id,
            w.video_url, w.image_url, w.caption_url, c.category_name
     FROM sign_test t
     JOIN sign_word w ON w.id = t.word_id
     JOIN sign_category c ON c.id = w.category_id
     WHERE t.id IN (${placeholders})`,
    ids,
  );
  return rows.map((row) => ({
    ...toPublicQuestion(row),
    answer: row.answer,
    explanation: row.description || '',
  }));
}

// 填空允许忽略空格、标点和全半角差异；选择题仍按完整选项匹配。
export function normalizeAnswer(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s，。！？、；：,.!?;:'"“”‘’（）()《》【】—\-_/\\]/g, '');
}

export function gradeAnswer(type, selectedAnswer, correctAnswer) {
  if (type === 'practical') return null;
  if (type.startsWith('choice_')) return String(selectedAnswer).trim() === String(correctAnswer).trim();
  return normalizeAnswer(selectedAnswer) === normalizeAnswer(correctAnswer)
    || normalizeAnswer(selectedAnswer).includes(normalizeAnswer(correctAnswer));
}

export async function listAttempts(userId, limit = 8) {
  const [rows] = await db.execute(
    `SELECT id, total_questions, correct_count, practical_count, question_types, score, create_time
     FROM test_attempt
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT ?`,
    [userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    totalQuestions: Number(row.total_questions),
    correctCount: Number(row.correct_count),
    practicalCount: Number(row.practical_count),
    questionTypes: row.question_types ? row.question_types.split(',').filter(Boolean) : [],
    score: Number(row.score),
    createTime: row.create_time,
  }));
}

export async function saveSubmission(userId, { attempt, wrongItems, correctTestIds }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO test_attempt
         (user_id, total_questions, correct_count, practical_count, question_types, score)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        attempt.totalQuestions,
        attempt.correctCount,
        attempt.practicalCount,
        attempt.questionTypes,
        attempt.score,
      ],
    );
    for (const item of wrongItems) {
      await connection.execute(
        `INSERT INTO wrong_question (user_id, test_id, wrong_count, last_answer, is_resolved)
         VALUES (?, ?, 1, ?, 0)
         ON CONFLICT (user_id, test_id) DO UPDATE SET
           wrong_count = wrong_question.wrong_count + 1,
           last_answer = EXCLUDED.last_answer,
           is_resolved = 0,
           last_wrong_time = CURRENT_TIMESTAMP`,
        [userId, item.testId, item.lastAnswer],
      );
    }
    if (correctTestIds.length) {
      const placeholders = correctTestIds.map(() => '?').join(',');
      await connection.execute(
        `UPDATE wrong_question SET is_resolved = 1, last_wrong_time = CURRENT_TIMESTAMP
         WHERE user_id = ? AND test_id IN (${placeholders})`,
        [userId, ...correctTestIds],
      );
    }
    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

export async function listWrongQuestions(userId, { page, pageSize, offset }) {
  const [[countRows], [rows]] = await Promise.all([
    db.execute(
      'SELECT COUNT(*) AS total FROM wrong_question WHERE user_id = ? AND is_resolved = 0',
      [userId],
    ),
    db.execute(
      `SELECT q.id, q.test_id, q.wrong_count, q.last_answer, q.last_wrong_time,
              t.type, t.question, t.answer, w.id AS word_id, w.word, w.image_url,
              w.video_url, w.caption_url, w.description, c.category_name
       FROM wrong_question q
       JOIN sign_test t ON t.id = q.test_id
       JOIN sign_word w ON w.id = t.word_id
       JOIN sign_category c ON c.id = w.category_id
       WHERE q.user_id = ? AND q.is_resolved = 0
       ORDER BY q.last_wrong_time DESC, q.id DESC
       LIMIT ? OFFSET ?`,
      [userId, pageSize, offset],
    ),
  ]);
  return {
    total: Number(countRows[0].total),
    list: rows.map((row) => ({
      id: row.id,
      testId: row.test_id,
      type: row.type,
      typeLabel: typeLabel(row.type),
      question: row.question,
      answer: row.answer,
      lastAnswer: row.last_answer,
      wrongCount: Number(row.wrong_count),
      lastWrongTime: row.last_wrong_time,
      wordId: row.word_id,
      word: row.word,
      imageUrl: row.image_url || '',
      videoUrl: row.video_url || '',
      captionUrl: row.caption_url || '',
      explanation: row.description || '',
      categoryName: row.category_name,
    })),
  };
}

export async function removeWrongQuestion(userId, id) {
  const [result] = await db.execute(
    'DELETE FROM wrong_question WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  return result.affectedRows > 0;
}

export async function clearResolvedWrongQuestions(userId) {
  const [result] = await db.execute(
    'DELETE FROM wrong_question WHERE user_id = ? AND is_resolved = 1',
    [userId],
  );
  return result.affectedRows;
}
