const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runModelingAgent } = require('../src/services/modelingAgent');

const requestTool = (args, tool = 'convert_length') => ({ status: 'use_tool', tool, arguments: args });
const reply = (item) => ({ content: JSON.stringify(item), usage: { total_tokens: 10 } });

test('建模 Agent 校验并执行单位换算，再用工具结果完成讲解', async () => {
  let count = 0;
  const question = '导入建模软件前，2 英寸等于多少毫米？';
  const result = await runModelingAgent(question, { complete: async ({ messages }) => {
    const input = JSON.parse(messages[1].content);
    assert.equal(input.question, question);
    assert.equal(input.evidence, undefined);
    if (++count === 1) {
      assert.equal(input.toolResult, undefined);
      return reply(requestTool({ value: 2, from: 'in', to: 'mm' }));
    }
    assert.deepEqual(input.toolResult, { name: 'convert_length', value: 2, from: 'in', to: 'mm', converted: 50.8 });
    return reply({ status: 'answered', answer: '模型长度是 50.8 毫米。' });
  } });
  assert.equal(result.status, 'answered');
  assert.equal(result.calls, 2);
  assert.equal(result.usage.total_tokens, 20);
  assert.deepEqual(result.agent.attempts, ['tool_completed', 'answered']);
});

test('Harness 阻止未知工具与无效参数，只允许一次输出纠正', async () => {
  const directives = [requestTool({}, 'search_knowledge_base'), requestTool({ value: 1, from: 'unknown', to: 'mm' })];
  const result = await runModelingAgent('Blender 里的长度如何换算？', { complete: async () => reply(directives.shift()) });
  assert.equal(result.status, 'invalid_output');
  assert.equal(result.calls, 2);
  assert.equal(result.agent.tool, null);
  assert.deepEqual(result.agent.attempts, ['invalid_tool', 'invalid_tool']);
});

test('Harness 将一次工具调用、有限重试和最终生成计入三次调用预算', async () => {
  let calls = 0;
  const result = await runModelingAgent('1 cm 的模型长度是多少 mm？', { complete: async () => {
    if (++calls === 1) throw Object.assign(new Error('temporary'), { upstreamStatus: 503 });
    return calls === 2 ? reply(requestTool({ value: 1, from: 'cm', to: 'mm' }))
      : reply({ status: 'answered', answer: '10 mm。' });
  } });
  assert.equal(result.status, 'answered');
  assert.equal(result.calls, 3);
  assert.deepEqual(result.agent.attempts, ['upstream_error', 'tool_completed', 'answered']);
});

test('Agent 追问缺少的条件，取消时不再继续其他步骤', async () => {
  const question = '我的 3D 打印件有问题，怎么修？';
  const result = await runModelingAgent(question, {
    complete: async () => reply({ status: 'clarify', answer: '用的是什么打印工艺？出现了什么现象？' }),
  });
  assert.equal(result.status, 'clarify');
  assert.equal(result.calls, 1);
  assert.equal(result.webSearch, undefined);
  const controller = new AbortController();
  await assert.rejects(runModelingAgent(question, { signal: controller.signal,
    complete: async () => {
      controller.abort();
      return reply({ status: 'answered', answer: '过期结果' });
    },
  }), { name: 'AbortError' });
});
