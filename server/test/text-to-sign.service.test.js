import test from 'node:test';
import assert from 'node:assert/strict';
import { splitTextToSigns } from '../src/services/text-to-sign.service.js';

const words = [
  { id: 1, word: '你', videoUrl: '/you.mp4', description: '', difficulty: 1 },
  { id: 2, word: '你好', videoUrl: '/hello.mp4', description: '', difficulty: 1 },
  { id: 3, word: '字母B', videoUrl: '/b.mp4', description: '', difficulty: 1 },
  { id: 4, word: '谢谢', imageUrl: '/thanks.jpg', description: '', difficulty: 1 },
  { id: 5, word: '字母A', imageUrl: '/letter-a.jpg', description: '', difficulty: 1 },
  { id: 6, word: '数字10', imageUrl: '/ten.jpg', description: '', difficulty: 1 },
  { id: 7, word: '自行车', imageUrl: '/bike.jpg', description: '', difficulty: 2 },
];

test('优先匹配最长词条，语气词按省略处理', () => {
  const result = splitTextToSigns('你好呀', words);
  assert.equal(result.segments[0].text, '你好');
  assert.deepEqual(result.segments[1], { type: 'omitted', text: '呀' });
  assert.equal(result.isComplete, true);
  assert.equal(result.matchedCount, 1);
  assert.equal(result.omittedCount, 1);
});

test('空白作为分隔符，英文字母不区分大小写', () => {
  const result = splitTextToSigns('a 你', words);
  assert.deepEqual(result.segments.map((item) => item.type), ['sign', 'separator', 'sign']);
  assert.equal(result.isComplete, true);
});

test('标点作为分句提示，不计入未命中', () => {
  const result = splitTextToSigns('你好，谢谢！', words);
  assert.deepEqual(result.segments.map((item) => item.type), ['sign', 'punctuation', 'sign', 'punctuation']);
  assert.equal(result.segments[1].text, '，');
  assert.equal(result.isComplete, true);
  assert.equal(result.punctuationCount, 2);
});

test('支持字母、数字和同义词替换，并保留原文', () => {
  const result = splitTextToSigns('a 10 单车', words);
  const signs = result.segments.filter((item) => item.type === 'sign');
  assert.deepEqual(signs.map((item) => item.text), ['字母A', '数字10', '自行车']);
  assert.equal(signs[0].source, 'alias');
  assert.equal(signs[0].matchedText, 'a');
  assert.equal(signs[2].aliasFrom, '单车');
  assert.equal(result.aliasesUsed.length, 3);
  assert.deepEqual(
    result.aliasesUsed.map((item) => `${item.original}→${item.word}`),
    ['a→字母A', '10→数字10', '单车→自行车'],
  );
});

test('没有匹配时保留全部原文', () => {
  const result = splitTextToSigns('未知', words);
  assert.deepEqual(result.segments, [{ type: 'unmatched', text: '未知' }]);
  assert.equal(result.matchedCount, 0);
  assert.equal(result.isComplete, false);
});

test('部分未命中时保留原文并标记不完整', () => {
  const result = splitTextToSigns('你好未知', words);
  assert.equal(result.segments[0].text, '你好');
  assert.deepEqual(result.segments[1], { type: 'unmatched', text: '未知' });
  assert.equal(result.unmatchedCount, 2);
  assert.equal(result.isComplete, false);
});