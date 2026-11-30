// 实验6 2.3/2.6 Agent 演示脚本：3 组任务，展示"模型自主决定工具调用→循环→最终回答"
const fs = require('fs');
const path = require('path');
const { runAgent } = require('../src/services/agentHarness');

// 日志：仅输出到 stdout，由 shell 重定向到文件
function log(msg) {
  const line = typeof msg === 'string' ? msg : JSON.stringify(msg, null, 2);
  console.log(line);
}

function divider(title) {
  const line = `\n========== ${title} ==========`;
  log(line);
}

async function runDemo() {
  log('===== 实验6 Agent 演示（3组任务） =====');
  log(`模型: deepseek-chat | 最大步数: 5 | 单步超时: 60s | 总时限: 180s`);
  log(`工具白名单: search_knowledge_base, get_knowledge_stats, query_model_library`);
  log('');

  // ---- 任务1：正常完成（知识库检索） ----
  divider('任务1：正常完成 - 单工具调用（知识库检索）');
  const t1 = 'FDM打印和SLA打印在成型原理上有什么区别？请帮我从知识库中查找相关资料并回答。';
  log(`[输入] ${t1}\n`);
  const r1 = await runAgent(t1);
  log(`[任务ID] ${r1.taskId}`);
  log(`[最终状态] ${r1.log.status}`);
  log(`[总步数/总耗时] ${r1.log.totalSteps} 步 / ${r1.log.totalMs}ms`);
  if (r1.finalAnswer) {
    log(`[回答] ${r1.finalAnswer.answer.slice(0, 400)}`);
    log(`[摘要] ${r1.finalAnswer.summary}`);
  }
  log(`[步骤详情]`);
  for (const s of r1.log.steps) {
    log(`  步骤${s.step} [${s.type}] tool=${s.tool} args=${JSON.stringify(s.args)} ms=${s.ms} error=${s.error || '-'}`);
  }
  log('');

  // ---- 任务2：正常完成（多工具组合） ----
  divider('任务2：正常完成 - 多工具组合（知识库统计 → 回答）');
  const t2 = '当前3D教学知识库有多少个文件、多少个片段？总字符数是多少？请调用工具查询后告诉我统计结果。';
  log(`[输入] ${t2}\n`);
  const r2 = await runAgent(t2);
  log(`[任务ID] ${r2.taskId}`);
  log(`[最终状态] ${r2.log.status}`);
  log(`[总步数/总耗时] ${r2.log.totalSteps} 步 / ${r2.log.totalMs}ms`);
  if (r2.finalAnswer) {
    log(`[回答] ${r2.finalAnswer.answer.slice(0, 500)}`);
    log(`[摘要] ${r2.finalAnswer.summary}`);
  }
  log(`[步骤详情]`);
  for (const s of r2.log.steps) {
    log(`  步骤${s.step} [${s.type}] tool=${s.tool} args=${JSON.stringify(s.args)} ms=${s.ms}`);
  }
  log('');

  // ---- 任务3：工具失败恢复（故意用错误参数，Agent 应自行修正） ----
  divider('任务3：工具失败恢复 - 错误参数 → Agent 修正后重试');
  const t3 = '帮我查一下模型库中 subject 为 "music" 的模型。注意：如果查询出错，请换用其他方式或直接告诉我结果。';
  log(`[输入] ${t3}\n`);
  const r3 = await runAgent(t3);
  log(`[任务ID] ${r3.taskId}`);
  log(`[最终状态] ${r3.log.status}`);
  log(`[总步数/总耗时] ${r3.log.totalSteps} 步 / ${r3.log.totalMs}ms`);
  if (r3.finalAnswer) {
    log(`[回答] ${r3.finalAnswer.answer.slice(0, 400)}`);
    log(`[摘要] ${r3.finalAnswer.summary}`);
  }
  log(`[步骤详情]`);
  for (const s of r3.log.steps) {
    log(`  步骤${s.step} [${s.type}] tool=${s.tool} args=${JSON.stringify(s.args)} ms=${s.ms} error=${s.error || '-'}`);
  }

  divider('演示完成');
}

runDemo().catch((e) => {
  log(`FATAL: ${e.message}`);
  console.error(e);
});