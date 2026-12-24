const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const qa = require('../config/qa');
const { chatQa, qaErrorMessage } = require('../models/qaChatClient');
const { redactText } = require('./qaPrivacy');

const MAX_CALLS = 3;
const FINAL_STATUSES = new Set(['answered', 'clarify', 'out_of_scope']);

function parseAction(content) {
  if (typeof content !== 'string' || content.length > 6000) return null;
  try {
    const action = JSON.parse(content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'));
    return action && typeof action === 'object' && !Array.isArray(action) ? action : null;
  } catch {
    return null;
  }
}

async function runModelingHarness({ prompt, question, tool, signal, complete = chatQa }) {
  const start = performance.now();
  const trace = { id: randomUUID(), version: 'modeling-agent', stage: 'model', issue: null };
  const attempts = [];
  let toolResult = null;
  let correction = '';
  let retriedUpstream = false;
  let model;
  let tokens = 0;
  let hasUsage = false;

  function finish(status, answer, stage, issue = null) {
    signal?.throwIfAborted();
    return {
      status, answer: redactText(answer), calls: attempts.length, model,
      usage: hasUsage ? { total_tokens: tokens } : null,
      ms: Math.round(performance.now() - start),
      agent: { attempts, tool: toolResult },
      trace: { ...trace, stage, issue },
    };
  }

  while (attempts.length < MAX_CALLS) {
    signal?.throwIfAborted();
    const remaining = Math.floor(qa.timeoutMs - (performance.now() - start));
    if (remaining <= 0) break;
    let output;
    try {
      output = await complete({
        ...qa, maxTokens: 1100, timeoutMs: remaining, signal,
        messages: [
          { role: 'system', content: prompt + (correction ? `\n${correction}` : '') },
          { role: 'user', content: JSON.stringify({ question, ...(toolResult && { toolResult }) }) },
        ],
      });
    } catch (error) {
      signal?.throwIfAborted();
      const status = error.upstreamStatus ?? error.status;
      const issue = error.status === 504 ? 'timeout' : 'upstream_error';
      attempts.push(issue);
      if (!retriedUpstream && [502, 503].includes(status) && attempts.length < MAX_CALLS) {
        retriedUpstream = true;
        continue;
      }
      return finish('model_error', qaErrorMessage(error), 'model', issue);
    }
    signal?.throwIfAborted();
    model = output.model;
    if (Number.isFinite(output.usage?.total_tokens)) {
      tokens += output.usage.total_tokens;
      hasUsage = true;
    }
    if (output.refused || output.finishReason === 'content_filter') {
      attempts.push('model_refused');
      return finish('model_refused', '模型未能处理这个问题。可以换一种问法。', 'model', 'model_refused');
    }
    const action = output.finishReason === 'length' ? null : parseAction(output.content);
    if (FINAL_STATUSES.has(action?.status) && Object.keys(action).length === 2
      && typeof action.answer === 'string' && action.answer.trim() && action.answer.length <= 2400) {
      attempts.push(action.status);
      return finish(action.status, action.answer.trim(), 'complete');
    }

    if (attempts.length + 1 < MAX_CALLS && !toolResult && action?.status === 'use_tool'
      && Object.keys(action).length === 3 && action.tool === tool.name) {
      const value = tool.execute(action.arguments);
      if (value) {
        toolResult = { name: tool.name, ...value };
        attempts.push('tool_completed');
        continue;
      }
    }
    const issue = output.finishReason === 'length' ? 'truncated'
      : action?.status === 'use_tool' ? 'invalid_tool' : 'invalid_output';
    attempts.push(issue);
    if (correction || attempts.length === MAX_CALLS) {
      return finish('invalid_output', '这次回答未通过格式或工具检查，请尝试缩短或拆分问题。', 'validation', issue);
    }
    correction = '上一步未通过校验。只返回约定的 JSON 对象。工具已返回时请直接结束；参数不明时请追问。';
  }

  if (attempts.length < MAX_CALLS) {
    return finish('model_error', '生成回答超时，请稍后重试。', 'model', 'timeout');
  }
  return finish('invalid_output', '本次用完了生成步数，请将问题拆得更具体后重试。', 'validation', 'step_limit');
}

module.exports = { runModelingHarness };
