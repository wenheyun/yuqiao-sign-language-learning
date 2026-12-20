import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import {
  createUser,
  findUserById,
  findUserByUsername,
  toPublicUser,
} from '../entities/user.entity.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { failure, success } from '../utils/response.js';
import { assertText } from '../utils/validation.js';

export const authRouter = Router();

// 模块加载时生成一次有效哈希，供不存在的账号执行等成本比较。
const dummyPasswordHash = bcrypt.hashSync('not-the-user-password', 12);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => failure(res, 400, '尝试过于频繁，请稍后再试'),
});

function readCredentials(body) {
  const username = assertText(body.username, '账号', { min: 3, max: 50 });
  if (!/^[A-Za-z0-9_]+$/.test(username)) {
    throw new HttpError(400, '账号只能包含字母、数字和下划线');
  }
  const password = assertText(body.password, '密码', { min: 6, max: 72 });
  return { username, password };
}

authRouter.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const { username, password } = readCredentials(req.body);
  const nickname = req.body.nickname === undefined || req.body.nickname === ''
    ? ''
    : assertText(req.body.nickname, '昵称', { min: 1, max: 50 });
  const passwordHash = await bcrypt.hash(password, 12);
  const id = await createUser({ username, passwordHash, nickname });
  const user = await findUserById(id);
  return success(res, { user: toPublicUser(user) });
}));

authRouter.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const { username, password } = readCredentials(req.body);
  const user = await findUserByUsername(username);
  // 对不存在的账号也执行一次哈希比较，减少可观测的时间差。
  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash || dummyPasswordHash,
  );
  if (!user || !passwordMatches) {
    return failure(res, 401, '账号或密码错误');
  }

  const token = jwt.sign(
    { sub: String(user.id), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h' },
  );
  return success(res, {
    token,
    tokenType: 'Bearer',
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
    user: toPublicUser(user),
  });
}));

authRouter.get('/me', requireAuth, (req, res) => {
  return success(res, { user: req.user });
});
