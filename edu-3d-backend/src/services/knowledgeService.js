// 模型讲义文本切分，保留章节及片段之间的上下文。
const MAX_CHARS = 400; // 单片段字符上限（控制在 200~400 之间）
const OVERLAP = 50; // 相邻片段重叠字符数
const CUT_MIN = 200; // 二次切块时断点的最小位置，避免产生过短片段

// 解析 Markdown：# 文件标题；“##”章节标题；其余非空行合并为章节段落
// 以“>”开头的元数据行（来源、权限、隐私说明）不参与正文切分
function parseMarkdown(text, fallbackTitle) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = fallbackTitle ? { title: fallbackTitle, paragraphs: [] } : null;
  if (current) sections.push(current);
  let docTitle = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('## ')) {
      current = { title: line.slice(3).trim(), paragraphs: [] };
      sections.push(current);
    } else if (line.startsWith('# ') && !docTitle) {
      docTitle = line.slice(2).trim();
    } else if (current && line && !line.startsWith('>')) {
      current.paragraphs.push(line);
    }
  }
  return { docTitle, sections };
}

// 在 [from, to) 内找最后一个句末标点或换行位置（找不到返回 -1）
function lastSentenceBreak(text, from, to) {
  for (let i = to - 1; i >= from; i--) {
    if ('。！？；'.includes(text[i]) || text[i] === '\n') return i;
  }
  return -1;
}

// 将长文本切为不超过 MAX_CHARS 的片段，相邻片段重叠 OVERLAP 字符
function splitText(text) {
  if (!text) return [];
  if (text.length <= MAX_CHARS) return [text];
  const pieces = [];
  let start = 0;
  while (start < text.length) {
    let end = start + MAX_CHARS;
    if (end >= text.length) {
      pieces.push(text.slice(start));
      break;
    }
    // 优先选择句末作为断点，保证片段以完整句子结束
    const cut = lastSentenceBreak(text, start + CUT_MIN, end);
    if (cut > 0) end = cut + 1;
    pieces.push(text.slice(start, end));
    start = Math.max(end - OVERLAP, start + 1);
  }
  return pieces;
}

// 切分单个来源文件，返回带元数据的片段数组（id 由上层全局编号）
// 相邻短章节按长度合并打包，保证片段落在 200~400 字符区间；
// 文件末尾不足 200 字符的片段并入前一片段。
function chunkText(text, filename, fallbackTitle) {
  const { sections } = parseMarkdown(text, fallbackTitle);
  const chunks = [];
  let cur = null;
  const flush = () => {
    if (cur) {
      chunks.push(cur);
      cur = null;
    }
  };
  for (const sec of sections) {
    if (!sec.paragraphs.length) continue;
    for (const piece of splitText(sec.paragraphs.join('\n'))) {
      // 当前片段还能装下这个片段就并入，否则封存当前片段、开新片段
      if (cur && cur.text.length + piece.length + 1 <= MAX_CHARS) {
        cur.text += `\n${piece}`;
      } else {
        flush();
        cur = { source: filename, title: sec.title, text: piece };
      }
    }
  }
  flush();
  if (chunks.length >= 2) {
    const last = chunks[chunks.length - 1];
    const prev = chunks[chunks.length - 2];
    if (last.text.length < CUT_MIN && prev.text.length + last.text.length + 1 <= MAX_CHARS) {
      prev.text += `\n${last.text}`;
      chunks.pop();
    }
  }
  return chunks;
}

module.exports = { chunkText };
