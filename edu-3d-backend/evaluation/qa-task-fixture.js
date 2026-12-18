const http = require('node:http');
const { randomBytes } = require('node:crypto');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const qa = require('../src/config/qa');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject).listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

const close = (server) => server.listening ? new Promise((resolve) => server.close(resolve)) : Promise.resolve();
const questionFor = (label) => `FDM 和 SLA 打印的原理有什么区别？（${label}）`;

async function withQaFixture(work, { modelDelay = 450, timeout = 1600, selectAnswer } = {}) {
  const schema = `edu3d_qa_verify_${randomBytes(6).toString('hex')}`;
  const counters = new Map();
  const disconnected = new Set();
  const timerSet = new Set();
  const mock = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const { messages } = JSON.parse(Buffer.concat(chunks));
    const question = messages.at(-1).content;
    counters.set(question, (counters.get(question) || 0) + 1);
    const sourceBlock = messages[0].content.split('资料（JSON）\n')[1].split('\n只输出一个 JSON 对象')[0];
    const sources = JSON.parse(sourceBlock);
    const source = sources.find((entry) => entry.id === 'K4') || sources[0];
    const status = question.includes('拒答') ? 'content_filter' : 'stop';
    const response = {
      model: 'integration-fixture',
      choices: [{ finish_reason: status, message: { content: JSON.stringify(selectAnswer?.(question, sources) || {
        status: 'answered',
        answer: `${question}\nFDM 通过挤出熔融丝材逐层堆积，SLA 使用光使液态树脂固化。`,
        refs: [question.includes('错误引用') ? 'K9999' : source.id],
      }) } }],
      usage: { total_tokens: 88 },
    };
    const firstTimeout = question.includes('超时') && counters.get(question) === 1;
    const wait = firstTimeout ? timeout + 800 : question.includes('慢') || question.includes('取消') ? modelDelay : 20;
    const timer = setTimeout(() => {
      timerSet.delete(timer);
      if (!res.destroyed) res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(response));
    }, wait);
    timerSet.add(timer);
    res.on('close', () => { if (!res.writableEnded) disconnected.add(question); });
  });
  const { database, ...settings } = config.db;
  const admin = await mysql.createConnection(settings);
  let api;
  let pool;
  try {
    await admin.query(`CREATE DATABASE \`${schema}\` CHARACTER SET utf8mb4`);
    config.db.database = schema;
    config.auth.secureCookie = false;
    config.auth.teacherCode = 'local-fixture-invite';
    config.deepseek.baseUrl = await listen(mock);
    config.deepseek.apiKey = 'fixture-no-external-api';
    qa.embedding.enabled = false;
    qa.timeoutMs = timeout;
    ({ pool } = require('../src/models/db'));
    await pool.query(`
      CREATE TABLE users (
        user_id VARCHAR(32) PRIMARY KEY, username VARCHAR(50) UNIQUE, password_hash VARCHAR(255), role VARCHAR(10)
      ) CHARACTER SET utf8mb4
    `);
    await require('../src/services/userService').initSessions();
    await require('../src/models/modelingKnowledge').initModelingKnowledge();
    const taskModel = require('../src/models/qaTaskModel');
    await taskModel.initQaTasks();
    api = http.createServer(require('../src/app'));
    const url = await listen(api);
    await work({ url, counters, disconnected, pool, taskModel, mockTimeout: timeout, questionFor });
  } finally {
    if (api) await close(api);
    for (const timer of timerSet) clearTimeout(timer);
    if (mock.listening) {
      mock.closeAllConnections();
      await close(mock);
    }
    await pool?.end();
    await admin.query(`DROP DATABASE IF EXISTS \`${schema}\``);
    await admin.end();
  }
}

module.exports = { withQaFixture, questionFor };
