const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chunkText, loadChunks } = require('../src/services/knowledgeService');
const { createCourseRetriever } = require('../src/services/courseRetrieval');
const { explainModel } = require('../src/services/modelExplanation');
const { answerQuestion } = require('../src/services/qaService');

const passages = [
  { id: 'K1', title: '逐层沉积', source: '打印.md', text: '加热丝材后逐层堆积。' },
  { id: 'D1-1', title: '光固化', documentTitle: '教师工艺讲义', source: '工艺.txt', text: '激光固化液态树脂。' },
];

test('内置知识库扩充，普通文本和 Markdown 开头正文都可切分', () => {
  const original = loadChunks(['3d-modeling-basics.md', '3d-printing-basics.md', 'render-and-light.md']);
  assert.equal(original.length, 9);
  assert.deepEqual(loadChunks().slice(0, original.length), original);
  assert.equal(loadChunks().length, 12);
  assert.equal(chunkText('教师编写的纯文本。', '工艺.txt', '制作指南')[0].text, '教师编写的纯文本。');
  const markdown = chunkText('# 标题\n开头正文\n## 小节\n教学内容', '工艺.md', '制作指南');
  assert.ok(markdown.map((chunk) => chunk.text).join('').includes('开头正文'));
  assert.ok(markdown.map((chunk) => chunk.text).join('').includes('教学内容'));
});

test('混合检索召回没有字面交集的资料，并重用片段向量', async () => {
  let indexed = 0;
  const retrieve = createCourseRetriever({
    load: async () => passages,
    embed: async (texts, options) => {
      if (options?.query) return [[0, 1]];
      indexed += texts.length;
      return texts.map((text) => text.includes('光固化') ? [0, 1] : [1, 0]);
    },
  });
  const result = await retrieve('凭光束凝结溶液');
  assert.equal(result.mode, 'hybrid');
  assert.deepEqual(result.chunks.map((chunk) => chunk.id), ['D1-1']);
  assert.equal(result.scored[0].score, 0);
  await retrieve('光线引发凝结');
  assert.equal(indexed, 2);
});

test('向量故障时保留关键词检索，删除资料后缓存中的旧向量不会进入结果', async () => {
  let available = passages;
  let broken = true;
  const retrieve = createCourseRetriever({
    load: async () => available,
    embed: async (texts) => {
      if (broken) throw new Error('offline');
      return texts.map(() => [0, 1]);
    },
  });
  const fallback = await retrieve('激光固化液态树脂');
  assert.equal(fallback.mode, 'keyword');
  assert.equal(fallback.chunks[0].id, 'D1-1');
  assert.equal((await retrieve('推荐电影')).matched, false);
  broken = false;
  assert.ok((await retrieve('查询')).chunks.some((chunk) => chunk.id === 'D1-1'));
  available = [passages[0]];
  assert.ok((await retrieve('查询')).chunks.every((chunk) => chunk.id !== 'D1-1'));
});

test('模型讲解保持模型可见权限，并引用当前部位标注和讲义', async () => {
  const viewer = { user_id: 'student1', role: 'student' };
  const fixtures = {
    getModel: async (id, actor) => {
      assert.equal(actor, viewer);
      if (id !== 'm1') return null;
      return {
        name: '示例模型',
        prompt_text: '生成描述不是讲义',
        annotations: [
          { anno_id: 'a1', name: '组件甲', description: '连接主体。' },
          { anno_id: 'a2', name: '组件乙', description: '支撑底座。' },
        ],
      };
    },
    search: async (query) => {
      assert.match(query, /组件甲/);
      return { mode: 'hybrid', chunks: [passages[1]], scored: [] };
    },
    answer: (question, options) => answerQuestion(question, {
      ...options,
      complete: async ({ messages }) => {
        assert.match(messages[0].content, /组件甲/);
        assert.doesNotMatch(messages[0].content, /组件乙|生成描述不是讲义/);
        return { content: '{"status":"answered","answer":"有依据的讲解","refs":["M1","D1-1"]}' };
      },
    }),
  };
  assert.equal(await explainModel('hidden', undefined, viewer, fixtures), null);
  await assert.rejects(explainModel('m1', 'foreign', viewer, fixtures), { status: 400 });
  const result = await explainModel('m1', 'a1', viewer, fixtures);
  assert.equal(result.status, 'answered');
  assert.equal(result.sources[0].source, '模型库部位标注');
  assert.equal(result.sources[1].documentTitle, '教师工艺讲义');
});
