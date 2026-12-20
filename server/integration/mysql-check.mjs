import 'dotenv/config';
import assert from 'node:assert/strict';

// 需要真实 MySQL、已初始化的 schema 和 .env 中的管理员账号。
// 数据均带“联调”标记，不代表真实手语教学内容；finally 中会清理。
const { app } = await import('../src/app.js');
const { db } = await import('../src/config/db.js');

const suffix = Date.now().toString();
const prefix = `联调${suffix}`;
const words = [`${prefix}短`, `${prefix}短长`, `${prefix}备用`];
const userIds = [];
let server;
let baseUrl;

async function request(path, { method = 'GET', token, body, form, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: form || (body === undefined ? undefined : JSON.stringify(body)),
  });
  const payload = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(payload)}`);
  assert.equal(payload.code, expected, `${method} ${path}: HTTP 与响应体 code 应一致`);
  assert.ok(Object.hasOwn(payload, 'data'));
  if (expected === 200) assert.equal(payload.msg, 'success');
  else assert.equal(typeof payload.msg, 'string');
  return payload.data;
}

function csvContent(description) {
  const rows = words.map((word, index) => [
    3,
    word,
    `/integration-placeholder-${index + 1}.mp4`,
    `/integration-placeholder-${index + 1}.vtt`,
    1,
    description,
  ]);
  return [
    'category_id,word,video_url,caption_url,difficulty,description',
    ...rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')),
  ].join('\r\n');
}

async function importCsv(token, description) {
  const form = new FormData();
  form.append('file', new Blob([csvContent(description)], { type: 'text/csv' }), 'integration.csv');
  return request('/api/admin/sign-words/import', { method: 'POST', token, form });
}

async function cleanup() {
  if (userIds.length) {
    await db.query(`DELETE FROM user WHERE id IN (${userIds.map(() => '?').join(',')})`, userIds);
  }
  // CSV 导入会同步生成自测题，必须先删题目再删词条。
  await db.execute(
    `DELETE t FROM sign_test t JOIN sign_word w ON w.id = t.word_id WHERE w.word LIKE ?`,
    [`${prefix}%`],
  );
  await db.execute('DELETE FROM sign_word WHERE word LIKE ?', [`${prefix}%`]);
  const [remainingWords] = await db.execute(
    'SELECT COUNT(*) AS count FROM sign_word WHERE word LIKE ?',
    [`${prefix}%`],
  );
  assert.equal(Number(remainingWords[0].count), 0);
  console.log('清理：联调用户、进度、历史和词条已删除');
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

  const adminLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD },
  });
  assert.equal(adminLogin.user.role, 'admin');
  console.log('通过：管理员登录');

  const username = `it_user_${suffix}`;
  const otherUsername = `it_other_${suffix}`;
  const password = `It_${suffix}_Password`;
  const user = await request('/api/auth/register', {
    method: 'POST',
    body: { username, password, nickname: '联调测试用户' },
  });
  userIds.push(user.user.id);
  const otherUser = await request('/api/auth/register', {
    method: 'POST',
    body: { username: otherUsername, password, nickname: '联调隔离用户' },
  });
  userIds.push(otherUser.user.id);
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });
  const otherLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: otherUsername, password },
  });
  assert.equal(login.user.role, 'user');
  console.log('通过：普通用户注册、登录和角色');

  const form = new FormData();
  form.append('file', new Blob([csvContent('联调测试，不是教学内容')]), 'integration.csv');
  await request('/api/admin/sign-words/import', {
    method: 'POST', token: login.token, form, expected: 401,
  });
  await request('/api/translate', {
    method: 'POST', body: { text: words[0] }, expected: 401,
  });
  console.log('通过：普通用户导入和未登录翻译均被拒绝');

  const firstImport = await importCsv(adminLogin.token, '联调首次导入，不是教学内容');
  assert.deepEqual(firstImport, { totalRows: 3, insertedCount: 3, updatedCount: 0 });
  const secondImport = await importCsv(adminLogin.token, '联调重复导入更新，不是教学内容');
  assert.deepEqual(secondImport, { totalRows: 3, insertedCount: 0, updatedCount: 3 });
  console.log('通过：管理员 CSV 首次导入及重复导入更新统计');

  const wordPage = await request(`/api/sign-words?keyword=${encodeURIComponent(prefix)}&page=1&pageSize=10`);
  assert.equal(Number(wordPage.total), 3);
  assert.equal(wordPage.list.length, 3);
  const byWord = new Map(wordPage.list.map((word) => [word.word, word]));
  const shortWord = byWord.get(words[0]);
  const longWord = byWord.get(words[1]);
  assert.ok(shortWord && longWord);
  assert.equal(longWord.description, '联调重复导入更新，不是教学内容');
  assert.equal(longWord.captionUrl, '/integration-placeholder-2.vtt');
  const detail = await request(`/api/sign-words/${longWord.id}`);
  assert.equal(detail.word.id, longWord.id);
  console.log('通过：MySQL 词条列表、关键词查询和详情');

  const collected = await request(`/api/favorites/${longWord.id}`, {
    method: 'PUT', token: login.token, body: { isCollect: true },
  });
  assert.equal(collected.state.isCollect, true);
  assert.equal(collected.state.lastStudyTime, null);
  const favorites = await request('/api/favorites?page=1&pageSize=10', { token: login.token });
  assert.equal(Number(favorites.total), 1);
  assert.equal(favorites.list[0].wordId, longWord.id);
  assert.equal(favorites.list[0].captionUrl, '/integration-placeholder-2.vtt');
  const progressBeforeStudy = await request('/api/progress?page=1&pageSize=10', { token: login.token });
  assert.equal(Number(progressBeforeStudy.total), 0);
  console.log('通过：收藏、收藏列表，且收藏不产生学习记录');

  const learned = await request(`/api/progress/${longWord.id}`, {
    method: 'PUT', token: login.token, body: { isLearned: true },
  });
  assert.equal(learned.state.isLearned, true);
  assert.equal(learned.state.isCollect, true);
  assert.ok(learned.state.lastStudyTime);
  const progress = await request('/api/progress?page=1&pageSize=10', { token: login.token });
  assert.equal(Number(progress.total), 1);
  assert.equal(progress.list[0].wordId, longWord.id);
  const uncollected = await request(`/api/favorites/${longWord.id}`, {
    method: 'PUT', token: login.token, body: { isCollect: false },
  });
  assert.equal(uncollected.state.isCollect, false);
  assert.equal(uncollected.state.isLearned, true);
  assert.equal(uncollected.state.lastStudyTime, learned.state.lastStudyTime);
  const emptyFavorites = await request('/api/favorites?page=1&pageSize=10', { token: login.token });
  assert.equal(Number(emptyFavorites.total), 0);
  console.log('通过：标记已学、学习进度、取消收藏且互不覆盖');

  const inputText = `${longWord.word}未命中${shortWord.word}`;
  const translation = await request('/api/translate', {
    method: 'POST', token: login.token, body: { text: inputText },
  });
  assert.equal(translation.segments.length, 3);
  assert.deepEqual(translation.segments.map((item) => item.type), ['sign', 'unmatched', 'sign']);
  assert.deepEqual(translation.segments.map((item) => item.text), [longWord.word, '未命中', shortWord.word]);
  assert.equal(translation.segments[0].wordId, longWord.id);
  assert.equal(translation.segments[0].captionUrl, '/integration-placeholder-2.vtt');
  assert.equal(translation.segments[2].wordId, shortWord.id);
  assert.equal(translation.isComplete, false);
  assert.equal(translation.matchedCount, 2);
  assert.ok(translation.historyId);
  console.log('通过：最长匹配、未命中原样保留及完整度标记');

  const history = await request('/api/translate/history?page=1&pageSize=10', { token: login.token });
  assert.equal(Number(history.total), 1);
  assert.equal(history.list[0].id, translation.historyId);
  assert.equal(history.list[0].inputText, inputText);
  assert.deepEqual(history.list[0].result.segments, translation.segments);
  const otherHistory = await request('/api/translate/history?page=1&pageSize=10', {
    token: otherLogin.token,
  });
  assert.equal(Number(otherHistory.total), 0);
  const [storedHistory] = await db.execute(
    'SELECT user_id, input_text, result_json FROM translate_history WHERE id = ?',
    [translation.historyId],
  );
  assert.equal(storedHistory[0].user_id, login.user.id);
  assert.equal(storedHistory[0].input_text, inputText);
  assert.deepEqual(JSON.parse(storedHistory[0].result_json).segments, translation.segments);
  console.log('通过：翻译历史写入 MySQL、当前用户查询和用户隔离');
  console.log('MySQL 真实联调全部通过。');
} finally {
  try {
    await cleanup();
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.end();
  }
}
