// 中文二元词组与英文关键词分词，用于混合检索。
function tokenize(text) {
  const tokens = new Set();
  const latin = text.match(/[A-Za-z0-9][A-Za-z0-9-]{1,}/g) || [];
  latin.forEach((t) => tokens.add(t.toLowerCase()));
  const cjk = String(text).replace(/[^\u4e00-\u9fff]/g, '');
  for (let i = 0; i + 1 < cjk.length; i += 1) {
    tokens.add(cjk.slice(i, i + 2));
  }
  return [...tokens];
}

module.exports = { tokenize };
