const { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { pool } = require('../models/db');

const deriveKey = promisify(scrypt);
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const COOKIE_NAME = 'edu3d_session';
const DEMO_PASSWORD_PLACEHOLDER = '$2b$10$examplesamplehashfordevelopmentonly';
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

async function initSessions() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(32) NOT NULL,
      expires_at DATETIME NOT NULL,
      INDEX idx_session_expiry (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function register({ username, password, role }) {
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64);
  const passwordHash = `scrypt:${salt}:${hash.toString('hex')}`;
  if (username.toLowerCase() === 'teacher01' && role === 'teacher') {
    const [result] = await pool.execute(
      'UPDATE users SET password_hash = ? WHERE user_id = ? AND username = ? AND role = ? AND BINARY password_hash = ?',
      [passwordHash, 'u_001', 'teacher01', role, DEMO_PASSWORD_PLACEHOLDER]
    );
    if (result.affectedRows) return { user_id: 'u_001', username: 'teacher01', role };
  }
  const user = { user_id: randomUUID().replaceAll('-', ''), username, role };
  await pool.execute(
    'INSERT INTO users (user_id, username, password_hash, role) VALUES (?, ?, ?, ?)',
    [user.user_id, username, passwordHash, role]
  );
  return user;
}

async function authenticate(username, password) {
  const [[record]] = await pool.execute(
    'SELECT user_id, username, role, password_hash FROM users WHERE username = ?',
    [username]
  );
  const parts = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(record?.password_hash || '');
  const hash = await deriveKey(password, parts?.[1] || '00000000000000000000000000000000', 64);
  if (!parts || !timingSafeEqual(hash, Buffer.from(parts[2], 'hex'))) return null;
  return { user_id: record.user_id, username: record.username, role: record.role };
}

function readToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)edu3d_session=([a-f0-9]{64})(?=;|$)/);
  return match?.[1];
}

async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  await pool.execute('DELETE FROM user_sessions WHERE expires_at <= UTC_TIMESTAMP()');
  await pool.execute(
    'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP()))',
    [tokenHash(token), userId, SESSION_SECONDS]
  );
  return token;
}

async function getSessionUser(req) {
  const token = readToken(req);
  if (!token) return null;
  const [[user]] = await pool.execute(`
    SELECT u.user_id, u.username, u.role FROM user_sessions s
    JOIN users u ON u.user_id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
  `, [tokenHash(token)]);
  return user || null;
}

async function deleteSession(req) {
  const token = readToken(req);
  if (token) await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash(token)]);
}

module.exports = { initSessions, register, authenticate, createSession, getSessionUser, deleteSession, COOKIE_NAME, SESSION_SECONDS };
