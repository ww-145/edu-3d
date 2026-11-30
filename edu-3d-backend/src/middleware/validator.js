// 参数校验中间件：校验创建模型的请求体
const { SUBJECTS } = require('../models/modelModel');

function validateCreateModel(req, res, next) {
  const { name, subject, prompt_text } = req.body || {};
  const errors = [];

  // 名称：去除首尾空格后不能为空，且不超过 100 字
  const nameValue = typeof name === 'string' ? name.trim() : '';
  if (!nameValue) {
    errors.push({ field: 'name', message: '名称不能为空' });
  } else if (nameValue.length > 100) {
    errors.push({ field: 'name', message: '名称不能超过100字' });
  }

  // 学科：必填且必须在枚举白名单内
  if (!subject) {
    errors.push({ field: 'subject', message: '请选择学科' });
  } else if (!SUBJECTS.includes(subject)) {
    errors.push({ field: 'subject', message: '学科参数无效' });
  }

  // 描述：选填，最多 500 字
  if (typeof prompt_text === 'string' && prompt_text.length > 500) {
    errors.push({ field: 'prompt_text', message: '描述不能超过500字' });
  }

  if (errors.length) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors });
  }

  // 规整后传给控制器
  req.body.name = nameValue;
  next();
}

module.exports = { validateCreateModel };
