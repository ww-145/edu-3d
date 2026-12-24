// 保留实验5的答疑行为，供同题对照。模型、调用参数与修订版统一。
const { search } = require('../archive/legacy/src/services/ragService');
const { loadChunks } = require('../archive/legacy/src/services/knowledgeService');
const { buildMessages } = require('../archive/legacy/src/services/promptService');
const { chatComplete } = require('../src/models/llmClient');
const qa = require('../src/config/qa');

function searchExperiment7(question) {
  const chunks = loadChunks(['3d-modeling-basics.md', '3d-printing-basics.md', 'render-and-light.md']);
  return search(question, qa.retrieval.limit, qa.retrieval.threshold, chunks);
}

async function runBaseline(question) {
  const retrieval = searchExperiment7(question);
  const messages = buildMessages({ question, chunks: retrieval.chunks, version: 'v2' });
  const stages = { retrieval: retrieval.scored, sentIds: retrieval.chunks.map((c) => c.id), promptChars: messages[0].content.length };
  try {
    const result = await chatComplete({ ...qa, messages });
    let parsed;
    try { parsed = JSON.parse(result.content); } catch { /* 基线沿用原文降级 */ }
    const answer = typeof parsed?.answer === 'string' ? parsed.answer : result.content;
    const refs = Array.isArray(parsed?.refs) ? parsed.refs : [];
    const insufficient = !retrieval.matched || /资料不足/.test(answer);
    const status = insufficient ? 'no_evidence' : parsed?.need_more ? 'clarify' : 'answered';
    return {
      answer, refs, status, usage: result.usage, calls: 1, model: result.model,
      trace: { ...stages, stage: 'complete', issue: parsed ? null : 'raw_fallback', raw: result.content },
    };
  } catch (err) {
    return { status: 'model_error', refs: [], usage: null, calls: 1, trace: { ...stages, stage: 'model', issue: err.status || 'network' } };
  }
}

module.exports = { runBaseline, searchExperiment7 };
