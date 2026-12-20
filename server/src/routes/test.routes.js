import { Router } from 'express';
import {
  findTestsByIds,
  gradeAnswer,
  isQuestionType,
  listAttempts,
  listRandomTests,
  listWrongQuestions,
  QUESTION_TYPES,
  removeWrongQuestion,
  saveSubmission,
} from '../entities/test.entity.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { success } from '../utils/response.js';
import { readPagination, requireIntegerId } from '../utils/validation.js';

export const testRouter = Router();

function readTypes(value) {
  if (value === undefined || value === '') return [...QUESTION_TYPES];
  const raw = Array.isArray(value) ? value.flatMap((item) => String(item).split(',')) : String(value).split(',');
  const types = [...new Set(raw.map((item) => item.trim()).filter(Boolean))];
  if (!types.length || types.some((item) => !isQuestionType(item))) {
    throw new HttpError(400, '题型不合法');
  }
  return types;
}

testRouter.get('/', asyncHandler(async (req, res) => {
  const count = Number(req.query.count || 5);
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new HttpError(400, 'count必须为1至20的整数');
  }
  const categoryId = req.query.categoryId === undefined || req.query.categoryId === ''
    ? undefined
    : requireIntegerId(req.query.categoryId, '分类ID');
  const difficulty = req.query.difficulty === undefined || req.query.difficulty === ''
    ? undefined
    : Number(req.query.difficulty);
  if (difficulty !== undefined && ![1, 2, 3].includes(difficulty)) {
    throw new HttpError(400, 'difficulty必须为1至3的整数');
  }
  const types = readTypes(req.query.types);
  const questions = await listRandomTests({ count, categoryId, difficulty, types });
  if (!questions.length) throw new HttpError(400, '当前筛选条件下没有可用题目');
  return success(res, { list: questions, types });
}));

testRouter.post('/submit', optionalAuth, asyncHandler(async (req, res) => {
  if (!Array.isArray(req.body.answers) || req.body.answers.length < 1 || req.body.answers.length > 20) {
    throw new HttpError(400, 'answers必须包含1至20个答案');
  }

  const answers = req.body.answers.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new HttpError(400, '每个答案必须为对象');
    }
    const selectedAnswer = typeof item.selectedAnswer === 'string' ? item.selectedAnswer.trim() : '';
    if (Array.from(selectedAnswer).length > 255) {
      throw new HttpError(400, '作答内容不能超过255个字符');
    }
    return {
      questionId: requireIntegerId(item.questionId, '题目ID'),
      selectedAnswer,
      practiced: item.practiced === true,
    };
  });
  const ids = answers.map((item) => item.questionId);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, '同一题目不能重复提交');

  const questions = await findTestsByIds(ids);
  if (questions.length !== ids.length) throw new HttpError(400, '部分题目不存在');
  const questionMap = new Map(questions.map((question) => [question.id, question]));

  const gradedAnswers = [];
  const wrongItems = [];
  const correctTestIds = [];
  let correctCount = 0;
  let practicalCount = 0;

  for (const item of answers) {
    const question = questionMap.get(item.questionId);
    if (question.type === 'practical') {
      practicalCount += 1;
      gradedAnswers.push({
        questionId: question.id,
        type: question.type,
        typeLabel: question.typeLabel,
        selectedAnswer: '',
        practiced: item.practiced,
        isPractical: true,
        isCorrect: null,
        correctAnswer: question.answer,
        word: question.word,
        explanation: question.explanation,
        imageUrl: question.imageUrl,
      });
      continue;
    }
    if (!item.selectedAnswer) {
      throw new HttpError(400, `题目${question.id}尚未作答`);
    }
    if (question.type.startsWith('choice_') && !question.options.includes(item.selectedAnswer)) {
      throw new HttpError(400, `题目${question.id}的所选答案不在选项中`);
    }
    const isCorrect = gradeAnswer(question.type, item.selectedAnswer, question.answer);
    if (isCorrect) correctCount += 1;
    else {
      wrongItems.push({ testId: question.id, lastAnswer: item.selectedAnswer.slice(0, 255) });
    }
    if (isCorrect) correctTestIds.push(question.id);
    gradedAnswers.push({
      questionId: question.id,
      type: question.type,
      typeLabel: question.typeLabel,
      selectedAnswer: item.selectedAnswer,
      isPractical: false,
      isCorrect,
      correctAnswer: question.answer,
      word: question.word,
      explanation: question.explanation,
      imageUrl: question.imageUrl,
    });
  }

  const totalQuestions = gradedAnswers.length - practicalCount;
  const score = totalQuestions ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const usedTypes = [...new Set(questions.map((question) => question.type))];
  const attempt = {
    totalQuestions,
    correctCount,
    practicalCount,
    questionTypes: usedTypes.join(','),
    score,
  };

  let attemptId = null;
  let persisted = false;
  if (req.user) {
    attemptId = await saveSubmission(req.user.id, {
      attempt,
      wrongItems,
      correctTestIds,
    });
    persisted = true;
  }

  return success(res, {
    attemptId,
    persisted,
    totalQuestions,
    correctCount,
    practicalCount,
    score,
    answers: gradedAnswers,
  });
}));

testRouter.get('/attempts', requireAuth, asyncHandler(async (req, res) => {
  const list = await listAttempts(req.user.id, 10);
  return success(res, { list });
}));

testRouter.get('/wrong-book', requireAuth, asyncHandler(async (req, res) => {
  const pagination = readPagination(req.query);
  const result = await listWrongQuestions(req.user.id, pagination);
  return success(res, {
    list: result.list,
    total: result.total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}));

testRouter.delete('/wrong-book/:id', requireAuth, asyncHandler(async (req, res) => {
  const id = requireIntegerId(req.params.id, '错题记录ID');
  const removed = await removeWrongQuestion(req.user.id, id);
  if (!removed) throw new HttpError(400, '错题记录不存在');
  return success(res, { removed: true });
}));
