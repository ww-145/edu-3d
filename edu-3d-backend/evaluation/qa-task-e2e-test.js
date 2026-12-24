const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { withQaFixture, questionFor } = require('./qa-task-fixture');

test('课后答疑任务 HTTP 端到端验证', async (t) => withQaFixture(async ({ url, counters, disconnected, pool, taskModel }) => {
  let actor;
  let other;
  let normal;
  let failed;
  async function call(path, { cookie = actor, json, method = json ? 'POST' : 'GET', status = 200 } = {}) {
    const response = await fetch(url + '/api' + path, {
      method,
      headers: { ...(cookie && { Cookie: cookie }), ...(json && { 'Content-Type': 'application/json' }) },
      ...(json && { body: JSON.stringify(json) }),
    });
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify({ path, body }));
    return { data: body.data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const base = '/qa/tasks';
  const start = async (question, requestKey = randomUUID(), status = 202) =>
    (await call(base, { json: { question, requestKey }, status })).data;
  const read = async (id) => (await call(base + '/' + id)).data;
  async function until(id, check) {
    for (let i = 0; i < 90; i++) {
      const task = await read(id);
      if (check(task)) return task;
      await delay(40);
    }
    assert.fail('等待任务超时');
  }
  const terminal = (task) => ['failed', 'succeeded', 'cancelled'].includes(task.state);

  await t.test('E01 未登录拒绝访问，已登录学生可以开始', async () => {
    await call(base, { status: 401 });
    for (const username of ['test-student', 'other-student']) {
      const { cookie } = await call('/auth/register', { cookie: null, status: 201, json: {
        username, password: 'qa-fixture-password', role: 'student',
      } });
      assert.ok(cookie);
      if (!actor) actor = cookie;
      else other = cookie;
    }
  });
  await t.test('E02 空白问题和错误提交编号不创建记录', async () => {
    await start(' ', randomUUID(), 400);
    await start(questionFor('非法编号'), 'wrong', 400);
    assert.deepEqual((await call(base)).data, []);
  });
  await t.test('E03 正常建模问题逐步完成并返回 Agent 讲解', async () => {
    const task = await start(questionFor('正常'));
    assert.equal(task.state, 'queued');
    normal = await until(task.task_id, terminal);
    assert.equal(normal.state, 'succeeded');
    assert.match(normal.result.answer, /挤出熔融丝材/);
    assert.equal(normal.result.sources, undefined);
    assert.deepEqual(normal.result.agent.attempts, ['answered']);
    assert.equal(normal.result.calls, 1);
  });
  await t.test('E04 重放相同提交仅保留一个任务，键绑定原题', async () => {
    const key = randomUUID();
    const question = questionFor('去重');
    const first = await start(question, key);
    const again = await start(question, key, 200);
    assert.equal(again.task_id, first.task_id);
    await start(questionFor('换题'), key, 409);
    await until(first.task_id, terminal);
    assert.equal(counters.get(question), 1);
  });
  await t.test('E05 慢任务先发，快任务先返回，两者不串数据', async () => {
    const slow = await start(questionFor('慢任务甲'));
    const fast = await start(questionFor('快任务乙'));
    const fastResult = await until(fast.task_id, terminal);
    assert.match(fastResult.result.answer, /快任务乙/);
    assert.equal((await read(slow.task_id)).state, 'running');
    const slowResult = await until(slow.task_id, terminal);
    assert.match(slowResult.result.answer, /慢任务甲/);
    assert.doesNotMatch(slowResult.result.answer, /快任务乙/);
  });
  await t.test('E06 取消终止模型等待，迟到结果不覆盖', async () => {
    const question = questionFor('取消');
    const task = await start(question);
    for (let i = 0; !counters.has(question) && i < 90; i++) await delay(30);
    assert.ok(counters.has(question));
    assert.equal((await call(`${base}/${task.task_id}/cancel`, { method: 'POST' })).data.state, 'cancelled');
    await delay(520);
    assert.equal((await read(task.task_id)).result, null);
    assert.ok(disconnected.has(question));
  });
  await t.test('E07 模型超时，允许保存人工笔记与重新生成', async () => {
    const task = await start(questionFor('超时'));
    failed = await until(task.task_id, terminal);
    assert.equal(failed.state, 'failed');
    assert.equal(failed.error, 'timeout');
    assert.match(failed.result.answer, /超时/);
    const { data } = await call(`${base}/${task.task_id}/note`, { method: 'PUT', json: { note: '对照讲义，待老师核对。' } });
    assert.ok(data.note_saved_at);
    const retry = await start(task.question);
    assert.notEqual(retry.task_id, task.task_id);
    assert.equal((await until(retry.task_id, terminal)).state, 'succeeded');
  });
  await t.test('E08 域外问题返回范围提示，模型只分类一次', async () => {
    const task = await start('请推荐一部电影');
    const data = await until(task.task_id, terminal);
    assert.equal(data.result.status, 'out_of_scope');
    assert.equal(data.result.calls, 1);
    assert.equal(counters.get('请推荐一部电影'), 1);
  });
  await t.test('E09 模型拒答、格式校验失败分别反馈失败', async () => {
    for (const [label, expected] of [['拒答', 'model_refused'], ['错误格式', 'invalid_output']]) {
      const task = await start(questionFor(label));
      const data = await until(task.task_id, terminal);
      assert.equal(data.state, 'failed');
      assert.equal(data.error, expected);
      assert.equal(data.result.calls, label === '错误格式' ? 2 : 1);
    }
  });
  await t.test('E10 保存后新请求可恢复，其他账号不可读取或修改', async () => {
    const path = `${base}/${normal.task_id}`;
    await call(path, { cookie: other, status: 404 });
    await call(path + '/note', { cookie: other, method: 'PUT', json: { note: '无权改写' }, status: 404 });
    await call(path + '/cancel', { cookie: other, method: 'POST', status: 404 });
    await call(path + '/note', { method: 'PUT', json: { note: '自己的复习笔记' } });
    assert.equal((await read(normal.task_id)).note, '自己的复习笔记');
    assert.deepEqual((await read(normal.task_id)).result.agent.attempts, ['answered']);
  });
  await t.test('E11 删除终态记录，过期记录自动清理', async () => {
    await call(`${base}/${normal.task_id}`, { method: 'DELETE' });
    await call(`${base}/${normal.task_id}`, { status: 404 });
    await pool.execute('UPDATE qa_tasks SET updated_at = NOW() - INTERVAL 8 DAY WHERE task_id = ?', [failed.task_id]);
    await taskModel.cleanup();
    await call(`${base}/${failed.task_id}`, { status: 404 });
  });
  await t.test('E12 处理进程中断后结束过期的活动任务', async () => {
    const id = randomUUID();
    const [[owner]] = await pool.query("SELECT user_id FROM users WHERE username = 'test-student'");
    await pool.execute("INSERT INTO qa_tasks (task_id,user_id,request_key,question,state,updated_at) VALUES (?,?,?,?,'running',NOW()-INTERVAL 4 MINUTE)",
      [id, owner.user_id, randomUUID(), questionFor('进程中断')]);
    const data = await read(id);
    assert.equal(data.state, 'failed');
    assert.equal(data.error, 'interrupted');
  });
}));
