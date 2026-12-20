import { failure } from '../utils/response.js';

export function notFound(req, res) {
  return failure(res, 400, '接口不存在');
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error.code === 'LIMIT_FILE_SIZE') {
    return failure(res, 400, error.field === 'image' ? '图片不能超过2MB' : 'CSV文件不能超过5MB');
  }
  if (error.name === 'MulterError'
    || ['entity.parse.failed', 'entity.too.large', 'charset.unsupported', 'encoding.unsupported'].includes(error.type)) {
    return failure(res, 400, '请求内容格式或大小不符合要求');
  }
  if (error.code === 'ER_DUP_ENTRY') {
    return failure(res, 400, '数据已存在，请勿重复提交');
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return failure(res, 400, '关联数据不存在');
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2') {
    return failure(res, 400, '数据仍被引用，不能删除');
  }
  if (error.code === 'ER_DATA_TOO_LONG' || error.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    return failure(res, 400, '数据不符合字段约束');
  }
  if ([400, 401].includes(error.code)) {
    return failure(res, error.code, error.message, error.data || null);
  }

  console.error('[server-error]', error);
  return failure(res, 500, '服务器内部错误');
}
