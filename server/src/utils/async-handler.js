// Express 4 不会自动捕获异步异常，用统一包装避免遗漏 next(error)。
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
