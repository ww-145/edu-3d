// 控制层：课后答疑接口（实验5 2.6，参数校验由中间件完成，此处调用业务层）
const { runModelingAgent } = require('../services/modelingAgent');
const { explainModel } = require('../services/modelExplanation');
const logger = require('../middleware/logger');

function sendAnswer(req, res, { trace, scoredChunks, retrievalReason, ...result }) {
  logger.info(JSON.stringify({
    requestId: req.reqId, traceId: trace.id, version: trace.version, status: result.status,
    stage: trace.stage, issue: trace.issue, sentIds: trace.sentIds, refs: result.refs,
    retrievalMode: trace.retrievalMode, retrievalMs: trace.retrievalMs, modelMs: trace.modelMs,
    elapsedMs: result.ms, calls: result.calls, tokens: result.usage?.total_tokens, webSearch: result.webSearch,
  }));
  res.json({ code: 0, message: 'success', data: { ...result, traceId: trace.id } });
}

// 提交问题并获得基于知识库检索（RAG）的回答
async function ask(req, res, next) {
  const controller = new AbortController();
  const onClose = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', onClose);
  try {
    const result = await runModelingAgent(req.body.question, {
      searchWeb: req.body.searchWeb,
      signal: controller.signal,
    });
    sendAnswer(req, res, result);
  } catch (err) {
    if (!controller.signal.aborted) next(err);
  } finally {
    res.off('close', onClose);
  }
}

async function explain(req, res, next) {
  const controller = new AbortController();
  const onClose = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', onClose);
  try {
    const { annotationId, question = '' } = req.body || {};
    if (annotationId !== undefined && (typeof annotationId !== 'string' || !annotationId.trim() || annotationId.length > 32)) {
      return res.status(400).json({ code: 400, message: '标注编号无效' });
    }
    if (typeof question !== 'string' || question.length > 200) {
      return res.status(400).json({ code: 400, message: '问题不能超过 200 个字符' });
    }
    const result = await explainModel(req.params.id, annotationId, req.user, {
      question: question.trim(),
      signal: controller.signal,
    });
    if (!result) return res.status(404).json({ code: 404, message: '模型不存在或尚未发布' });
    sendAnswer(req, res, result);
  } catch (err) {
    if (!controller.signal.aborted) next(err);
  } finally {
    res.off('close', onClose);
  }
}

module.exports = { ask, explain };
