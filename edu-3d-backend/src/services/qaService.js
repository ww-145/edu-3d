const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const qa = require('../config/qa');
const { search } = require('./ragService');
const { buildMessages } = require('./promptService');
const { chatComplete } = require('../models/llmClient');

function parseAnswer(raw, chunks) {
  let item;
  try {
    item = JSON.parse(raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'));
  } catch {
    return { issue: 'invalid_json' };
  }
  if (!['answered', 'clarify', 'no_evidence'].includes(item?.status)
    || typeof item.answer !== 'string' || !item.answer.trim()
    || !Array.isArray(item.refs)) {
    return { issue: 'invalid_schema' };
  }
  const available = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const ids = [...new Set(item.refs)];
  if ((item.status === 'answered' && !ids.length)
    || (item.status !== 'answered' && ids.length)
    || ids.some((id) => !available.has(id))) {
    return { issue: 'invalid_refs' };
  }
  const sources = ids.map((id) => {
    const { title, source, text } = available.get(id);
    return { id, title, source, text };
  });
  return { status: item.status, answer: item.answer.trim(), refs: ids, sources };
}

async function answerQuestion(question, { diagnostic = false, complete = chatComplete } = {}) {
  const start = performance.now();
  const retrieval = search(question, qa.retrieval.limit, qa.retrieval.threshold);
  const trace = {
    id: randomUUID(),
    version: qa.promptVersion,
    stage: 'retrieval',
    issue: null,
    sentIds: retrieval.chunks.map((chunk) => chunk.id),
    retrieval: retrieval.scored,
    retrievalMs: Math.round(performance.now() - start),
  };
  let context = '';
  let calls = 0;
  let usage = null;
  let model = null;
  const finish = (result) => ({
    question,
    matched: retrieval.matched,
    retrievalReason: retrieval.reason,
    scoredChunks: retrieval.scored,
    refs: [],
    sources: [],
    ...result,
    needMore: result.status === 'clarify',
    insufficient: result.status === 'no_evidence',
    calls,
    usage,
    model,
    ms: Math.round(performance.now() - start),
    trace,
    ...(diagnostic && { context }),
  });

  if (!retrieval.matched) {
    trace.issue = 'below_threshold';
    return finish({
      status: 'no_evidence',
      answer: '课程资料中没有找到足够的依据。你可以补充具体主题、现象或模型名称，再试一次。',
    });
  }

  const messages = buildMessages({ question, chunks: retrieval.chunks, version: qa.promptVersion });
  context = messages[0].content;
  trace.promptChars = context.length;
  trace.stage = 'model';
  const modelStart = performance.now();
  let output;
  try {
    calls++;
    output = await complete({ ...qa, messages });
  } catch (err) {
    trace.modelMs = Math.round(performance.now() - modelStart);
    trace.issue = err.status === 504 ? 'timeout' : err.status ? `upstream_${err.status}` : 'network';
    return finish({
      status: 'model_error',
      answer: err.status === 504 ? '生成回答超时，请稍后重试。' : '模型服务暂时无法回答，请稍后重试。',
    });
  }

  trace.modelMs = Math.round(performance.now() - modelStart);
  if (diagnostic) trace.raw = output.content;
  usage = output.usage;
  model = output.model;
  const checked = output.finishReason === 'length' ? { issue: 'truncated' } : parseAnswer(output.content, retrieval.chunks);
  if (checked.issue) {
    trace.stage = 'validation';
    trace.issue = checked.issue;
    return finish({ status: 'invalid_output', answer: '这次回答未通过格式或引用核对，请重试或将问题拆得更具体。' });
  }
  trace.stage = 'complete';
  return finish(checked);
}

module.exports = { answerQuestion };
