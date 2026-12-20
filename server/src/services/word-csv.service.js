import { parse } from 'csv-parse/sync';
import { HttpError } from '../utils/http-error.js';
import { toCollationKey } from '../utils/collation-key.js';

export const requiredColumns = ['category_id', 'word', 'difficulty'];
export const allowedColumns = new Set([
  ...requiredColumns,
  'video_url',
  'image_url',
  'description',
  'caption_url',
]);
export const exportColumns = [
  'category_id',
  'word',
  'video_url',
  'image_url',
  'caption_url',
  'description',
  'difficulty',
];

function isSafeMediaUrl(value) {
  if (value.startsWith('/')) {
    return !value.startsWith('//') && !value.includes('..') && !value.includes('\\');
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname));
  } catch {
    return false;
  }
}

export function isSafeVideoUrl(value) {
  return Boolean(value) && value.length <= 255 && isSafeMediaUrl(value);
}

export function isSafeCaptionUrl(value) {
  if (!value || value.length > 500 || !isSafeMediaUrl(value)) return false;
  try {
    const pathname = value.startsWith('/')
      ? new URL(value, 'http://localhost').pathname
      : new URL(value).pathname;
    return pathname.toLowerCase().endsWith('.vtt');
  } catch {
    return false;
  }
}

// 示意图只接受站点内路径或 HTTPS 图片地址，避免 http 混合内容和任意协议。
export function isSafeImageUrl(value) {
  if (!value || value.length > 500 || !isSafeMediaUrl(value)) return false;
  try {
    const pathname = value.startsWith('/')
      ? new URL(value, 'http://localhost').pathname
      : new URL(value).pathname;
    return /\.(png|jpe?g|webp|gif|svg)$/i.test(pathname);
  } catch {
    return false;
  }
}

export function parseWordCsv(buffer) {
  let records;
  try {
    const content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    records = parse(content, {
      bom: true,
      columns: (header) => {
        if (new Set(header).size !== header.length) throw new Error('表头重复');
        return header;
      },
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    throw new HttpError(400, 'CSV必须是有效的UTF-8文件，且每行列数一致');
  }

  if (!records.length) throw new HttpError(400, 'CSV没有数据行');
  if (records.length > 5000) throw new HttpError(400, '单次最多导入5000行');
  const columns = Object.keys(records[0]);
  if (requiredColumns.some((column) => !columns.includes(column))
    || columns.some((column) => !allowedColumns.has(column))) {
    throw new HttpError(400, 'CSV表头必须包含category_id、word、difficulty，可选video_url、image_url、caption_url、description');
  }

  const errors = [];
  const seenWords = new Set();
  const rows = records.map((record, index) => {
    const rowNumber = index + 2;
    const categoryId = Number(record.category_id);
    const word = String(record.word || '').trim();
    const videoUrl = String(record.video_url || '').trim();
    const imageUrl = String(record.image_url || '').trim();
    const captionUrl = String(record.caption_url || '').trim();
    const description = String(record.description || '').trim();
    const difficulty = Number(record.difficulty);

    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) errors.push({ row: rowNumber, message: 'category_id无效' });
    if (!word || Array.from(word).length > 100) errors.push({ row: rowNumber, message: 'word为空或超过100字符' });
    const wordKey = toCollationKey(word);
    if (seenWords.has(wordKey)) errors.push({ row: rowNumber, message: 'word在文件内重复（不区分大小写和重音）' });
    if (videoUrl && !isSafeVideoUrl(videoUrl)) errors.push({ row: rowNumber, message: 'video_url无效' });
    if (imageUrl && !isSafeImageUrl(imageUrl)) errors.push({ row: rowNumber, message: 'image_url必须为安全站内或HTTPS图片地址（png/jpg/webp/gif/svg）' });
    if (captionUrl && !isSafeCaptionUrl(captionUrl)) errors.push({ row: rowNumber, message: 'caption_url必须为安全站内或HTTPS的.vtt地址' });
    if (Array.from(description).length > 10000) errors.push({ row: rowNumber, message: 'description过长' });
    if (![1, 2, 3].includes(difficulty)) errors.push({ row: rowNumber, message: 'difficulty必须为1、2或3' });
    seenWords.add(wordKey);

    return { categoryId, word, videoUrl, imageUrl, captionUrl, description, difficulty };
  });

  if (errors.length) {
    throw new HttpError(400, 'CSV数据校验失败', { errors: errors.slice(0, 50) });
  }
  return rows;
}

function escapeCsv(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function wordsToCsv(rows) {
  const lines = [exportColumns.join(',')];
  for (const row of rows) {
    lines.push([
      row.categoryId,
      row.word,
      row.videoUrl,
      row.imageUrl,
      row.captionUrl,
      row.description,
      row.difficulty,
    ].map(escapeCsv).join(','));
  }
  // 带 BOM 便于 Excel 直接识别 UTF-8；字段全部加引号，兼容逗号、换行和引号。
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
