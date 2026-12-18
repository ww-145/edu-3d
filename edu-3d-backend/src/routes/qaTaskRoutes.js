const express = require('express');
const { validateQa } = require('../middleware/validateQa');
const { limitQa } = require('../middleware/qaRateLimit');
const tasks = require('../models/qaTaskModel');
const service = require('../services/qaTaskService');
const { requireTeacher } = require('../middleware/auth');
const logger = require('../middleware/logger');

const router = express.Router();
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const reply = (res, status, data) => res.status(status).json({ code: 0, data });
const failure = (res, status, message) => res.status(status).json({ code: status, message });
const handle = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

router.use('/qa/tasks', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.param('id', (req, res, next, id) => {
  if (!uuid.test(id)) return failure(res, 400, '任务编号无效');
  next();
});

function validateRequestKey(req, res, next) {
  const { requestKey } = req.body;
  if (typeof requestKey !== 'string' || !uuid.test(requestKey)) return failure(res, 400, '提交编号无效');
  return next();
}

router.post('/qa/tasks', validateQa, validateRequestKey, limitQa, handle(async (req, res) => {
  const { question, requestKey, searchWeb = false } = req.body;
  const { task, created } = await service.start(req.user.user_id, requestKey.toLowerCase(), question, searchWeb);
  return reply(res, created ? 202 : 200, task);
}));

router.get('/qa/tasks', handle(async (req, res) => {
  await tasks.recoverStale();
  reply(res, 200, await tasks.list(req.user.user_id));
}));

router.get('/qa/tasks/:id', handle(async (req, res) => {
  await tasks.recoverStale();
  const task = await tasks.get(req.params.id, req.user.user_id);
  return task ? reply(res, 200, task) : failure(res, 404, '找不到这条答疑任务');
}));

router.post('/qa/tasks/:id/cancel', handle(async (req, res) => {
  const task = await service.cancel(req.params.id, req.user.user_id);
  return task ? reply(res, 200, task) : failure(res, 404, '找不到这条答疑任务');
}));

router.post('/qa/tasks/:id/sources', requireTeacher, handle(async (req, res) => {
  const { confirm, sourceIds } = req.body || {};
  if (confirm !== true || !Array.isArray(sourceIds) || !sourceIds.length || sourceIds.length > 3
    || sourceIds.some(id => typeof id !== 'string' || !/^W(?:zh|en)-[1-9]\d{0,15}$/.test(id))
    || new Set(sourceIds).size !== sourceIds.length) {
    return failure(res, 400, '请先核对来源并确认保存');
  }
  const { task, written } = await tasks.approveSources(req.params.id, req.user.user_id, sourceIds);
  logger.info(JSON.stringify({ event: 'web_sources_approved', requestId: req.reqId,
    userId: req.user.user_id, taskId: task.task_id, count: sourceIds.length, written }));
  return reply(res, 200, task);
}));

router.put('/qa/tasks/:id/note', handle(async (req, res) => {
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!note || note.length > 4000) return failure(res, 400, '笔记应为 1–4000 个字符');
  const userId = req.user.user_id;
  const id = req.params.id;
  if (await tasks.saveNote(id, userId, note)) return reply(res, 200, await tasks.get(id, userId));
  if (await tasks.get(id, userId)) return failure(res, 409, '任务尚未结束，稍后再保存');
  return failure(res, 404, '找不到这条答疑任务');
}));

router.delete('/qa/tasks/:id', handle(async (req, res) => {
  const userId = req.user.user_id;
  const id = req.params.id;
  if (await tasks.remove(id, userId)) return reply(res, 200, null);
  if (await tasks.get(id, userId)) return failure(res, 409, '请先取消活动任务');
  return failure(res, 404, '找不到这条答疑任务');
}));

module.exports = router;
