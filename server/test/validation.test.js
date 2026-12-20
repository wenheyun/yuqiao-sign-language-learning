import test from 'node:test';
import assert from 'node:assert/strict';
import { readPagination } from '../src/utils/validation.js';
import { toCollationKey } from '../src/utils/collation-key.js';

test('超大页码在访问数据库前返回400', () => {
  assert.throws(
    () => readPagination({ page: '1e308', pageSize: '50' }),
    (error) => error.code === 400,
  );
});

test('正常分页计算正确', () => {
  assert.deepEqual(readPagination({ page: '3', pageSize: '20' }), {
    page: 3,
    pageSize: 20,
    offset: 40,
  });
});

test('CSV查重键忽略大小写和重音', () => {
  assert.equal(toCollationKey('Word'), toCollationKey('word'));
  assert.equal(toCollationKey('résumé'), toCollationKey('resume'));
});
