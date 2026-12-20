import { HttpError } from './http-error.js';

export function requireIntegerId(value, name = 'ID') {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, `${name}必须为正整数`);
  }
  return id;
}

export function readPagination(query) {
  const page = Number(query.page || 1);
  const pageSize = Number(query.pageSize || 10);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    throw new HttpError(400, 'page必须为1至100000的整数');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new HttpError(400, 'pageSize必须为1至50的整数');
  }
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function readBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${name}必须为布尔值`);
  }
  return value;
}

export function assertText(value, name, { min = 1, max = 255 } = {}) {
  if (typeof value !== 'string') {
    throw new HttpError(400, `${name}必须为字符串`);
  }
  const text = value.trim();
  const length = Array.from(text).length;
  if (length < min || length > max) {
    throw new HttpError(400, `${name}长度必须为${min}至${max}个字符`);
  }
  return text;
}
