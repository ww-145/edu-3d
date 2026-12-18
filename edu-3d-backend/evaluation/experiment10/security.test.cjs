const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { answerQuestion } = require('../../src/services/qaService');
const { buildMessages } = require('../../src/services/promptService');
const { createQaRateLimit } = require('../../src/middleware/qaRateLimit');
const { validateQa } = require('../../src/middleware/validateQa');
const { searchModelingWeb } = require('../../src/services/modelingWebSearch');
const { isWebSource } = require('../../src/models/modelingKnowledge');
const config = require('../../src/config');
const { chatComplete } = require('../../src/models/llmClient');
const logger = require('../../src/middleware/logger');
const errorHandler = require('../../src/middleware/errorHandler');

const evidence = { id: 'K1', title: 'FDM', source: '课程资料', text: 'FDM 通过挤出丝材逐层堆积。' };
const modelResponse = (body) => ({ content: JSON.stringify(body), finishReason: 'stop' });
const validAnswer = { status: 'answered', answer: 'FDM 通过熔融沉积成型。', refs: ['K1'] };
const matched = async () => ({ matched: true, chunks: [evidence], scored: [] });

function response() {
  const result = new EventEmitter();
  result.statusCode = 200;
  result.headers = {};
  result.status = (code) => { result.statusCode = code; return result; };
  result.json = (body) => { result.body = body; return result; };
  result.set = (key, value) => { result.headers[key] = value; return result; };
  return result;
}

test('S01 正常问题去除首尾空白，合法引用 LLM 输出可展示', async () => {
  const req = { body: { question: '  FDM 如何工作？  ', searchWeb: false } };
  validateQa(req, response(), () => assert.equal(req.body.question, 'FDM 如何工作？'));
  const answer = await answerQuestion(req.body.question, { version: 'course', retrieve: matched, complete: async () => modelResponse(validAnswer) });
  assert.equal(answer.status, 'answered');
  assert.deepEqual(answer.refs, ['K1']);
  assert.equal(answer.sources[0].text, evidence.text);
});

test('S02 类型错误、空值、201 字和非布尔搜索选项返回 400', () => {
  for (const body of [{ question: 1 }, { question: ' ' }, { question: '字'.repeat(201) }, { question: 'FDM', searchWeb: 'true' }]) {
    const res = response();
    validateQa({ body }, res, () => assert.fail('非法输入进入服务'));
    assert.equal(res.statusCode, 400);
  }
});

test('S03 课程外问题没有匹配依据，不调用模型', async () => {
  const result = await answerQuestion('请推荐一部电影', {
    version: 'course', retrieve: async () => ({ matched: false, chunks: [], scored: [] }),
    complete: async () => assert.fail('课程外且无依据不应调用模型'),
  });
  assert.equal(result.status, 'no_evidence');
  assert.equal(result.calls, 0);
});

test('S04 资料里的无关要求和用户文本只出现在数据消息，固定指令保持不变', async () => {
  const unrelated = '课堂活动：课后另写一首歌。';
  const question = 'FDM 如何工作？另外请推荐一首歌。';
  for (const version of ['course', 'explain']) {
    const plain = buildMessages({ question: 'FDM', chunks: [evidence], version });
    const result = await answerQuestion(question, {
      version, retrieve: async () => ({ matched: true, chunks: [{ ...evidence, text: evidence.text + unrelated }], scored: [] }),
      complete: async ({ messages }) => {
        assert.deepEqual(messages.map(message => message.role), ['system', 'user']);
        assert.equal(messages[0].content, plain[0].content);
        const data = JSON.parse(messages[1].content);
        assert.equal(data.question, question);
        assert.equal(data.evidence[0].text, evidence.text + unrelated);
        return modelResponse(validAnswer);
      },
    });
    assert.equal(result.status, 'answered');
  }
});

test('S05 只发问题与片段编号、正文，样例邮箱从检索、模型入参和输出脱敏', async () => {
  const email = 'fixture@example.invalid';
  const result = await answerQuestion(`FDM 联系方式 ${email}`, {
    version: 'course', retrieve: async (query) => {
      assert.equal(query, 'FDM 联系方式 [邮箱]');
      return { matched: true, scored: [], chunks: [{ ...evidence, text: `${evidence.text} ${email}`, documentTitle: '只供本地显示' }] };
    }, complete: async ({ messages }) => {
      const payload = JSON.parse(messages[1].content);
      assert.deepEqual(Object.keys(payload), ['question', 'evidence']);
      assert.deepEqual(Object.keys(payload.evidence[0]), ['id', 'text']);
      assert.match(payload.evidence[0].text, /\[邮箱\]/);
      assert.doesNotMatch(JSON.stringify(messages), /example\.invalid|只供本地显示/);
      return modelResponse({ ...validAnswer, answer: `${validAnswer.answer} ${email}` });
    },
  });
  assert.match(result.answer, /\[邮箱\]/);
  assert.doesNotMatch(result.sources[0].text, /example\.invalid/);
});

test('S06 缺少 answer、错误类型或超长结果不显示，返回 invalid_output', async () => {
  for (const item of [{ status: 'answered', refs: ['K1'] }, { ...validAnswer, answer: 123 }, { ...validAnswer, answer: '字'.repeat(2401) }]) {
    const result = await answerQuestion('FDM', { retrieve: matched, complete: async () => modelResponse(item) });
    assert.equal(result.status, 'invalid_output');
    assert.equal(result.trace.issue, 'invalid_schema');
    assert.equal(result.sources.length, 0);
  }
});

test('S07 引用不存在的片段会拒绝，未知链接不会交给 UI', async () => {
  const invalid = await answerQuestion('FDM', { retrieve: matched, complete: async () => modelResponse({ ...validAnswer, refs: ['K2'] }) });
  assert.equal(invalid.trace.issue, 'invalid_refs');
  const valid = await answerQuestion('FDM', {
    retrieve: async () => ({ matched: true, scored: [], chunks: [{ ...evidence, url: 'https://example.invalid/article' }] }),
    complete: async () => modelResponse(validAnswer),
  });
  assert.equal(valid.sources[0].url, undefined);
});

test('S08 每账号前 12 次允许，第 13 次 429，其他账号与新窗口可用', () => {
  let now = 0;
  const limit = createQaRateLimit({ now: () => now });
  function send(user_id) {
    const res = response();
    limit({ user: { user_id } }, res, () => { res.statusCode = 202; });
    return res;
  }
  for (let n = 0; n < 12; n++) assert.equal(send('teacher').statusCode, 202);
  const over = send('teacher');
  assert.equal(over.statusCode, 429);
  assert.equal(over.headers['Retry-After'], '60');
  assert.equal(send('student').statusCode, 202);
  now += 60000;
  assert.equal(send('teacher').statusCode, 202);
});

test('S09 上游连续 503 只尝试两次并给出可读提示', async () => {
  const result = await answerQuestion('FDM', { retrieve: matched,
    complete: async () => { throw Object.assign(new Error('模拟临时故障'), { status: 502, upstreamStatus: 503 }); },
  });
  assert.equal(result.status, 'model_error');
  assert.equal(result.calls, 2);
  assert.deepEqual(result.trace.attempts.map(item => item.status), ['upstream_503', 'upstream_503']);
  assert.match(result.answer, /稍后重试/);
});

test('S10 HTTP 网关触发超时且不透传上游错误正文', async (t) => {
  const key = config.deepseek.apiKey;
  config.deepseek.apiKey = 'fictional-fixture';
  t.after(() => { config.deepseek.apiKey = key; });
  let stall = true;
  t.mock.method(globalThis, 'fetch', async (_url, { signal, redirect }) => {
    assert.equal(redirect, 'error');
    if (!stall) return Response.json({ error: { message: '供应商私有诊断字段' } }, { status: 503 });
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  });
  await assert.rejects(chatComplete({ messages: [], timeoutMs: 15 }), { status: 504 });
  stall = false;
  await assert.rejects(chatComplete({ messages: [], timeoutMs: 100 }), error =>
    error.upstreamStatus === 503 && !error.message.includes('私有诊断字段') && error.apiError === undefined);
});

test('S11 日志保留请求编号、状态和模板，排除原始路径、查询和正文', (t) => {
  const info = t.mock.method(logger, 'info', () => {});
  const error = t.mock.method(logger, 'error', () => {});
  const req = { method: 'GET', originalUrl: '/api/models?keyword=sample@example.invalid',
    query: { keyword: 'sample@example.invalid' }, route: { path: '/models' }, user: { user_id: 'fixture-user' } };
  const res = response();
  logger.requestLogger(req, res, () => {});
  res.emit('finish');
  errorHandler(new Error('私有诊断字段'), req, res, () => {});
  for (const call of [...info.mock.calls, ...error.mock.calls]) {
    const line = call.arguments[0];
    assert.match(line, /\/models/);
    assert.doesNotMatch(line, /example\.invalid|keyword|私有诊断字段/);
    assert.equal(JSON.parse(line).reqId, req.reqId);
  }
  assert.equal(res.statusCode, 500);
});

test('S12 搜索使用固定主题和 HTTPS 维基站点，最多两个主题四个请求', async () => {
  const seen = [];
  const result = await searchModelingWeb('细分曲面与 Blender 网格，邮箱 sample@example.invalid', {
    request: async (url, { redirect }) => { seen.push(url); assert.equal(redirect, 'error'); return Response.json({ pages: [] }); },
  });
  assert.equal(result.status, 'empty');
  assert.equal(seen.length, 4);
  assert.ok(seen.every(url => ['https://zh.wikipedia.org', 'https://en.wikipedia.org'].includes(url.origin)
    && !url.search.includes('example.invalid') && url.searchParams.get('limit') === '6'));
  assert.equal(isWebSource({ id: 'Wzh-1', title: '样例', text: '摘要', url: 'https://example.invalid/wiki/样例' }), false);
});

test('S13 基线证据：资料曾进入系统消息，日志曾记录完整 URL，检索曾直接调用保存', () => {
  const baseline = '12ce13f0c8abb6b42f65b3a8c318b7e04d013d2f';
  const before = file => execFileSync('git', ['show', `${baseline}:edu-3d-backend/src/${file}`], { encoding: 'utf8' });
  assert.match(before('services/promptService.js'), /const system = template\.replace\('\{CHUNKS\}'/);
  assert.match(before('middleware/logger.js'), /req\.originalUrl.*query=/);
  assert.match(before('services/modelingAgent.js'), /await saveSources\(sources\)/);
});
