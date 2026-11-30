// 控制层：课后答疑接口（实验5 2.6，参数校验由中间件完成，此处调用业务层）
const qaService = require('../services/qaService');
const logger = require('../middleware/logger');

// 提交问题并获得基于知识库检索（RAG）的回答
async function ask(req, res, next) {
  try {
    const { trace, scoredChunks, retrievalReason, ...result } = await qaService.answerQuestion(req.body.question);
    logger.info(JSON.stringify({
      requestId: req.reqId, traceId: trace.id, version: trace.version, status: result.status,
      stage: trace.stage, issue: trace.issue, sentIds: trace.sentIds, refs: result.refs,
      retrievalMs: trace.retrievalMs, modelMs: trace.modelMs, elapsedMs: result.ms,
      calls: result.calls, tokens: result.usage?.total_tokens,
    }));
    res.json({ code: 0, message: 'success', data: { ...result, traceId: trace.id } });
  } catch (err) {
    next(err);
  }
}

module.exports = { ask };
