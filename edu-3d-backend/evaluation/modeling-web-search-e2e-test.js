const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { withQaFixture } = require('./qa-task-fixture');

test('建模 Agent 搜索、经教师确认后刷新并复用网络资料', async (t) => withQaFixture(async ({ url, pool, taskModel }) => {
  const originalFetch = globalThis.fetch;
  const queries = [];
  let round = 1;
  let offline = false;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const target = new URL(input);
    if (!target.hostname.endsWith('.wikipedia.org')) return originalFetch(input, options);
    queries.push(target.searchParams.get('q'));
    if (offline) return new Response('', { status: 503 });
    const english = target.hostname.startsWith('en.');
    return Response.json({ pages: [
      { id: 500, key: 'Popular_music', title: '流行音乐', excerpt: '这是一条无关资料，用于检查搜索结果范围。' },
      {
        id: 81, key: english ? 'Subdivision_surface' : '细分曲面',
        title: english ? 'Subdivision surface' : '细分曲面',
        excerpt: '<span class="searchmatch">细分曲面</span>通过反复细分网格逼近平滑曲面。示例版本 ' + round,
      },
    ] });
  });

  // Simulate upgrading a database created before the network-search setting.
  await pool.query('ALTER TABLE qa_tasks DROP COLUMN search_web');
  await taskModel.initQaTasks();

  let cookie;
  async function request(path, body, status = 200) {
    const result = await originalFetch(url + '/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(cookie && { Cookie: cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await result.json();
    assert.equal(result.status, status, JSON.stringify(payload));
    if (result.headers.has('set-cookie')) cookie = result.headers.get('set-cookie').split(';')[0];
    return payload.data;
  }
  async function completeTask(question, searchWeb) {
    const requestKey = randomUUID();
    const queued = await request('/qa/tasks', { question, searchWeb, requestKey }, 202);
    assert.equal(Boolean(queued.search_web), searchWeb);
    for (let i = 0; i < 80; i += 1) {
      const task = await request('/qa/tasks/' + queued.task_id);
      if (task.state === 'succeeded' || task.state === 'failed') {
        assert.equal(task.state, 'succeeded');
        return task;
      }
      await delay(25);
    }
    assert.fail('任务未在测试时限内结束');
  }

  await request('/auth/register', {
    username: 'modeling-search-teacher', password: 'test-web-search-password',
    role: 'teacher', teacherCode: 'local-fixture-invite',
  }, 201);
  await request('/knowledge/documents', {}, 404);
  await request('/qa/tasks', { question: '细分曲面', searchWeb: 'true', requestKey: randomUUID() }, 400);
  const key = randomUUID();
  const title = '细分曲面是什么？账号标记 TEST-123';
  const first = await completeTask(title, true);
  assert.deepEqual(queries.sort(), ['subdivision surface', '细分曲面'].sort());
  assert.equal(first.result.webSearch.status, 'review');
  assert.deepEqual(first.result.webSearch.reviewIds, ['Wzh-81']);
  assert.equal(first.result.sources[0].id, 'Wzh-81');
  assert.match(first.result.sources[0].url, /^https:\/\/zh\.wikipedia\.org\/wiki\//);
  assert.match(first.result.sources[0].text, /版本 1/);
  assert.doesNotMatch(first.result.sources[0].text, /<span/);
  assert.equal((await pool.query('SELECT source_id FROM modeling_web_sources'))[0].length, 0);
  const approved = await request('/qa/tasks/' + first.task_id + '/sources', { sourceIds: ['Wzh-81'], confirm: true });
  assert.equal(approved.result.webSearch.status, 'saved');

  const local = await completeTask('细分曲面原理是什么？', false);
  assert.equal(local.result.sources[0].id, 'Wzh-81');
  assert.equal(queries.length, 2);

  await request('/qa/tasks', { question: '细分曲面是什么？', searchWeb: false, requestKey: key }, 202);
  await request('/qa/tasks', { question: '细分曲面是什么？', searchWeb: true, requestKey: key }, 409);

  round = 2;
  const refreshed = await completeTask('请解释细分曲面。', true);
  assert.match(refreshed.result.sources[0].text, /版本 2/);
  await request('/qa/tasks/' + refreshed.task_id + '/sources', { sourceIds: ['Wzh-81'], confirm: true });
  const [rows] = await pool.query('SELECT source_id, excerpt FROM modeling_web_sources');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source_id, 'Wzh-81');
  assert.match(rows[0].excerpt, /版本 2/);
  assert.match((await request('/qa/tasks/' + first.task_id)).result.sources[0].text, /版本 1/);

  offline = true;
  const fallback = await completeTask('细分曲面如何工作？', true);
  assert.equal(fallback.result.webSearch.status, 'unavailable');
  assert.equal(fallback.result.sources[0].id, 'Wzh-81');
  const outside = await completeTask('推荐一张唱片', true);
  assert.equal(outside.result.webSearch.status, 'unsupported');
  assert.equal(outside.result.status, 'no_evidence');
  assert.equal(queries.length, 6);
}, { selectAnswer(_question, sources) {
  const source = sources.find(item => item.id === 'Wzh-81') || sources[0];
  return { status: 'answered', answer: '细分曲面是反复细分网格得到的平滑曲面。', refs: [source.id] };
} }));
