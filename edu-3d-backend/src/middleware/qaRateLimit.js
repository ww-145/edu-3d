const WINDOW_MS = 60000;
const LIMIT = 12;
const MAX_USERS = 10000;

function createQaRateLimit({ now = Date.now } = {}) {
  const users = new Map();
  let nextCleanup = 0;
  return function limitQa(req, res, next) {
    const time = now();
    if (time >= nextCleanup) {
      for (const [id, entry] of users) if (entry.until <= time) users.delete(id);
      nextCleanup = time + WINDOW_MS;
    }
    const id = req.user.user_id;
    let entry = users.get(id);
    if (!entry || entry.until <= time) {
      if (!entry && users.size >= MAX_USERS) {
        res.set('Retry-After', '60');
        return res.status(429).json({ code: 429, message: '讲解请求较多，请稍后重试' });
      }
      entry = { count: 0, until: time + WINDOW_MS };
      users.set(id, entry);
    }
    if (entry.count >= LIMIT) {
      res.set('Retry-After', String(Math.ceil((entry.until - time) / 1000)));
      return res.status(429).json({ code: 429, message: '讲解请求过于频繁，请稍后重试' });
    }
    entry.count++;
    return next();
  };
}

module.exports = { createQaRateLimit, limitQa: createQaRateLimit() };
