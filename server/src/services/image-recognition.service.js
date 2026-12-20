import fs from 'node:fs';

// 站内图示指纹：每张授权/自制示意图缩放为 32×32 灰度图，共 1024 个 0-255 数值。
// 浏览器只上传这组向量，不上传原图；服务端也只保存这份静态索引。
const indexFile = new URL('../data/image-index.json', import.meta.url);
const INDEX = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
const SIZE = Number(INDEX.size) || 32;
const LENGTH = SIZE * SIZE;
const ITEMS = Array.isArray(INDEX.items) ? INDEX.items : [];

export const IMAGE_INDEX_META = Object.freeze({
  size: SIZE,
  length: LENGTH,
  count: ITEMS.length,
  generatedAt: INDEX.generatedAt || '',
});

function correlation(left, right) {
  let leftMean = 0;
  let rightMean = 0;
  for (let i = 0; i < LENGTH; i += 1) {
    leftMean += left[i];
    rightMean += right[i];
  }
  leftMean /= LENGTH;
  rightMean /= LENGTH;

  let covariance = 0;
  let leftVariance = 0;
  let rightVariance = 0;
  for (let i = 0; i < LENGTH; i += 1) {
    const l = left[i] - leftMean;
    const r = right[i] - rightMean;
    covariance += l * r;
    leftVariance += l * l;
    rightVariance += r * r;
  }
  if (leftVariance === 0 || rightVariance === 0) return 0;
  return covariance / Math.sqrt(leftVariance * rightVariance);
}

function confidenceOf(score) {
  if (score >= 0.97) return 'high';
  if (score >= 0.85) return 'medium';
  return 'low';
}

/**
 * 在 240 张站内图示中检索最相近的词条。
 * @param {number[][]} vectors 1-5 组 32×32 灰度向量（同一图片的不同裁切）
 * @param {{limit?: number}} options
 */
export function recognizeVectors(vectors, { limit = 3 } = {}) {
  if (!Array.isArray(vectors) || !vectors.length) {
    throw new Error('缺少图像指纹');
  }

  const scored = ITEMS.map((item) => {
    let best = 0;
    for (const vector of vectors) {
      const score = correlation(item.vector, vector);
      if (score > best) best = score;
    }
    return {
      wordId: item.wordId,
      word: item.word,
      imageUrl: item.imageUrl,
      score: Math.max(0, Math.min(1, best)),
    };
  }).sort((a, b) => b.score - a.score || a.wordId - b.wordId);

  const best = scored[0];
  const threshold = 0.7;
  if (!best || best.score < threshold) {
    return {
      matched: false,
      matches: [],
      bestScore: best ? Number(best.score.toFixed(4)) : 0,
      indexSize: ITEMS.length,
      confidence: 'none',
      ambiguous: false,
      notice: '没有找到足够相近的站内图示。请确认图片包含完整的手语示意图，或改用关键词搜索。',
    };
  }

  const matches = scored
    .filter((item) => item.score >= Math.max(threshold, best.score - 0.15))
    .slice(0, limit)
    .map((item) => ({
      ...item,
      score: Number(item.score.toFixed(4)),
      confidence: confidenceOf(item.score),
    }));

  const runnerUp = scored[1];
  const ambiguous = Boolean(runnerUp && best.score - runnerUp.score < 0.02);
  const notice = ambiguous
    ? '多个词条使用了相同或非常接近的图示，请根据释义人工确认。'
    : '结果按图示相似度排序；识图只做站内图示检索，不能替代真人辨认，请点开词条核对。';

  return {
    matched: true,
    matches,
    bestScore: Number(best.score.toFixed(4)),
    indexSize: ITEMS.length,
    confidence: confidenceOf(best.score),
    ambiguous,
    notice,
  };
}

export { LENGTH as IMAGE_INDEX_LENGTH, SIZE as IMAGE_INDEX_SIZE };