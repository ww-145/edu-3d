const { randomUUID } = require('node:crypto');
const logger = require('../middleware/logger');
const tasks = require('../models/qaTaskModel');
const { runModelingAgent } = require('./modelingAgent');

const active = new Map();

async function run(task, userId) {
  const id = task.task_id;
  if (!await tasks.claim(id, userId)) return;
  const controller = new AbortController();
  active.set(id, controller);
  try {
    // A cancel can win after the claim but before this process registers its controller.
    if ((await tasks.get(id, userId))?.state !== 'running') return;
    const { trace, scoredChunks, retrievalReason, ...result } = await runModelingAgent(task.question, {
      signal: controller.signal,
      searchWeb: Boolean(task.search_web),
    });
    const failed = ['model_error', 'invalid_output', 'model_refused'].includes(result.status);
    await tasks.finish(id, userId, failed ? 'failed' : 'succeeded', { ...result, traceId: trace.id },
      failed ? trace.issue : null);
    logger.info(JSON.stringify({
      taskId: id, traceId: trace.id, stage: trace.stage, issue: trace.issue,
      sourceIds: result.refs, elapsedMs: result.ms, webSearch: result.webSearch,
    }));
  } catch (err) {
    if (controller.signal.aborted) return;
    await tasks.finish(id, userId, 'failed', null, 'processing_error');
    logger.error(JSON.stringify({ taskId: id, stage: 'task', error: err.code || err.name }));
  } finally {
    active.delete(id);
  }
}

async function start(userId, key, question, searchWeb = false) {
  const { task, created } = await tasks.create(randomUUID(), userId, key, question, searchWeb);
  if (task.question !== question || Boolean(task.search_web) !== searchWeb) {
    throw Object.assign(new Error('提交编号已用于不同的问题或搜索设置，请重新发起任务'), { status: 409 });
  }
  if (created) {
    setImmediate(() => run(task, userId).catch((err) => {
      logger.error(JSON.stringify({ taskId: task.task_id, stage: 'worker', error: err.code || err.name }));
    }));
  }
  return { task, created };
}

async function cancel(id, userId) {
  if (await tasks.cancel(id, userId)) active.get(id)?.abort();
  return tasks.get(id, userId);
}

module.exports = { start, cancel };
