import test from 'node:test';
import assert from 'node:assert/strict';
import { failure, success } from '../src/utils/response.js';

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('成功响应严格使用code、msg、data', () => {
  const res = createResponse();
  success(res, {});
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { code: 200, msg: 'success', data: {} });
});

test('错误响应保留data字段', () => {
  const res = createResponse();
  failure(res, 400, '参数错误');
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { code: 400, msg: '参数错误', data: null });
});
