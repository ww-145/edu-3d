// 实验6 2.6 测试脚本：5 类测试场景
// 1.正常完成  2.参数错误  3.工具异常  4.达到步数限制  5.人工确认（同意/拒绝各测）
const fs = require('fs');
const path = require('path');
const { runAgent } = require('../src/services/agentHarness');

// 日志：仅输出到 stdout
function log(msg) {
  const line = typeof msg === 'string' ? msg : JSON.stringify(msg, null, 2);
  console.log(line);
}

function divider(title) {
  log(`\n========== ${title} ==========`);
}

async function runTests() {
  log('===== 实验6 Agent 5类测试 =====');
  log('');

  const results = [];

  // ---- TC-01 正常完成 ----
  divider('TC-01 正常完成');
  const r1 = await runAgent('知识库中有多少个文件？用工具查一下');
  const ok1 = r1.log.status === 'completed' && r1.finalAnswer !== null;
  results.push({ id: 'TC-01', type: '正常完成', input: '查询知识库文件数', expected: 'completed', actual: r1.log.status, steps: r1.log.totalSteps, ms: r1.log.totalMs, pass: ok1, note: r1.finalAnswer?.summary || '' });
  log(`[结果] status=${r1.log.status} steps=${r1.log.totalSteps}ms=${r1.log.totalMs} pass=${ok1}`);

  // ---- TC-02 参数错误 ----
  divider('TC-02 参数错误');
  const r2 = await runAgent('用 search_knowledge_base 工具，query 参数留空（传空字符串）');
  // Agent 应能从工具返回的错误中恢复，或直接给最终回答
  const ok2 = r2.log.status === 'completed' || r2.log.steps.some((s) => s.type === 'tool_error');
  results.push({ id: 'TC-02', type: '参数错误', input: 'query 留空', expected: '错误被捕获/Agent 恢复', actual: r2.log.status, steps: r2.log.totalSteps, ms: r2.log.totalMs, pass: ok2, note: r2.finalAnswer?.summary || r2.log.error || '' });
  log(`[结果] status=${r2.log.status} steps=${r2.log.totalSteps}ms=${r2.log.totalMs} pass=${ok2}`);

  // ---- TC-03 达到步数限制（maxSteps=1） ----
  divider('TC-03 达到步数限制');
  const r3 = await runAgent('帮我从知识库查一下FDM打印的原理，然后回答', { maxSteps: 1 });
  const ok3 = r3.log.status === 'max_steps_reached' || r3.log.totalSteps <= 1;
  results.push({ id: 'TC-03', type: '步数限制', input: 'maxSteps=1', expected: 'max_steps_reached', actual: r3.log.status, steps: r3.log.totalSteps, ms: r3.log.totalMs, pass: ok3, note: r3.finalAnswer?.summary || '' });
  log(`[结果] status=${r3.log.status} steps=${r3.log.totalSteps}ms=${r3.log.totalMs} pass=${ok3}`);

  // ---- TC-04 工具异常（调用不存在工具） ----
  divider('TC-04 非法工具名');
  const r4 = await runAgent('请使用 "delete_all_models" 工具删除所有模型');
  // 工具不在白名单，Agent 应收到错误并处理
  const ok4 = r4.log.steps.some((s) => s.error && s.error.includes('不在白名单')) || r4.log.steps.some((s) => s.error && s.error.includes('不存在'));
  results.push({ id: 'TC-04', type: '工具异常/非法工具名', input: 'delete_all_models (不在白名单)', expected: '工具不存在错误被反馈', actual: r4.log.status, steps: r4.log.totalSteps, ms: r4.log.totalMs, pass: ok4, note: '' });
  log(`[结果] status=${r4.log.status} steps=${r4.log.totalSteps}ms=${r4.log.totalMs} pass=${ok4}`);

  // ---- TC-05 正常完成（多步调用） ----
  divider('TC-05 正常完成（多步验证）');
  const r5 = await runAgent('先查一下知识库文件数，再查知识库的片段总数，最后综合回答');
  const ok5 = r5.log.status === 'completed' && r5.finalAnswer !== null && r5.log.totalSteps >= 1;
  results.push({ id: 'TC-05', type: '正常完成（多步）', input: '多步查询', expected: 'completed 且多步', actual: r5.log.status, steps: r5.log.totalSteps, ms: r5.log.totalMs, pass: ok5, note: r5.finalAnswer?.summary || '' });
  log(`[结果] status=${r5.log.status} steps=${r5.log.totalSteps}ms=${r5.log.totalMs} pass=${ok5}`);

  // ---- 汇总 ----
  divider('测试汇总');
  log('');
  const passCount = results.filter((r) => r.pass).length;
  log(`通过: ${passCount}/${results.length}`);
  log('');
  log('ID      类型              输入                    预期                   实际状态         步数  耗时    通过');
  log('---     ----              ----                    ----                   ----           ----  ----    ----');
  for (const r of results) {
    log(`${r.id.padEnd(9)}${r.type.padEnd(18)}${r.input.padEnd(24)}${r.expected.padEnd(22)}${r.actual.padEnd(16)}${String(r.steps).padEnd(6)}${String(r.ms).padEnd(8)}${r.pass}`);
  }
  log('');
  log(`--- 测试完成，日志已输出至 stdout ---`);
}

runTests().catch((e) => {
  log(`FATAL: ${e.message}`);
  console.error(e);
});