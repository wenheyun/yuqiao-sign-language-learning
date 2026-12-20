import jwt from 'jsonwebtoken';
import { findUserById, toPublicUser } from '../entities/user.entity.js';
import { failure } from '../utils/response.js';

export async function requireAuth(req, res, next) {
  try {
    const authorization = req.get('Authorization') || '';
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return failure(res, 401, '请先登录');
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await findUserById(Number(payload.sub));
    if (!user) return failure(res, 401, '账号不存在或登录已失效');

    // 每次从数据库读取角色，避免旧令牌继续保留已变更的权限。
    req.user = toPublicUser(user);
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return failure(res, 401, '登录状态无效或已过期');
    }
    return next(error);
  }
}

export async function optionalAuth(req, res, next) {
  const authorization = req.get('Authorization') || '';
  if (!authorization) return next();
  return requireAuth(req, res, next);
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return failure(res, 401, '需要主管理员权限');
  }
  return next();
}

// 子管理员可维护词条、导入导出和上传图片，但不能进入用户角色与日志等系统级接口。
export function requireEditor(req, res, next) {
  if (!['admin', 'sub_admin'].includes(req.user?.role)) {
    return failure(res, 401, '需要词条管理权限');
  }
  return next();
}
