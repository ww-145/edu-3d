const { getSessionUser } = require('../services/userService');

async function requireUser(req, res, next) {
  try {
    req.user = await getSessionUser(req);
    if (!req.user) return res.status(401).json({ code: 401, message: '请先登录' });
    next();
  } catch (err) {
    next(err);
  }
}

function requireTeacher(req, res, next) {
  if (req.user.role !== 'teacher') {
    return res.status(403).json({ code: 403, message: '此操作仅向教师开放' });
  }
  next();
}

module.exports = { requireUser, requireTeacher };
