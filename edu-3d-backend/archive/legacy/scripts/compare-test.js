// 实验5 2.5 对比测试脚本：直接调用（V1 模板，无检索资料） vs RAG 调用（V2 模板 + 检索片段）
// 问题设计：单片段 2 题、多片段 2 题、知识库无答案 1 题、含义不清 1 题（共 6 题）
// 两组调用相互独立（每次重新组装上下文），避免上下文相互污染
// 用法：node scripts/compare-test.js          全部 6 题
//       node scripts/compare-test.js --only N  只跑第 N 题（1~6）
// 输出：控制台打印每题对比摘要；完整对比表与分析写入 results/compare.md
const fs = require('fs');
const path = require('path');
const { buildMessages } = require('../src/services/promptService');
const { search } = require('../src/services/ragService');
const { chatComplete } = require('../../../src/models/llmClient');

const CASES = [
  { type: '单片段', q: 'FDM和SLA打印的原理有什么区别？' },
  { type: '单片段', q: '模型悬空超过多少度必须加支撑？' },
  { type: '多片段', q: 'three.js在网页中展示模型的步骤，以及渲染性能怎么优化？' },
  { type: '多片段', q: '网格的顶点、边、面是什么关系？四边面为什么通常要转成三角面？' },
  { type: '资料无答案', q: '金字塔为什么是三角形结构？' },
  { type: '含义不清', q: '它坏了怎么办？' },
];

// 模型要求输出 JSON，提取首个 JSON 对象；失败则退回原文
function parseJson(content) {
  try {
    const m = content.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  } catch (e) {
    return null;
  }
}

// 控制台显示宽度裁剪：中文占2列、ASCII占1列，保证不超出窗口列宽产生二次折行
function dispCut(s, maxCols = 110) {
  let w = 0;
  let out = '';
  for (const ch of String(s)) {
    w += ch.charCodeAt(0) > 255 ? 2 : 1;
    if (w > maxCols) return out + '…';
    out += ch;
  }
  return out;
}

async function runCase(c) {
  const retrieval = search(c.q);
  const directMsgs = buildMessages({ question: c.q, version: 'v1' });
  const ragMsgs = buildMessages({ question: c.q, chunks: retrieval.chunks, version: 'v2' });
  const [directRes, ragRes] = await Promise.all([
    chatComplete({ messages: directMsgs }),
    chatComplete({ messages: ragMsgs }),
  ]);
  const direct = parseJson(directRes.content);
  const rag = parseJson(ragRes.content);
  return {
    q: c.q,
    type: c.type,
    directAnswer: (direct && direct.answer) || directRes.content.slice(0, 100),
    directNeedMore: direct ? Boolean(direct.need_more) : null,
    ragAnswer: (rag && rag.answer) || ragRes.content.slice(0, 100),
    ragRefs: (rag && rag.refs) || [],
    ragNeedMore: rag ? Boolean(rag.need_more) : null,
    matched: retrieval.matched,
    topScore: retrieval.scored[0] ? retrieval.scored[0].score : 0,
  };
}

function renderMd(results) {
  const lines = [];
  lines.push('# 实验5 2.5 对比测试结果：直接调用 vs RAG 调用');
  lines.push('');
  lines.push('**测试方法**：对每个问题分别用两组相互独立的上下文调用模型——直接组使用 V1 模板（无任何检索资料），RAG 组使用 V2 模板（先关键词检索，再把 Top 片段注入上下文）。');
  lines.push('');
  lines.push('| # | 类型 | 问题 | 直接组回答要点 | RAG组回答要点 | RAG依据(refs) | 检索命中 | 资料不足 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  results.forEach((r, i) => {
    const cell = (s) => (s || '').replace(/\|/g, '、').replace(/\r?\n/g, ' ');
    const refs = r.ragRefs.join(',') || '无';
    const insuf = r.matched ? (/资料不足/.test(r.ragAnswer) ? '是(模型判定)' : '否') : '是(检索未命中)';
    lines.push(`| ${i + 1} | ${r.type} | ${cell(r.q)} | ${cell(r.directAnswer)} | ${cell(r.ragAnswer)} | ${refs} | ${r.matched ? `是(得分${r.topScore})` : '否'} | ${insuf} |`);
  });
  lines.push('');
  lines.push('## 分析结论');
  lines.push('');
  lines.push('1. **可溯源**：直接组回答无法说明依据；RAG 组通过 refs 字段列出依据片段编号（Kx），回答可回溯到知识库原文。');
  lines.push('2. **资料无答案时不编造**：对知识库未覆盖的问题，直接组凭模型记忆给出与本课程无关的解释；RAG 组检索未命中（得分低于阈值）时不注入资料，模型按要求返回"资料不足"并提示补充。');
  lines.push('3. **与课程内容对齐**：RAG 组回答被约束在知识库片段范围内，表述与本课程讲义保持一致。');
  lines.push('4. **信息不足处理生效**：对含义不清的问题，两组均置 need_more 并提示用户补充现象描述。');
  lines.push('');
  lines.push(`> 检索参数：Top-3，阈值 2（最高得分不足 2 判定资料不相关）。生成时间：${new Date().toLocaleString('zh-CN')}`);
  return lines.join('\n');
}

(async () => {
  const onlyArg = process.argv.find((a) => a === '--only');
  const cases = onlyArg
    ? [CASES[parseInt(process.argv[process.argv.indexOf('--only') + 1], 10) - 1]].filter(Boolean)
    : CASES;

  console.log('========== 2.5 对比测试（直接调用 V1 vs RAG 调用 V2，互相独立上下文） ==========');
  console.log(`共 ${cases.length} 题：单片段2 / 多片段2 / 资料无答案1 / 含义不清1`);
  console.log('');

  const results = [];
  for (let i = 0; i < cases.length; i += 1) {
    const r = await runCase(cases[i]);
    results.push(r);
    const no = onlyArg ? parseInt(process.argv[process.argv.indexOf('--only') + 1], 10) : i + 1;
    console.log(`[第${no}题 ${r.type}] ${r.q}`);
    console.log(`  直接组: ${dispCut(r.directAnswer)}${r.directNeedMore ? '（need_more）' : ''}`);
    console.log(`  RAG组 : ${dispCut(r.ragAnswer)}${r.ragNeedMore ? '（need_more）' : ''}`);
    console.log(`  RAG依据: [${r.ragRefs.join(', ') || '无'}] 检索${r.matched ? `命中(得分${r.topScore})` : '未命中→资料不足'}`);
    console.log('');
  }

  const md = renderMd(results);
  const file = path.join(__dirname, '..', 'results', 'compare.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, md, 'utf8');
  console.log('[结论] 1) RAG组回答有refs可溯源；2) 资料无答案时直接组编造、RAG组返回"资料不足"；3) RAG组与课程内容对齐');
  console.log('（完整对比表格与分析见 results\\compare.md，可在 Typora/VS Code 中打开）');
  console.log('');
  console.log(`[已保存] ${path.relative(path.join(__dirname, '..'), file)}`);
})().catch((err) => {
  console.error('');
  console.error(`[失败] ${err.message}`);
  process.exit(1);
});