// 全站仅使用约定的 200/400/401/500 四种返回码。
export function success(res, data = null) {
  return res.status(200).json({ code: 200, msg: 'success', data });
}

export function failure(res, code, msg, data = null) {
  return res.status(code).json({ code, msg, data });
}
