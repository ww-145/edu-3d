// 课后答疑相关路由（实验5：LLM 问答与 RAG）
const express = require('express');
const qaController = require('../controllers/qaController');
const { validateQa } = require('../middleware/validateQa');
const { limitQa } = require('../middleware/qaRateLimit');

const router = express.Router();

router.post('/qa/ask', validateQa, limitQa, qaController.ask);

module.exports = router;
