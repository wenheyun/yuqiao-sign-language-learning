function codePointLength(text) {
  return Array.from(text).length;
}

// 标点只用于分句提示，不生成手势，也不计入“未命中”。
const PUNCTUATION = new Set(Array.from('，。！？；：、,.!?;:…—～~（）()【】[]《》〈〉「」『』“”‘’"\'·'));
// 手语通常省略虚词和语气词，用表情、语境和非手动标记表达。
const OMITTED_PARTICLES = new Set(Array.from('的了吗呢吧啊呀哦嗯着过地得嘛啦呗罢了'));
// 同义词只做“透明替换”：结果里会返回原文，避免用户误以为词库直接收录了该词。
const WORD_ALIASES = [
  ['单车', '自行车'],
  ['的士', '出租车'],
  ['洗手间', '厕所'],
  ['卫生间', '厕所'],
  ['大夫', '医生'],
  ['教师', '老师'],
  ['双亲', '父母'],
  ['孩童', '孩子'],
  ['老者', '老人'],
  ['兄长', '哥哥'],
  ['姊姊', '姐姐'],
];
const CHINESE_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function normalizeChar(char) {
  return char.normalize('NFKC').toLocaleLowerCase('en-US');
}

function isWhitespace(char) {
  return /\s/u.test(char);
}

function isPunctuation(char) {
  return PUNCTUATION.has(char) || /[\u3001\u3002\uff0c\uff1b\uff1a\uff1f\uff01]/u.test(char);
}

function buildWordIndex(words) {
  const byFirstChar = new Map();
  const aliases = [];
  const wordSet = new Set(words.map((item) => item.word));

  function add(word, matchText, source) {
    const matchChars = Array.from(matchText).map(normalizeChar);
    if (!matchChars.length || matchChars.some((char) => !char)) return;
    const firstChar = matchChars[0];
    const candidates = byFirstChar.get(firstChar) || [];
    candidates.push({
      word,
      matchChars,
      matchKey: matchChars.join(''),
      source,
      aliasText: source === 'alias' ? matchText : '',
    });
    byFirstChar.set(firstChar, candidates);
  }

  for (const word of words) {
    add(word, word.word, 'word');
  }

  // 单字母输入可直接命中“字母A”，数字输入可直接命中“数字1”。
  for (const word of words) {
    const letterMatch = /^字母([A-Za-z])$/.exec(word.word);
    if (letterMatch) {
      aliases.push([letterMatch[1], word.word]);
      aliases.push([letterMatch[1].toUpperCase(), word.word]);
    }
    const digitMatch = /^数字(\d+)$/.exec(word.word);
    if (digitMatch) {
      aliases.push([digitMatch[1], word.word]);
      const value = Number(digitMatch[1]);
      if (value >= 1 && value <= 9) aliases.push([CHINESE_DIGITS[value], word.word]);
      if (value === 10) aliases.push(['十', word.word]);
    }
  }
  for (const [alias, target] of WORD_ALIASES) {
    if (wordSet.has(target)) aliases.push([alias, target]);
  }

  const wordByText = new Map(words.map((word) => [word.word, word]));
  for (const [alias, target] of aliases) {
    const word = wordByText.get(target);
    if (!word) continue;
    // 已经被词库原词占用的输入不注册同义词，避免掩盖原词。
    const aliasChars = Array.from(alias).map(normalizeChar);
    const firstChar = aliasChars[0];
    const existing = byFirstChar.get(firstChar) || [];
    const normalizedAlias = aliasChars.join('');
    if (existing.some((item) => item.matchKey === normalizedAlias
      && (item.source === 'word' || item.word.id === word.id))) {
      continue;
    }
    add(word, alias, 'alias');
  }

  for (const candidates of byFirstChar.values()) {
    candidates.sort((a, b) => b.matchChars.length - a.matchChars.length
      || Number(a.source !== 'word') - Number(b.source !== 'word')
      || a.word.id - b.word.id);
  }
  return { byFirstChar, aliasCount: aliases.length };
}

function pushGrouped(segments, type, char) {
  const last = segments[segments.length - 1];
  if (last && last.type === type) {
    last.text += char;
    return;
  }
  segments.push({ type, text: char });
}

function buildNotes({ unmatchedText, omittedText, punctuationText, aliasesUsed, input }) {
  const notes = ['按词典最长匹配生成手语词条顺序；这不是语法级 AI 翻译，未收录内容不会编造。'];
  if (aliasesUsed.length) {
    const pairs = aliasesUsed.map((item) => `${item.original}→${item.word}`).join('、');
    notes.push(`已做同义词替换：${pairs}。结果中保留了原文，便于核对。`);
  }
  if (omittedText) {
    notes.push(`“${omittedText}”属于虚词或语气词，手语中通常省略，由表情和语境表达。`);
  }
  if (punctuationText) {
    notes.push('标点只用于分句提示，不生成独立手势。');
  }
  if (unmatchedText) {
    notes.push(`“${unmatchedText}”暂未收录，已原样保留；可到学习中心搜索相近词条。`);
  }
  if (/[吗呢]/u.test(input) || /[?？]/u.test(input)) {
    notes.push('检测到疑问表达：手语疑问句通常配合挑眉、前倾等非手动标记，本演示仅展示词条顺序。');
  }
  if (/[不没别未无]/u.test(input)) {
    notes.push('检测到否定表达：建议补齐否定手势并配合摇头表情；若词库未收录，会保留原文。');
  }
  if (/请/u.test(input)) {
    notes.push('礼貌语气已按词条展示，实际表达可配合点头、微笑和放慢节奏。');
  }
  return notes;
}

// 纯函数：按词典最长匹配拆分，支持标点、虚词、字母/数字和有限同义词；
// 未命中内容绝不伪造手语结果。
export function splitTextToSigns(input, words) {
  const chars = Array.from(String(input ?? ''));
  const { byFirstChar } = buildWordIndex(words);
  const segments = [];
  let index = 0;
  let unmatched = '';
  let unmatchedCount = 0;
  let omittedCount = 0;
  let punctuationCount = 0;
  let matchedCount = 0;
  const aliasesUsed = [];

  const flushUnmatched = () => {
    if (!unmatched) return;
    segments.push({ type: 'unmatched', text: unmatched });
    unmatched = '';
  };

  while (index < chars.length) {
    const char = chars[index];

    if (isWhitespace(char)) {
      flushUnmatched();
      let separator = char;
      index += 1;
      while (index < chars.length && isWhitespace(chars[index])) {
        separator += chars[index];
        index += 1;
      }
      segments.push({ type: 'separator', text: separator });
      continue;
    }

    if (isPunctuation(char)) {
      flushUnmatched();
      pushGrouped(segments, 'punctuation', char);
      punctuationCount += 1;
      index += 1;
      continue;
    }

    const firstChar = normalizeChar(char);
    const candidates = byFirstChar.get(firstChar) || [];
    const matched = candidates.find(({ matchChars }) => {
      if (index + matchChars.length > chars.length) return false;
      return matchChars.every((expected, offset) => normalizeChar(chars[index + offset]) === expected);
    });

    if (!matched) {
      if (OMITTED_PARTICLES.has(char)) {
        flushUnmatched();
        pushGrouped(segments, 'omitted', char);
        omittedCount += 1;
        index += 1;
        continue;
      }
      unmatched += char;
      unmatchedCount += 1;
      index += 1;
      continue;
    }

    flushUnmatched();
    const { word, matchChars, source, aliasText } = matched;
    const matchedText = chars.slice(index, index + matchChars.length).join('');
    segments.push({
      type: 'sign',
      text: word.word,
      matchedText,
      source,
      aliasFrom: source === 'alias' ? aliasText : '',
      wordId: word.id,
      imageUrl: word.imageUrl || '',
      videoUrl: word.videoUrl || '',
      captionUrl: word.captionUrl || '',
      description: word.description || '',
      difficulty: word.difficulty,
    });
    if (source === 'alias') {
      aliasesUsed.push({ original: matchedText, word: word.word });
    }
    matchedCount += 1;
    index += matchChars.length;
  }

  flushUnmatched();

  const unmatchedText = segments
    .filter((segment) => segment.type === 'unmatched')
    .map((segment) => segment.text)
    .join('');
  const omittedText = segments
    .filter((segment) => segment.type === 'omitted')
    .map((segment) => segment.text)
    .join('');
  const punctuationText = segments
    .filter((segment) => segment.type === 'punctuation')
    .map((segment) => segment.text)
    .join('');

  return {
    segments,
    isComplete: matchedCount > 0 && unmatchedCount === 0,
    hasSigns: matchedCount > 0,
    matchedCount,
    unmatchedCount,
    omittedCount,
    punctuationCount,
    inputLength: codePointLength(String(input ?? '')),
    aliasesUsed,
    notes: buildNotes({ unmatchedText, omittedText, punctuationText, aliasesUsed, input: String(input ?? '') }),
    strategy: 'dictionary-longest-match',
  };
}