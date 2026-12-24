// 实验5 2.6 问答模块命令行入口：检索 → Prompt 组装 → 模型调用 → 回答（完整 RAG 链路）
// 用法：node scripts/qa-cli.js "你的问题"
// 依赖：edu-3d-backend/.env 中已填写 DEEPSEEK_API_KEY
// 输出：控制台打印链路各阶段摘要，完整上下文与结果保存 results/qa-cli.log
const fs = require('fs');
const path = require('path');
const { answerQuestion } = require('../src/services/qaService');

// 控制台显示折行：中文占2列、ASCII占1列，优先整句断行，避免超出窗口列宽二次折行
function dispWidth(s) {
  let w = 0;
  for (const ch of String(s)) w += ch.charCodeAt(0) > 255 ? 2 : 1;
  return w;
}
function wrapText(text, maxCols = 120) {
  const out = [];
  String(text)
    .split('\n')
    .forEach((line) => {
      while (dispWidth(line) > maxCols) {
        let cut = line.length;
        let w = 0;
        for (let i = 0; i < line.length; i += 1) {
          w += line.charCodeAt(i) > 255 ? 2 : 1;
          if (w > maxCols) {
            cut = i;
            break;
          }
        }
        for (let i = cut - 1; i > 0; i -= 1) {
          if (/[，。；、！？：]/.test(line[i])) {
            cut = i + 1;
            break;
          }
        }
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
      out.push(line);
    });
  return out.join('\n');
}

(async () => {
  const question = process.argv.slice(2).join(' ').trim();
  if (!question) {
    console.log('用法: node scripts/qa-cli.js "问题"');
    process.exit(1);
  }

  const r = await answerQuestion(question, { diagnostic: true });

  const lines = [];
  lines.push('========== 2.6 问答完整链路（检索→上下文→模型→回答） ==========');
  lines.push(`[提问] ${question}`);
  lines.push('');
  lines.push(`[1 检索] matched=${r.matched}  ${r.retrievalReason}`);
  r.scoredChunks.forEach((s) => {
    lines.push(`  ${s.id} | ${s.title} | ${s.source} | 得分${s.score} | 命中词[${s.hits.join(',')}]`);
  });
  lines.push('');
  const chunkNote = r.matched ? `${r.scoredChunks.length}条得分>0片段` : '无片段（资料不足处理）';
  lines.push(`[2 上下文] 已组装 system(任务要求+${chunkNote}) + user(问题)，共 ${r.context.length} 字`);
  lines.push(`  system 开头: ${r.context.slice(0, 60)}……`);
  lines.push('');
  lines.push(`[3 模型] status=${r.status} calls=${r.calls} issue=${r.trace.issue || '-'} refs=[${r.refs.join(', ') || '无'}]`);
  const usageNote = r.usage
    ? `prompt ${r.usage.prompt_tokens} + completion ${r.usage.completion_tokens} = ${r.usage.total_tokens} tokens`
    : '-';
  lines.push(`  用量: ${usageNote}`);
  lines.push('');
  lines.push(`[4 回答] ${r.answer}`);
  lines.push(`  资料不足处理: ${r.insufficient ? '是（回答含"资料不足"提示）' : '否'}  need_more=${r.needMore}`);
  lines.push(`  总耗时: ${r.ms} ms`);

  // 日志文件保存完整上下文（控制台只显示摘要，避免折行过多）
  const log = [...lines];
  const idx = log.findIndex((l) => l.startsWith('  system 开头'));
  log.splice(idx, 1, '  system 全文: ' + r.context);
  const file = path.join(__dirname, '..', 'results', 'qa-cli.log');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, log.join('\n') + '\n', 'utf8');

  console.log(lines.map((l) => (l.startsWith('[4 回答]') ? `[4 回答] ${wrapText(r.answer)}` : l)).join('\n'));
  console.log('');
  console.log(`[已保存] ${path.relative(path.join(__dirname, '..'), file)}`);
})().catch((err) => {
  console.error('');
  console.error(`[失败] ${err.message}`);
  process.exit(1);
});
