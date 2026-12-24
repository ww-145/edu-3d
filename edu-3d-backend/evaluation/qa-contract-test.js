const assert = require('node:assert/strict');
const { test } = require('node:test');
const { answerQuestion: answerWithEvidence } = require('../src/services/qaService');
const { createCourseRetriever } = require('../src/services/courseRetrieval');
const { validateQa } = require('../src/middleware/validateQa');

const question = 'FDM和SLA打印方式有什么区别？';
const id = 'M1';
const passages = [{ id, title: 'FDM 和 SLA', source: '打印讲义.md', text: 'FDM 使用熔融丝材，SLA 使用光固化。' }];
const retrieve = createCourseRetriever({ embed: null });
function answerQuestion(question, options) {
  return answerWithEvidence(question, { ...options, retrieve: query => retrieve(query, { passages }) });
}
const output = (body, finishReason = 'stop') => async () => ({
  content: body, finishReason, usage: null, model: 'fixture',
});

test('低于检索阈值时不调用模型', async () => {
  const result = await answerQuestion('法国的首都是哪里？', { complete: () => assert.fail() });
  assert.equal(result.status, 'no_evidence');
  assert.equal(result.calls, 0);
  assert.deepEqual(result.sources, []);
});

test('有效引用补全原始片段，重复编号会合并', async () => {
  const complete = output(JSON.stringify({ status: 'answered', answer: '参考讲义。', refs: [id, id] }));
  const result = await answerQuestion(question, { complete });
  assert.equal(result.status, 'answered');
  assert.deepEqual(result.refs, [id]);
  assert.ok(result.sources[0].text.includes('FDM'));
});

test('追问无引用时正常返回', async () => {
  const complete = output(JSON.stringify({ status: 'clarify', answer: '请补充材料。', refs: [] }));
  assert.equal((await answerQuestion(question, { complete })).status, 'clarify');
});

test('无效格式、缺失引用、越界引用与截断均不会显示为回答', async () => {
  const samples = [
    ['非 JSON 输出', 'stop', 'invalid_json'],
    ['{"status":"unknown","answer":"文字","refs":[]}', 'stop', 'invalid_schema'],
    ['{"status":"answered","answer":"文字","refs":[]}', 'stop', 'invalid_refs'],
    ['{"status":"answered","answer":"文字","refs":["K9999"]}', 'stop', 'invalid_refs'],
    ['{}', 'length', 'truncated'],
  ];
  for (const [body, reason, issue] of samples) {
    const result = await answerQuestion(question, { complete: output(body, reason) });
    assert.equal(result.status, 'invalid_output');
    assert.equal(result.trace.issue, issue);
    assert.deepEqual(result.sources, []);
  }
});

test('服务超时或网络不可达时记录阶段与原因', async () => {
  for (const [status, issue] of [[504, 'timeout'], [undefined, 'network']]) {
    const complete = async () => { throw Object.assign(new Error(), { status }); };
    const result = await answerQuestion(question, { complete });
    assert.equal(result.status, 'model_error');
    assert.equal(result.trace.stage, 'model');
    assert.equal(result.trace.issue, issue);
  }
});

test('空白与超长问题返回 400，正常问题先去除首尾空白', () => {
  for (const raw of ['', '字'.repeat(201)]) {
    const response = {
      status(code) { assert.equal(code, 400); return this; },
      json(body) { assert.equal(body.errors[0].field, 'question'); },
    };
    validateQa({ body: { question: raw } }, response, () => assert.fail());
  }
  const request = { body: { question: `  ${question}  ` } };
  validateQa(request, {}, () => assert.equal(request.body.question, question));
});
