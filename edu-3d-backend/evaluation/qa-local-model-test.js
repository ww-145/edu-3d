const assert = require('node:assert/strict');
const { test } = require('node:test');
const qa = require('../src/config/qa');
const { runModelingAgent } = require('../src/services/modelingAgent');

test('本地模式支持两类讲解，提示与讲义只进入本机 Ollama', async (t) => {
  const previous = { provider: qa.provider, url: qa.ollama.url, enabled: qa.embedding.enabled };
  qa.provider = 'ollama';
  qa.ollama.url = 'http://127.0.0.1:11434';
  qa.embedding.enabled = false;
  t.after(() => {
    qa.provider = previous.provider;
    qa.ollama.url = previous.url;
    qa.embedding.enabled = previous.enabled;
  });
  const { explainModel } = require('../src/services/modelExplanation');
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'http://127.0.0.1:11434/api/chat');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.redirect, 'error');
    const request = JSON.parse(options.body);
    assert.equal(request.model, qa.ollama.model);
    assert.equal(request.format, 'json');
    assert.equal(request.think, false);
    const input = JSON.parse(request.messages[1].content);
    const result = input.evidence
      ? { status: 'answered', answer: '外核由液态金属组成。', refs: [input.evidence[0].id] }
      : { status: 'answered', answer: 'GLB 可把模型和贴图放在单个文件中。' };
    return Response.json({ model: request.model, message: { content: JSON.stringify(result) }, done_reason: 'stop' });
  });

  const modeling = await runModelingAgent('GLB 文件有什么特点？');
  assert.equal(modeling.status, 'answered');
  assert.equal(modeling.model, qa.ollama.model);
  assert.equal(modeling.webSearch, undefined);
  const education = await explainModel('earth', undefined, { role: 'student' }, {
    getModel: async () => ({ name: '地球', annotations: [], lectures: [{
      filename: '地球讲义.md', title: '地球讲义', body: '地球外核由液态金属组成。',
    }] }),
  });
  assert.deepEqual(education.refs, ['M1']);
  assert.equal(education.rag.passages[0].source, '地球讲义.md');
  assert.equal(fetchMock.mock.callCount(), 2);

  fetchMock.mock.mockImplementation(async () => Response.json({ error: 'private upstream details' }, { status: 404 }));
  const missing = await runModelingAgent('GLB 文件有什么特点？');
  assert.equal(missing.status, 'model_error');
  assert.match(missing.answer, /尚未下载/);
  assert.equal(fetchMock.mock.callCount(), 3);

  qa.ollama.url = 'https://example.invalid';
  const invalid = await runModelingAgent('GLB 文件有什么特点？');
  assert.match(invalid.answer, /地址无效/);
  assert.equal(fetchMock.mock.callCount(), 3);
});
