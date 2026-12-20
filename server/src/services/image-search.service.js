import dns from 'node:dns/promises';
import net from 'node:net';

// 自动配图只用于比赛演示：从公开图片搜索中取第一张可访问的图片，
// 找不到或校验失败时统一回退到本地占位图，绝不伪造教学内容。
export const PLACEHOLDER_IMAGE_URL = '/test-images/placeholder-sign.svg';

// 站内占位图都位于 /test-images/placeholder-*.svg，均视为“还没有真实示意图”。
export function isPlaceholderImageUrl(value) {
  const url = String(value || '').trim();
  return !url || /^\/test-images\/placeholder-[a-z0-9-]+\.svg$/i.test(url);
}

const SEARCH_ENDPOINT = 'https://www.bing.com/images/search';
const SEARCH_TIMEOUT_MS = 7000;
const IMAGE_TIMEOUT_MS = 4500;
const MAX_CANDIDATES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const HEAD_BYTES = 64 * 1024;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
// 按浏览器实际来源校验图片；不少站点会对站外 Referer 返回 403，这类地址入库后必然破图。
const SITE_REFERER = `${(process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '')}/`;

function decodeHtml(value) {
  return String(value)
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

// Bing 图片结果把 JSON 放在 m="..." 属性里，内部引号以 &quot; 编码。
export function parseBingImageHtml(html) {
  const results = [];
  const attributePattern = /m="(\{[^"]*\})"/g;
  let match;
  while ((match = attributePattern.exec(String(html || '')))) {
    try {
      const data = JSON.parse(decodeHtml(match[1]));
      if (typeof data.murl === 'string' && data.murl) {
        results.push({
          imageUrl: data.murl.trim(),
          pageUrl: typeof data.purl === 'string' ? data.purl.trim() : '',
          title: typeof data.t === 'string' ? decodeHtml(data.t) : '',
        });
      }
    } catch {
      // 单条结果解析失败不影响其余候选。
    }
  }
  return results;
}

function isPrivateIpv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateAddress(address) {
  if (net.isIPv4(address)) return isPrivateIpv4(address);
  if (net.isIPv6(address)) {
    const value = address.toLowerCase();
    if (value === '::' || value === '::1') return true;
    if (value.startsWith('fe8') || value.startsWith('fe9')
      || value.startsWith('fea') || value.startsWith('feb')) return true;
    if (value.startsWith('fc') || value.startsWith('fd')) return true;
    if (value.startsWith('::ffff:')) return isPrivateIpv4(value.slice(7));
    return false;
  }
  return true;
}

// 同步的基础校验，便于单元测试；DNS 解析在请求前另行检查。
export function isSafeRemoteUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  const hostname = url.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local')) return false;
  if (net.isIP(hostname)) return !isPrivateAddress(hostname);
  return hostname.includes('.');
}

async function assertPublicHost(urlString) {
  if (!isSafeRemoteUrl(urlString)) throw new Error('图片地址不安全');
  const { hostname } = new URL(urlString);
  if (net.isIP(hostname)) return;
  const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((item) => isPrivateAddress(item.address))) {
    throw new Error('图片域名解析到非公网地址');
  }
}

async function fetchWithRedirects(urlString, options, timeoutMs, maxHops = 3) {
  let current = urlString;
  for (let hop = 0; hop <= maxHops; hop += 1) {
    await assertPublicHost(current);
    const response = await fetch(current, {
      ...options,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new Error('图片重定向缺少地址');
      current = new URL(location, current).toString();
      continue;
    }
    return response;
  }
  throw new Error('图片重定向次数过多');
}

function detectImageType(buffer) {
  if (buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return 'gif';
  }
  if (buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  return null;
}

// 读取图片头部尺寸，用于过滤整页书扫描等极端竖图，避免卡片中出现只剩一条的缩略图。
function detectImageSize(buffer) {
  if (buffer.length >= 24
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.length >= 10 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xda || marker === 0xd9) break;
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

// 卡片按 16:9 展示：过高的整页扫描图会被裁得只剩局部，直接排除。
function hasUsableAspectRatio(buffer) {
  const size = detectImageSize(buffer);
  if (!size || !size.width || !size.height) return true;
  const ratio = size.height / size.width;
  return ratio <= 1.6 && ratio >= 1 / 3;
}

async function readHead(response) {
  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > MAX_IMAGE_BYTES) return Buffer.alloc(0);
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  try {
    while (total < HEAD_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      chunks.push(chunk);
      total += chunk.length;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks);
}

async function isUsableImage(url) {
  const response = await fetchWithRedirects(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8',
      Referer: SITE_REFERER,
      Range: `bytes=0-${HEAD_BYTES - 1}`,
    },
  }, IMAGE_TIMEOUT_MS);
  if (response.status !== 200 && response.status !== 206) return false;
  const buffer = await readHead(response);
  return Boolean(detectImageType(buffer)) && hasUsableAspectRatio(buffer);
}

async function searchCandidates(query) {
  const url = `${SEARCH_ENDPOINT}?q=${encodeURIComponent(query)}&form=HDRSC2&first=1`;
  const response = await fetchWithRedirects(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
    },
  }, SEARCH_TIMEOUT_MS);
  if (process.env.IMAGE_SEARCH_DEBUG) {
    console.error('[image-search]', query, response.status, response.url);
  }
  if (!response.ok) return [];
  const html = await response.text();
  return parseBingImageHtml(html);
}

function normalizeCandidateUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const upgraded = trimmed.startsWith('http://') ? `https://${trimmed.slice(7)}` : trimmed;
  return isSafeRemoteUrl(upgraded) ? upgraded : '';
}

function normalizeText(value) {
  return String(value || '').replace(/[\s\u3000]+/g, '').toLowerCase();
}

const IRRELEVANT_TITLE = /(字体|字帖|笔顺|输入法|二维码|图标|logo|app下载|应用商店|在线观看|视频封面|词典_360|包图网|千库网|摄图网|昵图网)/i;

// 只接受标题包含完整词条且明确与手语相关的图片，避免把字帖、图标或新闻图当成手语示意。
function scoreCandidate(candidate, word) {
  const wordKey = normalizeText(word);
  const title = normalizeText(candidate.title);
  const page = normalizeText(candidate.pageUrl);
  if (!wordKey || !title.includes(wordKey)) return -1;
  if (IRRELEVANT_TITLE.test(candidate.title)) return -1;
  const signTitle = title.includes('手语') || title.includes('signlanguage') || title.includes('sign');
  const signPage = page.includes('shouyu') || page.includes('sign-language') || page.includes('signlanguage');
  if (!signTitle && !signPage) return -1;
  let score = signTitle ? 3 : 2;
  if (/图解|分解|动作|示意|教程/.test(candidate.title)) score += 1;
  // 明确标注“国家通用手语/通用手语”的来源优先于泛手语内容。
  if (/国家通用手语|通用手语/.test(candidate.title) || /国家通用手语|tongyongshouyu/.test(candidate.pageUrl)) {
    score += 2;
  }
  return score;
}

/**
 * 按“词条 + 手语图解/动作”检索公开图片，校验可访问后返回最相关的一张。
 * 任何网络异常都返回 null，由调用方回退统一占位图。
 */
export async function searchWordImage(word) {
  const queries = [
    `${word} 手语 图解`,
    `${word} 手语 动作`,
    `${word} 国家通用手语`,
  ];
  const settled = await Promise.allSettled(queries.map((query) => searchCandidates(query)));
  const seen = new Set();
  const candidates = [];
  for (const [queryIndex, item] of settled.entries()) {
    if (item.status !== 'fulfilled') continue;
    for (const candidate of item.value) {
      const imageUrl = normalizeCandidateUrl(candidate.imageUrl);
      if (!imageUrl || seen.has(imageUrl)) continue;
      const score = scoreCandidate(candidate, word);
      if (score < 0) continue;
      seen.add(imageUrl);
      candidates.push({ ...candidate, imageUrl, query: queries[queryIndex], score });
    }
  }
  if (!candidates.length) return null;

  candidates.sort((a, b) => b.score - a.score);
  const shortlist = candidates.slice(0, MAX_CANDIDATES);
  const checks = await Promise.all(shortlist.map(async (candidate) => {
    try {
      return await isUsableImage(candidate.imageUrl);
    } catch {
      return false;
    }
  }));
  const index = checks.findIndex(Boolean);
  return index >= 0 ? shortlist[index] : null;
}

export { detectImageSize, detectImageType };
