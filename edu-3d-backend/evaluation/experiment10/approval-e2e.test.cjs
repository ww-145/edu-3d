const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { withQaFixture } = require('../qa-task-fixture');

test('教师资料确认使用真实 HTTP 路由和隔离 MySQL 库', async (t) => withQaFixture(async ({ url, pool }) => {
  const request = globalThis.fetch;
  let revision = 1;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const address = new URL(input);
    if (!address.hostname.endsWith('.wikipedia.org')) return request(input, options);
    return Response.json({ pages: [{ id: 81, title: '细分曲面', key: '细分曲面',
      excerpt: `细分曲面通过反复细分网格来逼近期望的平滑表面。实验资料第 ${revision} 版。` }] });
  });

  async function call(path, { cookie, body, expected = 200 } = {}) {
    const reply = await request(url + '/api' + path, {
      method: body ? 'POST' : 'GET', headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await reply.json();
    assert.equal(reply.status, expected, result.message);
    return { data: result.data, cookie: reply.headers.get('set-cookie')?.split(';')[0] };
  }
  const enroll = async (username, role) => (await call('/auth/register', {
    body: { username, role, password: 'local-test-password', teacherCode: 'local-fixture-invite' }, expected: 201,
  })).cookie;
  const teacher = await enroll('lab10-teacher', 'teacher');
  const other = await enroll('lab10-other', 'teacher');
  const student = await enroll('lab10-student', 'student');
  const sourceIds = ['Wzh-81'];
  const decision = { confirm: true, sourceIds };
  const rows = async () => (await pool.query('SELECT source_id, excerpt, refreshed_at FROM modeling_web_sources'))[0];

  async function search(cookie) {
    const started = await call('/qa/tasks', { cookie, expected: 202,
      body: { question: '细分曲面是什么？', searchWeb: true, requestKey: randomUUID() } });
    const path = '/qa/tasks/' + started.data.task_id;
    for (let index = 0; index < 70; index++) {
      const { data } = await call(path, { cookie });
      if (data.state === 'succeeded') return { path, data };
      assert.notEqual(data.state, 'failed');
      await delay(30);
    }
    assert.fail('任务没有按时完成');
  }

  let first;
  await t.test('S14 正常联网结果仅待确认，库中 0 条', async () => {
    first = await search(teacher);
    assert.equal(first.data.result.webSearch.status, 'review');
    assert.deepEqual(first.data.result.webSearch.reviewIds, sourceIds);
    assert.deepEqual(await rows(), []);
  });
  await t.test('S15 未确认或来源不匹配分别返回 400、409，库中仍 0 条', async () => {
    await call(first.path + '/sources', { cookie: teacher, body: { confirm: false, sourceIds }, expected: 400 });
    await call(first.path + '/sources', { cookie: teacher, body: { confirm: true, sourceIds: ['Wzh-82'] }, expected: 409 });
    assert.deepEqual(await rows(), []);
  });
  await t.test('S16 学生无写权限，其他教师不可批准不属于自己的任务', async () => {
    const studentTask = await search(student);
    await call(studentTask.path + '/sources', { cookie: student, body: decision, expected: 403 });
    await call(first.path + '/sources', { cookie: other, body: decision, expected: 404 });
    assert.deepEqual(await rows(), []);
  });
  await t.test('S17 原教师确认后写入 1 条，同一任务重复请求不更新时间', async () => {
    const saved = await call(first.path + '/sources', { cookie: teacher, body: decision });
    assert.equal(saved.data.result.webSearch.status, 'saved');
    const before = await rows();
    assert.equal(before.length, 1);
    assert.match(before[0].excerpt, /第 1 版/);
    await delay(25);
    await call(first.path + '/sources', { cookie: teacher, body: decision });
    assert.deepEqual(await rows(), before);
  });
  await t.test('S18 新任务确认超时返回 409，旧资料与刷新时间保持原值', async () => {
    revision = 2;
    const expired = await search(teacher);
    assert.match(expired.data.result.sources[0].text, /第 2 版/);
    await pool.execute("UPDATE qa_tasks SET result_json = JSON_SET(result_json, '$.webSearch.reviewUntil', 1) WHERE task_id = ?",
      [expired.data.task_id]);
    const before = await rows();
    await call(expired.path + '/sources', { cookie: teacher, body: decision, expected: 409 });
    assert.deepEqual(await rows(), before);
  });
  await t.test('S19 另一次有效确认更新同一来源，旧任务引用快照仍为原文', async () => {
    const next = await search(teacher);
    await call(next.path + '/sources', { cookie: teacher, body: decision });
    const updated = await rows();
    assert.equal(updated.length, 1);
    assert.match(updated[0].excerpt, /第 2 版/);
    assert.match((await call(first.path, { cookie: teacher })).data.result.sources[0].text, /第 1 版/);
  });
}, { selectAnswer(_question, sources) {
  return { status: 'answered', answer: '细分曲面通过多次细分处理网格。', refs: [sources[0].id] };
} }));
