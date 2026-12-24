const assert = require('node:assert/strict');
const { readFile, unlink } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { withQaFixture } = require('./qa-task-fixture');

const model = JSON.stringify({
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
  bufferViews: [{ buffer: 0, byteLength: 36 }],
  buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString('base64')}` }],
});

test('模型创建、发布、知识讲解与建模资料分流 HTTP 回归', async (t) => {
  const sent = new Map();
  await withQaFixture(async ({ url, pool }) => {
    const schema = await readFile(path.join(__dirname, '../scripts/init.sql'), 'utf8');
    for (const table of ['models', 'annotations']) {
      await pool.query(schema.match(new RegExp(`CREATE TABLE ${table} \\([\\s\\S]+?;`))[0]);
    }
    // Use the production startup migration against an old table.
    await pool.query('ALTER TABLE models DROP COLUMN lecture');
    const repository = require('../src/models/modelModel');
    await repository.initModelLectures();
    await pool.query("INSERT INTO models (model_id, user_id, name, subject, model_path, audit_status) VALUES ('legacy', 'old', '旧模型', 'physics', '/models/legacy.glb', 'approved')");
    const tripo = require('../src/models/tripoClient');
    const textProvider = t.mock.method(tripo, 'createTextToModelTask', async () => 'fixture-text');
    const imageProvider = t.mock.method(tripo, 'createImageToModelTask', async () => 'fixture-image');
    t.mock.method(tripo, 'getTask', async () => ({
      status: 'success', output: { model_url: 'https://example.invalid/fixture.gltf' },
    }));
    t.mock.method(tripo, 'downloadModel', async () => Buffer.from(model));

    async function call(endpoint, { cookie, json, form, expected = 200, api = true, method } = {}) {
      const response = await fetch(url + (api ? '/api' : '') + endpoint, {
        method: method ?? (json || form ? 'POST' : 'GET'),
        headers: { ...(cookie && { Cookie: cookie }), ...(json && { 'Content-Type': 'application/json' }) },
        body: json ? JSON.stringify(json) : form,
      });
      const data = response.headers.get('content-type')?.includes('application/json')
        ? await response.json() : await response.text();
      assert.ok([expected].flat().includes(response.status), JSON.stringify({ endpoint, status: response.status, data }));
      return { data: data.data ?? data, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }

    const { cookie: teacher } = await call('/auth/register', { expected: 201, json: {
      username: 'lecture-teacher', password: 'lecture-fixture-password', role: 'teacher', teacherCode: 'local-fixture-invite',
    } });
    const { cookie: student } = await call('/auth/register', { expected: 201, json: {
      username: 'lecture-student', password: 'lecture-fixture-password', role: 'student',
    } });
    const { cookie: otherTeacher } = await call('/auth/register', { expected: 201, json: {
      username: 'other-lecture-teacher', password: 'lecture-fixture-password', role: 'teacher', teacherCode: 'local-fixture-invite',
    } });
    const createdFiles = [];
    function form({ mode = 'manual', asset = model, lecture = '这个机械模型的回弹模块会在受压后复位。', filename = 'module.md' } = {}) {
      const data = new FormData();
      data.set('subject', 'physics');
      if (mode === 'manual') {
        data.set('name', '机械示例');
        if (asset !== null) data.set('file', new Blob([asset]), 'fixture.gltf');
      }
      if (mode === 'text') data.set('prompt', '一个包含回弹模块的机械模型');
      if (mode === 'image') data.set('image', new Blob([Buffer.from([255, 216, 255, 217])], { type: 'image/jpeg' }), 'fixture.jpg');
      if (lecture !== null) data.set('lecture', new Blob([lecture]), filename);
      return data;
    }

    try {
      assert.deepEqual((await call('/models', { cookie: student })).data.list, []);
      await call('/models/legacy', { cookie: student, expected: 404 });
      await call('/models/legacy.glb', { api: false, cookie: student, expected: 404 });
      await call('/models', { cookie: teacher, form: form({ asset: null }), expected: 400 });
      await call('/models', { cookie: teacher, form: form({ lecture: null }), expected: 400 });
      await call('/models', { cookie: teacher, form: form({ asset: '{}' }), expected: 400 });
      await call('/models', { cookie: teacher, form: form({ lecture: '# 只有标题' }), expected: 400 });
      await call('/models', { cookie: student, form: form(), expected: 403 });

      const { data: { model_id: id } } = await call('/models', { cookie: teacher, form: form(), expected: 201 });
      const details = (await call(`/models/${id}`, { cookie: teacher })).data;
      createdFiles.push(details.model_path);
      assert.deepEqual(details.lecture, { filename: 'module.md', title: 'module' });
      assert.equal((await call('/models', { cookie: teacher })).data.list[0].model_path, details.model_path);
      assert.deepEqual((await call('/models', { cookie: student })).data.list, []);
      await call(details.model_path, { cookie: student, api: false, expected: 404 });
      await call(`/models/${id}/explanation`, { cookie: student, json: {}, expected: 404 });
      await call(`/models/${id}/audit`, { cookie: teacher, json: { action: 'approve' } });
      assert.equal((await call(`/models/${id}`, { cookie: student })).data.model_id, id);
      const { data: { list: published } } = await call('/models', { cookie: student });
      assert.equal(published[0].model_path, details.model_path);
      await call(published[0].model_path, { cookie: student, api: false });

      const lecturesEndpoint = `/models/${id}/lectures`;
      const original = details.lectures[0];
      assert.deepEqual(original, { id: 'original', ...details.lecture });
      function lectureForm(filename, content) {
        const data = new FormData();
        data.set('lecture', new Blob([content]), filename);
        return data;
      }
      const supplement = () => lectureForm('观测补充.md', '## 光栅观测\n光栅观测装置使用衍射条纹测量波长。');
      await call(lecturesEndpoint, { cookie: student, form: supplement(), expected: 403 });
      await call(lecturesEndpoint, { cookie: otherTeacher, form: supplement(), expected: 403 });
      await call(lecturesEndpoint, { cookie: teacher, form: lectureForm('观测补充.pdf', '错误格式'), expected: 400 });
      await call(`${lecturesEndpoint}/${original.id}`, { cookie: teacher, method: 'DELETE', expected: 409 });

      for (const [mode, endpoint, provider] of [
        ['text', '/generate/text-to-3d', textProvider],
        ['image', '/generate/image-to-3d', imageProvider],
      ]) {
        await call(endpoint, { cookie: teacher, form: form({ mode, lecture: null }), expected: 400 });
        assert.equal(provider.mock.callCount(), 0);
        const { data: task } = await call(endpoint, { cookie: teacher, form: form({ mode }), expected: 202 });
        await call(`/models/${task.model_id}/audit`, { cookie: teacher, json: { action: 'approve' }, expected: 400 });
        const { data: generation } = await call(`/generate/task/${task.task_id}`, { cookie: teacher });
        assert.equal(generation.status, 'success');
        createdFiles.push(generation.model_url);
      }

      const question = '回弹模块受到压力后会怎样？';
      const { data: explanation } = await call(`/models/${id}/explanation`, { cookie: student, json: { question } });
      assert.equal(explanation.status, 'answered');
      assert.equal(explanation.sources[0].source, 'module.md');
      assert.deepEqual([...sent.values()].at(-1).map((source) => source.id), ['M1']);
      assert.equal(explanation.retrievalMode, 'keyword');
      assert.equal(explanation.rag.chunkCount, 1);
      assert.deepEqual(explanation.rag.passages.map(({ id, text }) => ({ id, text })), [...sent.values()].at(-1));
      const sentCount = sent.size;
      const missing = await call(`/models/${id}/explanation`, {
        cookie: student, json: { question: 'FDM 打印需要什么材料？' },
      });
      assert.equal(missing.data.status, 'no_evidence');
      assert.equal(missing.data.calls, 0);
      assert.deepEqual(missing.data.rag.passages, []);
      assert.equal(sent.size, sentCount);

      const { data: added } = await call(lecturesEndpoint, { cookie: teacher, form: supplement(), expected: 201 });
      assert.equal(added.lectures.length, 2);
      const extra = added.lectures[1];
      assert.deepEqual(extra, { id: extra.id, title: '观测补充', filename: '观测补充.md' });
      assert.ok(extra.id && extra.id !== original.id);
      const explain = async (question) => (await call(`/models/${id}/explanation`, { cookie: student, json: { question } })).data;
      const extraQuestion = '光栅观测怎样测量波长？';
      const expanded = await explain(extraQuestion);
      assert.equal(expanded.status, 'answered');
      assert.equal(expanded.rag.lectureCount, 2);
      assert.equal(expanded.rag.passages[0].source, extra.filename);
      assert.match(expanded.rag.passages[0].text, /衍射条纹/);
      assert.deepEqual((await explain('')).rag.passages.map(({ source }) => source), [original.filename, extra.filename]);

      const extraEndpoint = `${lecturesEndpoint}/${extra.id}`;
      await call(extraEndpoint, { cookie: otherTeacher, form: supplement(), method: 'PUT', expected: 403 });
      await call(extraEndpoint, { cookie: student, method: 'DELETE', expected: 403 });
      const { data: removed } = await call(extraEndpoint, { cookie: teacher, method: 'DELETE' });
      assert.deepEqual(removed.lectures, [original]);
      assert.equal((await explain(extraQuestion)).status, 'no_evidence');
      await call(extraEndpoint, { cookie: teacher, method: 'DELETE', expected: 404 });

      const originalEndpoint = `${lecturesEndpoint}/${original.id}`;
      const revision = Buffer.alloc(128 * 1024, ' ');
      revision.write('弹簧振子在平衡位置两侧往复运动。');
      await call(originalEndpoint, { cookie: teacher, method: 'PUT', expected: 400,
        form: lectureForm('超限.txt', Buffer.concat([revision, Buffer.from(' ')])),
      });
      const { data: replaced } = await call(originalEndpoint, { cookie: teacher, method: 'PUT',
        form: lectureForm('弹簧修订.txt', revision),
      });
      assert.equal(replaced.lecture.filename, '弹簧修订.txt');
      assert.equal(replaced.lectures[0].id, original.id);
      assert.equal((await explain(question)).status, 'no_evidence');
      assert.equal((await explain('弹簧振子如何运动？')).rag.passages[0].source, '弹簧修订.txt');
      const { data: two } = await call(lecturesEndpoint, { cookie: teacher, form: supplement(), expected: 201 });
      const concurrentDeletes = await Promise.all(two.lectures.map(({ id: lectureId }) => call(`${lecturesEndpoint}/${lectureId}`, {
        cookie: teacher, method: 'DELETE', expected: [200, 409],
      })));
      assert.deepEqual(concurrentDeletes.map(({ status }) => status).sort(), [200, 409]);
      const { data: reloaded } = await call(`/models/${id}`, { cookie: student });
      assert.deepEqual(reloaded.lectures, concurrentDeletes.find(({ status }) => status === 200).data.lectures);
      assert.equal(reloaded.lectures.length, 1);

      const modeling = 'FDM 与 SLA 打印有什么区别？';
      const { data: queued } = await call('/qa/tasks', { cookie: student, expected: 202,
        json: { question: modeling, requestKey: randomUUID() } });
      let modelingTask = queued;
      for (let attempt = 0; attempt < 50 && ['queued', 'running'].includes(modelingTask.state); attempt++) {
        await delay(30);
        modelingTask = (await call(`/qa/tasks/${queued.task_id}`, { cookie: student })).data;
      }
      assert.equal(modelingTask.state, 'succeeded');
      const modelingAnswer = modelingTask.result;
      assert.equal(modelingAnswer.status, 'answered');
      assert.equal(modelingAnswer.rag, undefined);
      assert.equal(modelingAnswer.sources, undefined);
      assert.deepEqual(modelingAnswer.agent.attempts, ['answered']);
      assert.equal(sent.has(modeling), false);
      await call('/qa/ask', { cookie: student, json: { question: modeling }, expected: 404 });
      await call(`/qa/tasks/${queued.task_id}/sources`, { cookie: teacher, json: {}, expected: 404 });
    } finally {
      for (const file of createdFiles) await unlink(path.join(__dirname, '../storage/models', path.basename(file)));
    }
  }, { selectAnswer(question, sources) {
    sent.set(question, sources);
    if (question.includes('当前模型') && question.includes('FDM')) {
      return { status: 'no_evidence', answer: '本模型讲义没有这部分内容。', refs: [] };
    }
    return { status: 'answered', answer: sources[0].text, refs: [sources[0].id] };
  } });
});
