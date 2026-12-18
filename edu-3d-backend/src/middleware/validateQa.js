const { maxQuestionLength } = require('../config/qa');

// 问答请求参数校验：question 必填，去除首尾空格后再检查长度
function validateQa(req, res, next) {
  const { question, searchWeb } = req.body || {};
  const errors = [];

  const q = typeof question === 'string' ? question.trim() : '';
  if (!q) {
    errors.push({ field: 'question', message: '请输入问题' });
  } else if (q.length > maxQuestionLength) {
    errors.push({ field: 'question', message: `问题不能超过${maxQuestionLength}字` });
  }
  if (searchWeb !== undefined && typeof searchWeb !== 'boolean') {
    errors.push({ field: 'searchWeb', message: '联网搜索选项应为布尔值' });
  }

  if (errors.length) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors });
  }

  req.body.question = q;
  next();
}

module.exports = { validateQa };
