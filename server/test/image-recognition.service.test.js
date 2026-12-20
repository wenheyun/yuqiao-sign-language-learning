import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { recognizeVectors, IMAGE_INDEX_META } from '../src/services/image-recognition.service.js';

const index = JSON.parse(fs.readFileSync(new URL('../src/data/image-index.json', import.meta.url), 'utf8'));

test('索引元信息与向量长度一致', () => {
  assert.equal(IMAGE_INDEX_META.size, 32);
  assert.equal(IMAGE_INDEX_META.length, 1024);
  assert.equal(IMAGE_INDEX_META.count, index.items.length);
  assert.ok(index.items.length >= 240);
  for (const item of index.items) assert.equal(item.vector.length, 1024);
});

test('用索引中的原图指纹能匹配回对应词条', () => {
  const target = index.items.find((item) => item.word === '谢谢');
  assert.ok(target);
  const result = recognizeVectors([target.vector]);
  assert.equal(result.matched, true);
  assert.ok(result.bestScore > 0.99);
  assert.ok(result.matches.some((item) => item.word === '谢谢'));
});

test('无纹理或空白指纹不会误报匹配', () => {
  const result = recognizeVectors([Array(1024).fill(255)]);
  assert.equal(result.matched, false);
  assert.deepEqual(result.matches, []);
});

test('相近图示会提示人工确认', () => {
  const target = index.items.find((item) => item.word === '对不起');
  assert.ok(target);
  const result = recognizeVectors([target.vector]);
  assert.equal(result.matched, true);
  assert.ok(result.matches.length >= 2);
  assert.equal(result.ambiguous, true);
});