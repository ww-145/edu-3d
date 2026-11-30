// 生成请求参数校验：prompt 必填 5-200 字，subject 必填且在枚举白名单内
const { SUBJECTS } = require('../models/modelModel');

function validateGenerate(req, res, next) {
  const { prompt, subject } = req.body || {};
  const errors = [];

  const promptValue = typeof prompt === 'string' ? prompt.trim() : '';
  if (!promptValue) {
    errors.push({ field: 'prompt', message: '请输入模型描述' });
  } else if (promptValue.length < 5) {
    errors.push({ field: 'prompt', message: '描述过短，请补充更详细的描述（至少5字）' });
  } else if (promptValue.length > 200) {
    errors.push({ field: 'prompt', message: '描述不能超过200字' });
  }

  if (!subject) {
    errors.push({ field: 'subject', message: '请选择学科' });
  } else if (!SUBJECTS.includes(subject)) {
    errors.push({ field: 'subject', message: '学科参数无效' });
  }

  if (errors.length) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors });
  }

  req.body.prompt = promptValue;
  next();
}

// 图片生成请求校验：image 文件由 multer 中间件保证存在与格式，这里校验业务字段
function validateImageGenerate(req, res, next) {
  const { prompt, subject } = req.body || {};
  const errors = [];

  if (!req.file) {
    errors.push({ field: 'image', message: '请上传参考图片' });
  }

  if (!subject) {
    errors.push({ field: 'subject', message: '请选择学科' });
  } else if (!SUBJECTS.includes(subject)) {
    errors.push({ field: 'subject', message: '学科参数无效' });
  }

  if (typeof prompt === 'string' && prompt.trim().length > 200) {
    errors.push({ field: 'prompt', message: '描述不能超过200字' });
  }

  if (errors.length) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors });
  }

  if (typeof prompt === 'string') req.body.prompt = prompt.trim();
  next();
}

module.exports = { validateGenerate, validateImageGenerate };
