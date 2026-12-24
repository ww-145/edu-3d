const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chunkText } = require('../src/services/knowledgeService');
const { createCourseRetriever } = require('../src/services/courseRetrieval');
const { explainModel } = require('../src/services/modelExplanation');
const { answerQuestion } = require('../src/services/qaService');

const passages = [
  { id: 'K1', title: '逐层沉积', source: '打印.md', text: '加热丝材后逐层堆积。' },
  { id: 'D1-1', title: '光固化', documentTitle: '教师工艺讲义', source: '工艺.txt', text: '激光固化液态树脂。' },
];

test('普通文本和 Markdown 开头正文都可切分', () => {
  assert.equal(chunkText('教师编写的纯文本。', '工艺.txt', '制作指南')[0].text, '教师编写的纯文本。');
  const markdown = chunkText('# 标题\n开头正文\n## 小节\n教学内容', '工艺.md', '制作指南');
  assert.ok(markdown.map((chunk) => chunk.text).join('').includes('开头正文'));
  assert.ok(markdown.map((chunk) => chunk.text).join('').includes('教学内容'));
});

test('混合检索召回没有字面交集的资料，并重用片段向量', async () => {
  let indexed = 0;
  const retrieve = createCourseRetriever({
    embed: async (texts, options) => {
      if (options?.query) return [[0, 1]];
      indexed += texts.length;
      return texts.map((text) => text.includes('光固化') ? [0, 1] : [1, 0]);
    },
  });
  const result = await retrieve('凭光束凝结溶液', { passages });
  assert.equal(result.mode, 'hybrid');
  assert.deepEqual(result.chunks.map((chunk) => chunk.id), ['D1-1']);
  assert.equal(result.scored[0].score, 0);
  await retrieve('光线引发凝结', { passages });
  assert.equal(indexed, 2);
});

test('向量故障时保留关键词检索，删除资料后缓存中的旧向量不会进入结果', async () => {
  let available = passages;
  let broken = true;
  const retrieve = createCourseRetriever({
    embed: async (texts) => {
      if (broken) throw new Error('offline');
      return texts.map(() => [0, 1]);
    },
  });
  const fallback = await retrieve('激光固化液态树脂', { passages: available });
  assert.equal(fallback.mode, 'keyword');
  assert.equal(fallback.chunks[0].id, 'D1-1');
  assert.equal((await retrieve('推荐电影', { passages: available })).matched, false);
  broken = false;
  assert.ok((await retrieve('查询', { passages: available })).chunks.some((chunk) => chunk.id === 'D1-1'));
  available = [passages[0]];
  assert.ok((await retrieve('查询', { passages: available })).chunks.every((chunk) => chunk.id !== 'D1-1'));
});

test('模型讲解保持模型可见权限，且只引用当前模型的教师讲义', async () => {
  const viewer = { user_id: 'student1', role: 'student' };
  let modelCalls = 0;
  const fixtures = {
    retrieveLecture: createCourseRetriever({ embed: null }),
    getModel: async (id, actor) => {
      assert.equal(actor, viewer);
      if (id !== 'm1') return null;
      return {
        name: '示例模型',
        prompt_text: '生成描述不是讲义',
        lectures: [{ title: '组件讲义', filename: '组件讲义.md', body: '## 组件甲\n讲义说明组件甲连接主体。邮箱 fixture@example.invalid。' }],
        annotations: [
          { anno_id: 'a1', name: '组件甲', description: '标注内容不构成讲义引用。' },
          { anno_id: 'a2', name: '组件乙', description: '支撑底座。' },
        ],
      };
    },
    answer: (question, options) => answerQuestion(question, {
      ...options,
      complete: async ({ messages }) => {
        modelCalls++;
        const { question, evidence } = JSON.parse(messages[1].content);
        assert.match(evidence[0].text, /讲义说明组件甲连接主体/);
        assert.doesNotMatch(messages.map(message => message.content).join('\n'), /组件乙|生成描述不是讲义|标注内容不构成讲义引用|逐层沉积/);
        assert.match(question, /组件甲有什么作用|主要教学要点/);
        return { content: '{"status":"answered","answer":"有依据的讲解","refs":["M1"]}' };
      },
    }),
  };
  assert.equal(await explainModel('hidden', undefined, viewer, fixtures), null);
  await assert.rejects(explainModel('m1', 'foreign', viewer, fixtures), { status: 400 });
  const result = await explainModel('m1', 'a1', viewer, { ...fixtures, question: '组件甲有什么作用？' });
  assert.equal(result.status, 'answered');
  assert.equal(result.sources[0].source, '组件讲义.md');
  assert.equal(result.retrievalMode, 'keyword');
  assert.equal(result.rag.chunkCount, 1);
  assert.equal(result.rag.passages[0].id, 'M1');
  assert.equal(result.rag.passages[0].text, result.sources[0].text);
  assert.doesNotMatch(result.rag.passages[0].text, /fixture@example\.invalid/);
  assert.ok(result.rag.passages[0].keywords.includes('组件'));

  const missing = await explainModel('m1', undefined, viewer, { ...fixtures, question: '怎样制作巧克力蛋糕？' });
  assert.equal(missing.status, 'no_evidence');
  assert.equal(missing.calls, 0);
  assert.equal(missing.rag.modelMs, null);
  assert.deepEqual(missing.rag.passages, []);

  const overview = await explainModel('m1', undefined, viewer, fixtures);
  assert.equal(overview.retrievalMode, 'lecture');
  assert.deepEqual(overview.rag.passages.map(passage => passage.id), ['M1']);
  assert.equal(modelCalls, 2);
});
