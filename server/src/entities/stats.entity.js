import { db } from '../config/db.js';
import { listAttempts } from './test.entity.js';

function toCount(value) {
  return Number(value) || 0;
}

export async function getLearningStats(userId) {
  const [[progressRows], [attemptRows], [wrongRows], recentAttempts] = await Promise.all([
    db.execute(
      `SELECT
         COALESCE(SUM(CASE WHEN is_learned = 1 THEN 1 ELSE 0 END), 0) AS learned_count,
         COALESCE(SUM(CASE WHEN is_collect = 1 THEN 1 ELSE 0 END), 0) AS favorite_count
       FROM user_progress
       WHERE user_id = ?`,
      [userId],
    ),
    db.execute(
      `SELECT
         COUNT(*) AS attempt_count,
         COALESCE(SUM(total_questions), 0) AS total_questions,
         COALESCE(SUM(correct_count), 0) AS correct_count,
         COALESCE(SUM(practical_count), 0) AS practical_count,
         MAX(create_time) AS last_attempt_time
       FROM test_attempt
       WHERE user_id = ?`,
      [userId],
    ),
    db.execute(
      `SELECT
         COUNT(*) AS wrong_count,
         COALESCE(SUM(wrong_count), 0) AS wrong_times
       FROM wrong_question
       WHERE user_id = ? AND is_resolved = 0`,
      [userId],
    ),
    listAttempts(userId, 5),
  ]);

  const totalQuestions = toCount(attemptRows[0]?.total_questions);
  const correctCount = toCount(attemptRows[0]?.correct_count);
  return {
    learnedCount: toCount(progressRows[0]?.learned_count),
    favoriteCount: toCount(progressRows[0]?.favorite_count),
    attemptCount: toCount(attemptRows[0]?.attempt_count),
    totalQuestions,
    correctCount,
    practicalCount: toCount(attemptRows[0]?.practical_count),
    wrongCount: toCount(wrongRows[0]?.wrong_count),
    wrongTimes: toCount(wrongRows[0]?.wrong_times),
    accuracy: totalQuestions ? Math.round((correctCount / totalQuestions) * 100) : null,
    lastAttemptTime: attemptRows[0]?.last_attempt_time || null,
    recentAttempts,
  };
}
