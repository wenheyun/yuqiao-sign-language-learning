import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

// 真实 MySQL 联调：主/子管理员权限、操作日志、图片上传、CSV导出、自测统计。
// 所有测试数据带“联调”标记，finally 中清理用户和词条；日志会保留审计快照。
const { app } = await import('../src/app.js');
const { db } = await import('../src/config/db.js');
const { uploadsDir } = await import('../src/config/uploads.js');

const suffix = Date.now().toString();
const prefix = `联调权限${suffix}`;
const username = `it_admin_${suffix}`;
const password = `It_${suffix}_Password!`;
const importedWord = `${prefix}导入`;
let userId;
let wordId;
let importedWordId;
let uploadedPath;
let server;
let baseUrl;

async function requestJson(endpoint, { method = 'GET', token, body, form, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: form || (body === undefined ? undefined : JSON.stringify(body)),
  });
  const payload = await response.json();
  assert.equal(response.status, expected, `${method} ${endpoint}: ${JSON.stringify(payload)}`);
  assert.equal(payload.code, expected, `${method} ${endpoint}: HTTP 与 code 应一致`);
  if (expected === 200) assert.equal(payload.msg, 'success');
  return payload.data;
}

async function requestRaw(endpoint, { token, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${endpoint}`, { headers });
  assert.equal(response.status, expected, `GET ${endpoint}`);
  return response;
}

async function login(name, pwd) {
  return requestJson('/api/auth/login', { method: 'POST', body: { username: name, password: pwd } });
}

async function cleanup() {
  if (userId) await db.execute('DELETE FROM `user` WHERE id = ?', [userId]);
  // 新增和导入词条会自动生成题目，先删题目避免外键阻止词条清理。
  await db.execute(
    `DELETE t FROM sign_test t JOIN sign_word w ON w.id = t.word_id WHERE w.word LIKE ?`,
    [`${prefix}%`],
  );
  await db.execute('DELETE FROM sign_word WHERE word LIKE ?', [`${prefix}%`]);
  await db.execute('DELETE FROM operation_log WHERE username = ?', [username]);
  if (uploadedPath) await fs.unlink(uploadedPath).catch(() => {});
  const [remaining] = await db.execute(
    'SELECT COUNT(*) AS count FROM sign_word WHERE word LIKE ?',
    [`${prefix}%`],
  );
  assert.equal(Number(remaining[0].count), 0);
  console.log('清理：联调用户、词条、上传图片和测试日志已删除');
}

try {
  assert.ok(process.env.JWT_SECRET?.length >= 32, 'JWT_SECRET 至少32字符');
  assert.ok(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD, '请先创建管理员并配置 .env');
  await db.query('SELECT 1');

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const adminLogin = await login(process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD);
  assert.equal(adminLogin.user.role, 'admin');
  console.log('通过：主管理员登录');

  const registered = await requestJson('/api/auth/register', {
    method: 'POST',
    body: { username, password, nickname: '联调子管理员' },
  });
  userId = registered.user.id;
  const userLogin = await login(username, password);
  assert.equal(userLogin.user.role, 'user');

  const zeroStats = await requestJson('/api/stats/overview', { token: userLogin.token });
  assert.deepEqual(
    {
      learnedCount: zeroStats.stats.learnedCount,
      favoriteCount: zeroStats.stats.favoriteCount,
      attemptCount: zeroStats.stats.attemptCount,
      accuracy: zeroStats.stats.accuracy,
    },
    { learnedCount: 0, favoriteCount: 0, attemptCount: 0, accuracy: null },
  );
  console.log('通过：新用户学习统计从零开始');

  const wordPage = await requestJson('/api/sign-words?page=1&pageSize=1');
  const targetWord = wordPage.list[0];
  assert.ok(targetWord?.id);
  await requestJson(`/api/favorites/${targetWord.id}`, {
    method: 'PUT', token: userLogin.token, body: { isCollect: true },
  });
  await requestJson(`/api/progress/${targetWord.id}`, {
    method: 'PUT', token: userLogin.token, body: { isLearned: true },
  });
  const tests = await requestJson('/api/tests?count=5&types=choice_word,choice_meaning', { token: userLogin.token });
  assert.equal(tests.list.length, 5);
  assert.ok(tests.list.every((question) => question.options.length >= 2));
  const submit = await requestJson('/api/tests/submit', {
    method: 'POST',
    token: userLogin.token,
    body: {
      answers: tests.list.map((question) => ({
        questionId: question.id,
        selectedAnswer: question.options[0],
      })),
    },
  });
  assert.ok(submit.attemptId);
  const stats = await requestJson('/api/stats/overview', { token: userLogin.token });
  assert.equal(stats.stats.learnedCount, 1);
  assert.equal(stats.stats.favoriteCount, 1);
  assert.equal(stats.stats.attemptCount, 1);
  assert.equal(stats.stats.totalQuestions, 5);
  assert.equal(stats.stats.correctCount, submit.correctCount);
  assert.equal(stats.stats.wrongCount, 5 - submit.correctCount);
  assert.equal(stats.stats.accuracy, Math.round((submit.correctCount / 5) * 100));
  assert.ok(stats.stats.lastAttemptTime);
  console.log('通过：已学、收藏、自测记录与正确率统计');

  await requestJson('/api/admin/sign-words', { token: userLogin.token, expected: 401 });
  await requestJson('/api/admin/logs', { token: userLogin.token, expected: 401 });
  console.log('通过：普通用户不能访问任何管理接口');

  const promoted = await requestJson(`/api/admin/users/${userId}/role`, {
    method: 'PUT',
    token: adminLogin.token,
    body: { role: 'sub_admin' },
  });
  assert.equal(promoted.user.role, 'sub_admin');
  const me = await requestJson('/api/auth/me', { token: userLogin.token });
  assert.equal(me.user.role, 'sub_admin');
  console.log('通过：主管理员将普通用户提升为子管理员，权限即时生效');

  const subWords = await requestJson('/api/admin/sign-words?page=1&pageSize=10', {
    token: userLogin.token,
  });
  assert.ok(Number(subWords.total) >= 1);

  const created = await requestJson('/api/admin/sign-words', {
    method: 'POST',
    token: userLogin.token,
    body: {
      categoryId: 3,
      word: `${prefix}新增`,
      difficulty: 1,
      description: '联调创建，不是真实手语释义',
      videoUrl: '',
      imageUrl: '/test-images/placeholder-daily.svg',
      captionUrl: '',
    },
  });
  wordId = created.word.id;
  const [createdTests] = await db.execute(
    'SELECT COUNT(*) AS total FROM sign_test WHERE word_id = ?',
    [wordId],
  );
  assert.ok(Number(createdTests[0].total) >= 4, '新增词条应自动生成多题型题目');
  const updated = await requestJson(`/api/admin/sign-words/${wordId}`, {
    method: 'PUT',
    token: userLogin.token,
    body: {
      categoryId: 3,
      word: `${prefix}新增`,
      difficulty: 2,
      description: '联调修改后的说明，不是真实手语释义',
      videoUrl: '',
      imageUrl: '/test-images/placeholder-daily.svg',
      captionUrl: '',
    },
  });
  assert.equal(updated.word.difficulty, 2);
  console.log('通过：子管理员新增和修改词条');

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z4h8AAAAASUVORK5CYII=',
    'base64',
  );
  const uploadForm = new FormData();
  uploadForm.append('image', new Blob([png], { type: 'image/png' }), 'integration.png');
  const upload = await requestJson('/api/admin/uploads/image', {
    method: 'POST', token: userLogin.token, form: uploadForm,
  });
  assert.match(upload.url, /^\/uploads\/[A-Za-z0-9-]+\.png$/);
  uploadedPath = path.join(uploadsDir, path.basename(upload.url));
  const uploadResponse = await requestRaw(upload.url);
  assert.match(uploadResponse.headers.get('content-type') || '', /^image\/png/);
  assert.equal((await uploadResponse.arrayBuffer()).byteLength, png.byteLength);
  console.log('通过：子管理员上传图片并可通过 /uploads 读取');

  const exportResponse = await requestRaw('/api/admin/sign-words/export', { token: userLogin.token });
  assert.match(exportResponse.headers.get('content-type') || '', /^text\/csv/);
  assert.match(exportResponse.headers.get('content-disposition') || '', /attachment; filename="sign-words-\d{8}\.csv"/);
  const csvBuffer = Buffer.from(await exportResponse.arrayBuffer());
  assert.equal(csvBuffer.subarray(0, 3).toString('hex'), 'efbbbf');
  const csvText = csvBuffer.toString('utf8');
  assert.ok(csvText.startsWith('\uFEFFcategory_id,word,video_url,image_url,caption_url,description,difficulty'));
  assert.ok(csvText.includes(`${prefix}新增`));
  console.log('通过：子管理员一键导出包含全部字段的CSV备份');

  const importForm = new FormData();
  importForm.append(
    'file',
    new Blob([`category_id,word,difficulty,description\r\n3,${importedWord},1,联调导入，不是教学内容\r\n`], { type: 'text/csv' }),
    'integration-admin.csv',
  );
  const imported = await requestJson('/api/admin/sign-words/import', {
    method: 'POST', token: userLogin.token, form: importForm,
  });
  assert.deepEqual(imported, { totalRows: 1, insertedCount: 1, updatedCount: 0 });
  const importedPage = await requestJson(`/api/sign-words?keyword=${encodeURIComponent(importedWord)}`, {
    token: userLogin.token,
  });
  assert.equal(importedPage.list.length, 1);
  importedWordId = importedPage.list[0].id;
  const [importedTests] = await db.execute(
    'SELECT COUNT(*) AS total FROM sign_test WHERE word_id = ?',
    [importedWordId],
  );
  assert.ok(Number(importedTests[0].total) >= 4, 'CSV导入词条应自动生成多题型题目');
  console.log('通过：子管理员CSV导入并自动生成自测题');

  await requestJson('/api/admin/logs', { token: userLogin.token, expected: 401 });
  await requestJson('/api/admin/users', { token: userLogin.token, expected: 401 });
  await requestJson(`/api/admin/users/${userId}/role`, {
    method: 'PUT', token: userLogin.token, body: { role: 'user' }, expected: 401,
  });
  console.log('通过：子管理员不能查看日志、管理用户或调整角色');

  const logs = await requestJson('/api/admin/logs?page=1&pageSize=50', { token: adminLogin.token });
  assert.ok(logs.total >= 5);
  const actions = new Set(logs.list.map((item) => item.action));
  for (const action of ['word.create', 'word.update', 'word.image_upload', 'word.export', 'word.import']) {
    assert.ok(actions.has(action), `日志缺少 ${action}`);
  }
  assert.ok(logs.list.every((item) => !String(item.detail).includes(password)));
  console.log('通过：主管理员查看操作日志，新增/修改/上传/导出/导入均有记录且不含密码');

  const users = await requestJson(`/api/admin/users?keyword=${encodeURIComponent(username)}`, {
    token: adminLogin.token,
  });
  assert.equal(users.list.length, 1);
  assert.equal(users.list[0].role, 'sub_admin');
  assert.ok(!Object.hasOwn(users.list[0], 'passwordHash'));
  console.log('通过：主管理员查询账号角色，响应不包含密码哈希');

  await requestJson(`/api/admin/users/${userId}/role`, {
    method: 'PUT', token: adminLogin.token, body: { role: 'admin' }, expected: 400,
  });
  await requestJson(`/api/admin/users/${adminLogin.user.id}/role`, {
    method: 'PUT', token: adminLogin.token, body: { role: 'user' }, expected: 400,
  });
  console.log('通过：后台不能授予主管理员角色，也不能修改自己的角色');

  await requestJson(`/api/admin/sign-words/${wordId}`, {
    method: 'DELETE', token: userLogin.token,
  });
  await requestJson(`/api/admin/sign-words/${importedWordId}`, {
    method: 'DELETE', token: userLogin.token,
  });
  const deletedPage = await requestJson(`/api/sign-words?keyword=${encodeURIComponent(prefix)}`);
  assert.equal(deletedPage.total, 0);
  console.log('通过：子管理员删除词条并清理其关联自测题');

  const reset = await requestJson(`/api/admin/users/${userId}/role`, {
    method: 'PUT', token: adminLogin.token, body: { role: 'user' },
  });
  assert.equal(reset.user.role, 'user');
  await requestJson('/api/admin/sign-words', { token: userLogin.token, expected: 401 });
  console.log('通过：恢复普通用户后管理权限立即失效');

  console.log('权限、日志、导出、上传与统计联调全部通过。');
} finally {
  try {
    await cleanup();
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.end();
  }
}
