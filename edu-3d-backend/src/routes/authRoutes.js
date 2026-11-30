const express = require('express');
const config = require('../config');
const users = require('../services/userService');
const { requireUser } = require('../middleware/auth');

const router = express.Router();
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.auth.secureCookie, path: '/' };

router.use('/auth', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

async function signIn(req, res, user, status = 200) {
  await users.deleteSession(req);
  const token = await users.createSession(user.user_id);
  res.cookie(users.COOKIE_NAME, token, { ...cookieOptions, maxAge: users.SESSION_SECONDS * 1000 });
  return res.status(status).json({ code: 0, data: user });
}

function credentials(req) {
  const { username, password } = req.body || {};
  return { username: typeof username === 'string' ? username.trim() : '', password };
}

router.post('/auth/register', async (req, res, next) => {
  const { username, password } = credentials(req);
  const { role, teacherCode } = req.body || {};
  if (!/^[\p{L}\p{N}_-]{3,50}$/u.test(username) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ code: 400, message: '用户名须为 3–50 位字母、数字、下划线或短横线，密码须为 8–128 位' });
  }
  if (role !== 'student' && role !== 'teacher') {
    return res.status(400).json({ code: 400, message: '请选择教师或学生身份' });
  }
  if (role === 'teacher' && (!config.auth.teacherCode || teacherCode !== config.auth.teacherCode)) {
    return res.status(403).json({ code: 403, message: '教师邀请码无效，请联系管理人员' });
  }
  try {
    const user = await users.register({ username, password, role });
    return await signIn(req, res, user, 201);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ code: 409, message: '该用户名已被使用' });
    }
    next(err);
  }
});

router.post('/auth/login', async (req, res, next) => {
  const { username, password } = credentials(req);
  try {
    const user = username.length <= 50 && typeof password === 'string' && password.length <= 128
      ? await users.authenticate(username, password)
      : null;
    if (!user) return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    return await signIn(req, res, user);
  } catch (err) {
    next(err);
  }
});

router.get('/auth/me', requireUser, (req, res) => {
  res.json({ code: 0, data: req.user });
});

router.post('/auth/logout', async (req, res, next) => {
  try {
    await users.deleteSession(req);
    res.clearCookie(users.COOKIE_NAME, cookieOptions).json({ code: 0 });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
