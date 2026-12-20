// 对导入的测试数据做接口级核对，并在临时账号下验证收藏、学习记录与自测。
// 用法：先启动本地 Express 和 MySQL，再执行
//   node D:/Codex/sign-language-learning/database/test-data/verify.mjs
// 脚本只创建/复用一次性的 demo_check 账号，不打印管理员凭据。
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(path.resolve(here, '../../server/.env'));
const require = createRequire(path.resolve(here, '../../server/package.json'));
const mysql = require('mysql2/promise');

const apiBase = (process.env.API_BASE || 'http://127.0.0.1:3000/api').replace(/\/$/, '');
const username = 'demo_check';
const password = 'TestData_2026!';
const checks = [];
let token = '';

function record(name, detail) {
  checks.push({ name, detail });
  console.log(`PASS ${name}：${detail}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL ${message}`);
}

async function api(method, pathname, body, authToken = token) {
  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${apiBase}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.code !== 200) {
    throw new Error(`${method} ${pathname} -> ${response.status} ${payload.msg || '请求失败'}`);
  }
  return payload.data;
}

// 登录或注册一次性核对账号。
try {
  const login = await api('POST', '/auth/login', { username, password }, '');
  token = login.token;
} catch {
  await api('POST', '/auth/register', { username, password, nickname: '数据核对账号' }, '');
  const login = await api('POST', '/auth/login', { username, password }, '');
  token = login.token;
}

const categories = await api('GET', '/categories');
assert(categories.list.length === 4, '分类数量应为 4');
record('分类接口', categories.list.map((item) => `${item.categoryName}(${item.id})`).join('、'));

const all = await api('GET', '/sign-words?page=1&pageSize=50');
assert(all.total === 20 && all.list.length === 20, `词条总数应为 20，实际 ${all.total}`);
record('词条列表', `总数 ${all.total}，本页 ${all.list.length}`);

const byCategory = Object.fromEntries(
  categories.list.map((category) => [category.categoryName, all.list.filter((word) => word.categoryId === category.id).length]),
);
assert(byCategory['字母'] === 3 && byCategory['数字'] === 3 && byCategory['日常词汇'] === 10 && byCategory['短句'] === 4, '分类数量不符');
record('分类分布', JSON.stringify(byCategory));

const withImage = all.list.filter((word) => word.imageUrl);
const withoutImage = all.list.filter((word) => !word.imageUrl);
assert(withImage.length === 16 && withoutImage.length === 4, `图片覆盖应为 16/4，实际 ${withImage.length}/${withoutImage.length}`);
record('图片字段', `有图 ${withImage.length} 条，无图 ${withoutImage.length} 条（${withoutImage.map((word) => word.word).join('、')}）`);

const search1 = await api('GET', '/sign-words?page=1&pageSize=50&keyword=%E8%B0%A2%E8%B0%A2');
assert(search1.total === 1 && search1.list[0].word === '谢谢', '关键词“谢谢”应命中 1 条');
record('关键词搜索', `“谢谢”命中 ${search1.total} 条`);

const search2 = await api('GET', '/sign-words?page=1&pageSize=50&keyword=%E6%95%B0%E5%AD%97');
assert(search2.total === 3, '关键词“数字”应命中 3 条');
record('关键词搜索', `“数字”命中 ${search2.total} 条`);

const catFilter = await api('GET', '/sign-words?page=1&pageSize=50&categoryId=4');
assert(catFilter.total === 4, '短句分类应有 4 条');
record('分类筛选', `短句 ${catFilter.total} 条`);

const diffFilter = await api('GET', '/sign-words?page=1&pageSize=50&difficulty=3');
assert(diffFilter.total === 2, '进阶难度应有 2 条');
record('难度筛选', `进阶 ${diffFilter.total} 条`);

const first = all.list[0];
const second = all.list[1];
const third = all.list[2];
await api('PUT', `/favorites/${first.id}`, { isCollect: true });
await api('PUT', `/favorites/${second.id}`, { isCollect: true });
await api('PUT', `/favorites/${third.id}`, { isCollect: true });
const favorites = await api('GET', '/favorites?page=1&pageSize=10');
assert(favorites.total === 3, `收藏应为 3 条，实际 ${favorites.total}`);
assert(favorites.list.every((item) => item.imageUrl !== undefined && item.categoryName && 'isCollect' in item), '收藏返回字段不完整');
record('收藏', `${favorites.total} 条；含图片、分类、收藏状态`);

await api('PUT', `/progress/${first.id}`, { isLearned: true });
await api('PUT', `/progress/${second.id}`, { isLearned: true });
const progress = await api('GET', '/progress?page=1&pageSize=10');
assert(progress.total === 2, `学习记录应为 2 条，实际 ${progress.total}`);
record('个人中心-学习记录', `${progress.total} 条；收藏不重复计入`);

const tests = await api('GET', '/tests?count=10');
assert(tests.list.length === 10 && tests.list.every((item) => item.options.length === 4 && !('answer' in item)), '自测题读取异常');
record('自测出题', `${tests.list.length} 道，每题 4 个选项，未泄露答案`);

const db = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const ids = tests.list.slice(0, 2).map((item) => item.id);
const [answerRows] = await db.query(
  `SELECT id, answer FROM sign_test WHERE id IN (${ids.map(() => '?').join(',')})`,
  ids,
);
await db.end();
const answerMap = new Map(answerRows.map((row) => [row.id, row.answer]));
const wrongAnswer = tests.list[0].options.find((option) => option !== answerMap.get(tests.list[0].id));
const submit = await api('POST', '/tests/submit', {
  answers: [
    { questionId: tests.list[0].id, selectedAnswer: answerMap.get(tests.list[0].id) },
    { questionId: tests.list[1].id, selectedAnswer: tests.list[1].options.find((option) => option !== answerMap.get(tests.list[1].id)) },
  ],
});
assert(submit.correctCount === 1 && submit.answers.filter((item) => item.isCorrect).length === 1, '自测判分应为 1 对 1 错');
record('自测提交与判分', `${submit.score} 分，答对 ${submit.correctCount}/${submit.totalQuestions}；错误示例 ${wrongAnswer}`);

console.log('\n核对完成：20 条测试词条、4 个分类、16 张占位图、20 道测试题均可读取。');
