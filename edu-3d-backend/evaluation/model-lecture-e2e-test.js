const assert = require('node:assert/strict');
const { readFile, unlink } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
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

    async function call(endpoint, { cookie, json, form, expected = 200, api = true } = {}) {
      const response = await fetch(url + (api ? '/api' : '') + endpoint, {
        method: json || form ? 'POST' : 'GET',
        headers: { ...(cookie && { Cookie: cookie }), ...(json && { 'Content-Type': 'application/json' }) },
        body: json ? JSON.stringify(json) : form,
      });
      const data = response.headers.get('content-type')?.includes('application/json')
        ? await response.json() : await response.text();
      assert.equal(response.status, expected, JSON.stringify({ endpoint, data }));
      return { data: data.data ?? data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }

    const { cookie: teacher } = await call('/auth/register', { expected: 201, json: {
      username: 'lecture-teacher', password: 'lecture-fixture-password', role: 'teacher', teacherCode: 'local-fixture-invite',
    } });
    const { cookie: student } = await call('/auth/register', { expected: 201, json: {
      username: 'lecture-student', password: 'lecture-fixture-password', role: 'student',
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
      const missing = await call(`/models/${id}/explanation`, {
        cookie: student, json: { question: 'FDM 打印需要什么材料？' },
      });
      assert.equal(missing.data.status, 'no_evidence');

      const modeling = 'FDM 与 SLA 打印有什么区别？';
      const { data: modelingAnswer } = await call('/qa/ask', { cookie: student, json: { question: modeling } });
      assert.equal(modelingAnswer.status, 'answered');
      assert.ok(sent.get(modeling).every((source) => source.id.startsWith('K') && source.source !== 'module.md'));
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
