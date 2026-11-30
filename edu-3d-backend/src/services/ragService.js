// 实验5 2.4 检索与RAG最小链路：关键词检索服务
// 选择关键词检索的理由：
//   1) 知识库当前仅 9 个片段（约 3KB），规模很小，引入向量嵌入模型需要额外 API 与成本，收益低；
//   2) 关键词检索无外部依赖、结果可解释（得分由命中词构成，便于展示排序依据），适合实验报告举证；
//   3) 中文未分词场景采用"英文/数字词 + 中文二元词组(bigram)"作为检索词，无需引入分词库。
//
// 排序依据：得分 = 命中词数 × 1 + 章节标题词命中 × 2（标题与问题直接重合视为强相关）
// 不相关判断：retrieval 最高得分 < 阈值 2 时判定资料不相关，返回资料不足
const { loadChunks } = require('./knowledgeService');

const DEFAULT_K = 3;
const THRESHOLD = 2;

// 分词：英文/数字连续串 + 中文二元词组（滑窗）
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

// 检索主函数：返回是否命中、Top-k 片段（含得分与命中词）、得分明细（用于展示排序依据）
function search(question, k = DEFAULT_K, threshold = THRESHOLD) {
  const qTokens = tokenize(question);
  const chunks = loadChunks();
  const scored = chunks
    .map((c) => {
      const hits = qTokens.filter((t) => c.text.includes(t));
      const titleTokens = tokenize(c.title);
      const titleHits = qTokens.filter((t) => titleTokens.includes(t));
      const score = hits.length + titleHits.length * 2;
      return { ...c, score, hits: [...new Set(hits)].slice(0, 10), titleHits: [...new Set(titleHits)] };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  const best = scored[0] ? scored[0].score : 0;
  if (best < threshold) {
    return {
      matched: false,
      reason: `最高得分 ${best} < 阈值 ${threshold}，判定资料不相关`,
      chunks: [],
      scored: scored.slice(0, k).map(compactScore),
    };
  }
  return {
    matched: true,
    reason: `Top-${k}，按得分降序（命中词 +1 分/个，标题词命中 +2 分/个）`,
    chunks: scored.slice(0, k).filter((c) => c.score > 0),
    scored: scored.slice(0, k).map(compactScore),
  };
}

function compactScore(c) {
  return {
    id: c.id,
    title: c.title,
    source: c.source,
    score: c.score,
    hits: c.hits,
    titleHits: c.titleHits,
  };
}

module.exports = { search, tokenize, DEFAULT_K, THRESHOLD };