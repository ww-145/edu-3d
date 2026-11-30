// 审核参数校验中间件：校验 action 枚举值
const ALLOWED_ACTIONS = ['approve', 'reject'];

function validateAudit(req, res, next) {
  const { action, reject_reason } = req.body || {};
  if (!ALLOWED_ACTIONS.includes(action)) {
    return res.status(400).json({
      code: 400,
      message: 'action 参数无效，可选值：approve, reject',
    });
  }
  req.body.rejectReason = reject_reason;
  next();
}

module.exports = validateAudit;
