import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

function assertEnvelope(body, code) {
  assert.equal(body.code, code);
  assert.equal(typeof body.msg, 'string');
  assert.equal('message' in body, false);
  assert.ok(Object.hasOwn(body, 'data'));
}

test('未知接口按约定返回400', async () => {
  const response = await fetch(`${baseUrl}/api/not-found`);
  assert.equal(response.status, 400);
  assertEnvelope(await response.json(), 400);
});

test('识图接口缺少图像指纹时返回400', async () => {
  const response = await fetch(`${baseUrl}/api/sign2text`, { method: 'POST' });
  assert.equal(response.status, 400);
  assertEnvelope(await response.json(), 400);
});

test('识图接口返回站内图示索引信息', async () => {
  const response = await fetch(`${baseUrl}/api/sign2text/meta`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assertEnvelope(body, 200);
  assert.equal(body.msg, 'success');
  assert.equal(body.data.size, 32);
  assert.ok(body.data.count > 0);
  assert.equal(body.data.mode, 'diagram-index');
});

test('识图接口接收灰度指纹并返回匹配结果', async () => {
  const response = await fetch(`${baseUrl}/api/sign2text/recognize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vectors: [Array(1024).fill(0)] }),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assertEnvelope(body, 200);
  assert.equal(body.data.mode, 'diagram-index');
  assert.equal(body.data.matched, false);
});

test('malformed JSON返回400而不是HTML错误页', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json',
  });
  assert.equal(response.status, 400);
  assertEnvelope(await response.json(), 400);
});

test('注册空参数返回400且不包含堆栈', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assertEnvelope(body, 400);
  assert.equal('stack' in body, false);
});
