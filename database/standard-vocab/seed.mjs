// 生成并导入“学习示范词库”，同时重建多题型自测题库。
// 用法：node D:/Codex/sign-language-learning/database/standard-vocab/seed.mjs
// 事务写入；不打印数据库凭据。可重复执行：词条按 word 更新，题目按 (word_id,type) 更新。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, WORDS } from './vocabulary.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '../..');
process.loadEnvFile(path.join(projectRoot, 'server/.env'));
const require = createRequire(path.join(projectRoot, 'server/package.json'));
const mysql = require('mysql2/promise');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => [
  1,
  `字母${letter}`,
  `汉语手指字母${letter}，用一只手比出英文字母${letter}的形状。`,
  '手指字母',
  1,
]);
const NUMBERS = Array.from({ length: 10 }, (_, index) => {
  const number = index + 1;
  return [2, `数字${number}`, `国家通用手语中的数字${number}，用手势表示数量${number}。`, '数量', 1];
});

const ALL_WORDS = [...LETTERS, ...NUMBERS, ...WORDS];
const words = ALL_WORDS.map(([categoryId, word, meaning, keyword, difficulty]) => ({
  categoryId,
  word,
  meaning,
  keyword,
  difficulty,
}));

function assertDataset() {
  const seen = new Set();
  for (const item of words) {
    if (seen.has(item.word)) throw new Error(`词语重复：${item.word}`);
    seen.add(item.word);
    if (!item.meaning.includes(item.keyword)) {
      throw new Error(`关键词不在释义中：${item.word}`);
    }
    if (!CATEGORIES.some(([id]) => id === item.categoryId)) {
      throw new Error(`分类不存在：${item.word}`);
    }
  }
  for (const [id, name] of CATEGORIES) {
    const count = words.filter((item) => item.categoryId === id).length;
    if (count < 4) throw new Error(`分类“${name}”不足 4 个词，无法生成选项`);
  }
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function writeCsv() {
  const header = 'category_id,word,video_url,image_url,difficulty,description';
  const rows = words.map((item) => [
    item.categoryId,
    item.word,
    '',
    '',
    item.difficulty,
    item.meaning,
  ].map(csvCell).join(','));
  fs.writeFileSync(path.join(here, 'words.csv'), `${header}\n${rows.join('\n')}\n`, 'utf8');
}

// 选项优先取同分类词语，避免学习者仅凭主题猜答案；固定轮转，便于复现。
function pickDistractors(list, index, size = 3) {
  const result = [];
  for (let offset = 1; result.length < size && offset <= list.length; offset += 1) {
    const candidate = list[(index + offset) % list.length];
    if (!result.includes(candidate)) result.push(candidate);
  }
  return result;
}

function rotate(items, index) {
  const offset = index % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function buildQuestions(word, index, sameCategory) {
  const others = sameCategory.filter((item) => item.word !== word.word);
  if (others.length < 3) throw new Error(`分类词条不足：${word.word}`);

  const meaningDistractors = pickDistractors(others.map((item) => item.meaning), index, 3);
  const wordDistractors = pickDistractors(others.map((item) => item.word), index, 3);
  const choiceWordOptions = rotate([word.meaning, ...meaningDistractors], index);
  const choiceMeaningOptions = rotate([word.word, ...wordDistractors], index);

  return [
    {
      type: 'choice_word',
      question: `“${word.word}”的释义是？`,
      answer: word.meaning,
      options: choiceWordOptions,
    },
    {
      type: 'choice_meaning',
      question: `下列哪个词语对应释义：“${word.meaning}”？`,
      answer: word.word,
      options: choiceMeaningOptions,
    },
    {
      type: 'fill_word',
      question: `释义：“${word.meaning}”，请填写对应的词语。`,
      answer: word.word,
      options: [],
    },
    {
      type: 'fill_meaning',
      question: `请补全词语“${word.word}”的释义：${word.meaning.replace(word.keyword, '______')}`,
      answer: word.keyword,
      options: [],
    },
    {
      type: 'practical',
      question: `请对照参考示意图，练习“${word.word}”的手语动作；本题不自动判分。`,
      answer: word.word,
      options: [],
    },
  ];
}

assertDataset();
writeCsv();

const connection = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
  // 线上托管 MySQL 经公网代理时需显式启用 TLS；本地直连可保持 DB_SSL 未设置。
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

try {
  await connection.beginTransaction();

  for (const [id, name, sort] of CATEGORIES) {
    await connection.execute(
      `INSERT INTO sign_category (id, category_name, sort) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE category_name = VALUES(category_name), sort = VALUES(sort)`,
      [id, name, sort],
    );
  }

  for (const item of words) {
    await connection.execute(
      `INSERT INTO sign_word (category_id, word, video_url, image_url, caption_url, description, difficulty)
       VALUES (?, ?, '', '', '', ?, ?)
       ON DUPLICATE KEY UPDATE
         category_id = VALUES(category_id),
         description = VALUES(description),
         difficulty = VALUES(difficulty)`,
      [item.categoryId, item.word, item.meaning, item.difficulty],
    );
  }

  const [storedRows] = await connection.query(
    `SELECT w.id, w.word, w.description AS meaning, w.category_id, w.difficulty
     FROM sign_word w
     WHERE w.word IN (${words.map(() => '?').join(',')})`,
    words.map((item) => item.word),
  );
  const byWord = new Map(words.map((item) => [item.word, item]));
  const stored = storedRows.map((row) => ({
    ...row,
    keyword: byWord.get(row.word).keyword,
  }));

  let questionCount = 0;
  for (let index = 0; index < stored.length; index += 1) {
    const word = stored[index];
    const sameCategory = stored.filter((item) => item.category_id === word.category_id);
    const questions = buildQuestions(word, index, sameCategory);
    for (const question of questions) {
      const options = [...question.options, null, null, null, null].slice(0, 4);
      await connection.execute(
        `INSERT INTO sign_test (word_id, type, question, answer, option_a, option_b, option_c, option_d)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           question = VALUES(question),
           answer = VALUES(answer),
           option_a = VALUES(option_a),
           option_b = VALUES(option_b),
           option_c = VALUES(option_c),
           option_d = VALUES(option_d)`,
        [word.id, question.type, question.question, question.answer, ...options],
      );
      questionCount += 1;
    }
  }

  await connection.commit();

  const [[wordStats]] = await connection.query(
    `SELECT COUNT(*) AS total,
            SUM(video_url = '') AS missing_video,
            SUM(image_url = '' OR image_url LIKE '/test-images/placeholder-%') AS placeholder_image
     FROM sign_word`,
  );
  const [[testStats]] = await connection.query(
    'SELECT COUNT(*) AS total FROM sign_test',
  );
  const [typeStats] = await connection.query(
    'SELECT type, COUNT(*) AS total FROM sign_test GROUP BY type ORDER BY type',
  );
  console.log(JSON.stringify({
    importedWords: words.length,
    questionCount,
    database: {
      words: Number(wordStats.total),
      tests: Number(testStats.total),
      missingVideo: Number(wordStats.missing_video || 0),
      placeholderImage: Number(wordStats.placeholder_image || 0),
      types: Object.fromEntries(typeStats.map((row) => [row.type, Number(row.total)])),
    },
    csv: path.join(here, 'words.csv'),
    notice: '释义由项目编写，非官方教材释义；图片留空，由页面按需联网检索并回退占位图。',
  }, null, 2));
} catch (error) {
  await connection.rollback().catch(() => {});
  throw error;
} finally {
  await connection.end();
}
