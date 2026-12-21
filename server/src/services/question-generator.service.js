import { db } from '../config/db.js';

// 根据词条自动维护自测题，保证后台新增、编辑、CSV 导入后题库同步更新。
// 选择题至少需要 4 个同分类词条；不足时退化为填空/实操题，已有题型不会被误删。
const TYPE_CHOICE_WORD = 'choice_word';
const TYPE_CHOICE_MEANING = 'choice_meaning';
const TYPE_FILL_WORD = 'fill_word';
const TYPE_FILL_MEANING = 'fill_meaning';
const TYPE_PRACTICAL = 'practical';

function uniqueBy(items, key) {
  const seen = new Set();
  return items.filter((item) => {
    const value = key(item);
    if (!value || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

export function buildQuestionRows(word, peers, keyword = '') {
  const meaning = String(word.description || '').trim();
  if (!meaning) return [];

  const options = uniqueBy(
    peers
      .filter((item) => item.id !== word.id)
      .map((item) => ({ word: item.word, meaning: String(item.description || '').trim() }))
      .filter((item) => item.word && item.meaning && item.meaning !== meaning),
    (item) => item.meaning,
  );
  const rows = [];
  const optionPool = options.slice(0, 12);
  const wordPool = uniqueBy(options, (item) => item.word).slice(0, 12);
  const pickDistractors = (pool) => {
    const copy = [...pool];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }
    return copy.slice(0, 3);
  };

  if (optionPool.length >= 3) {
    const meanings = pickDistractors(optionPool).map((item) => item.meaning);
    const choices = [...meanings, meaning];
    for (let index = choices.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [choices[index], choices[swap]] = [choices[swap], choices[index]];
    }
    rows.push({
      type: TYPE_CHOICE_WORD,
      question: `“${word.word}”的释义是？`,
      answer: meaning,
      options: choices,
    });
  }

  if (wordPool.length >= 3) {
    const words = pickDistractors(wordPool).map((item) => item.word);
    const choices = [...words, word.word];
    for (let index = choices.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [choices[index], choices[swap]] = [choices[swap], choices[index]];
    }
    rows.push({
      type: TYPE_CHOICE_MEANING,
      question: `下列哪个词语对应释义：“${meaning}”？`,
      answer: word.word,
      options: choices,
    });
  }

  rows.push({
    type: TYPE_FILL_WORD,
    question: `释义：“${meaning}”，请填写对应的词语。`,
    answer: word.word,
    options: [],
  });

  const normalizedKeyword = String(keyword || '').trim();
  if (normalizedKeyword && meaning.includes(normalizedKeyword)) {
    rows.push({
      type: TYPE_FILL_MEANING,
      question: `请补全词语“${word.word}”的释义：${meaning.replace(normalizedKeyword, '______')}`,
      answer: normalizedKeyword,
      options: [],
    });
  }

  rows.push({
    type: TYPE_PRACTICAL,
    question: `请对照参考示意图，练习“${word.word}”的手语动作；本题不自动判分。`,
    answer: word.word,
    options: [],
  });

  return rows;
}

async function loadPeers(connection, word) {
  const [categoryPeers] = await connection.execute(
    `SELECT id, word, description FROM sign_word
     WHERE category_id = ? AND id <> ?
     ORDER BY id ASC`,
    [word.category_id, word.id],
  );
  if (categoryPeers.filter((item) => String(item.description || '').trim()).length >= 3) {
    return categoryPeers;
  }
  const [allPeers] = await connection.execute(
    `SELECT id, word, description FROM sign_word
     WHERE id <> ? AND description <> ''
     ORDER BY id ASC`,
    [word.id],
  );
  return allPeers;
}

export async function regenerateWordTests(wordId, connection = db) {
  const [wordRows] = await connection.execute(
    'SELECT id, category_id, word, description FROM sign_word WHERE id = ? LIMIT 1',
    [wordId],
  );
  const word = wordRows[0];
  if (!word) return 0;

  if (!String(word.description || '').trim()) {
    await connection.execute('DELETE FROM sign_test WHERE word_id = ?', [word.id]);
    return 0;
  }

  const [keywordRows] = await connection.execute(
    'SELECT answer FROM sign_test WHERE word_id = ? AND type = ? LIMIT 1',
    [word.id, TYPE_FILL_MEANING],
  );
  const existingKeyword = keywordRows[0]?.answer || '';
  const peers = await loadPeers(connection, word);
  const rows = buildQuestionRows(word, peers, existingKeyword);
  if (existingKeyword && !rows.some((row) => row.type === TYPE_FILL_MEANING)) {
    // 释义已被修改且不再包含原关键词，删除会泄露旧内容的补全题。
    await connection.execute(
      'DELETE FROM sign_test WHERE word_id = ? AND type = ?',
      [word.id, TYPE_FILL_MEANING],
    );
  }
  for (const row of rows) {
    await connection.execute(
      `INSERT INTO sign_test
        (word_id, type, question, answer, option_a, option_b, option_c, option_d)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (word_id, type) DO UPDATE SET
         question = EXCLUDED.question,
         answer = EXCLUDED.answer,
         option_a = EXCLUDED.option_a,
         option_b = EXCLUDED.option_b,
         option_c = EXCLUDED.option_c,
         option_d = EXCLUDED.option_d`,
      [
        word.id,
        row.type,
        row.question,
        row.answer,
        row.options[0] || null,
        row.options[1] || null,
        row.options[2] || null,
        row.options[3] || null,
      ],
    );
  }
  return rows.length;
}
