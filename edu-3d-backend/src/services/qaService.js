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
    const { title, source, text, documentTitle, url } = available.get(id);
    return { id, title, source, text, ...(documentTitle && { documentTitle }), ...(url && { url }) };
  });
  return { status: item.status, answer: item.answer.trim(), refs: ids, sources };
}

async function answerQuestion(question, {
  diagnostic = false,
  complete = chatComplete,
  retrieve = search,
  version = qa.promptVersion,
  signal,
  emptyAnswer = '课程资料中没有找到足够的依据。你可以补充要解决的问题或操作条件，再试一次。',
} = {}) {
  const start = performance.now();
  signal?.throwIfAborted();
  const retrieval = await retrieve(question, qa.retrieval.limit, qa.retrieval.threshold);
  signal?.throwIfAborted();
  const trace = {
    id: randomUUID(),
    version,
    retrievalMode: retrieval.mode || 'keyword',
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
    retrievalMode: trace.retrievalMode,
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
      answer: emptyAnswer,
    });
  }

  const messages = buildMessages({ question, chunks: retrieval.chunks, version });
  context = messages[0].content;
  trace.promptChars = context.length;
  trace.stage = 'model';
  const modelStart = performance.now();
  trace.attempts = [];
  let output;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const attemptStart = performance.now();
    calls++;
    const remaining = Math.max(1, Math.floor(qa.timeoutMs - (attemptStart - modelStart)));
    try {
      output = await complete({ ...qa, timeoutMs: remaining, messages, signal });
      signal?.throwIfAborted();
      trace.attempts.push({ attempt, status: 'received', ms: Math.round(performance.now() - attemptStart) });
      break;
    } catch (err) {
      signal?.throwIfAborted();
      const upstreamStatus = err.upstreamStatus ?? err.status;
      const issue = err.status === 504 ? 'timeout' : err.status ? `upstream_${upstreamStatus}` : 'network';
      const spent = performance.now() - modelStart;
      trace.attempts.push({ attempt, status: issue, ms: Math.round(performance.now() - attemptStart) });
      if (attempt === 1 && [502, 503].includes(upstreamStatus) && spent + 1 < qa.timeoutMs) continue;
      trace.modelMs = Math.round(spent);
      trace.issue = issue;
      return finish({
        status: 'model_error',
        answer: err.status === 504 ? '生成回答超时，请稍后重试。' : '模型服务暂时无法回答，请稍后重试。',
      });
    }
  }

  trace.modelMs = Math.round(performance.now() - modelStart);
  if (diagnostic) trace.raw = output.content;
  usage = output.usage;
  model = output.model;
  if (output.refused || output.finishReason === 'content_filter') {
    trace.issue = 'model_refused';
    return finish({ status: 'model_refused', answer: '模型未能处理这道问题。可以换一种问法，或整理笔记后请老师核对。' });
  }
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
