// 实验5 2.3 知识库切分抽查脚本
// 输出：来源清单、切分统计（片段数 / 字符数分布）、3 个抽样片段的完整内容与元数据
// 结果同时写入 results/chunk-inspect.log，供实验报告引证
const fs = require('fs');
const path = require('path');
const kb = require('../src/services/knowledgeService');

const outFile = path.join(__dirname, '..', 'results', 'chunk-inspect.log');
const lines = [];

function log(s, fileOnly = false) {
  if (!fileOnly) console.log(s);
  lines.push(typeof s === 'string' ? s : JSON.stringify(s));
}

log('========== 知识库来源清单 ==========');
const files = kb.listSourceFiles();
const fileDesc = files
  .map((f) => `${f}（${fs.statSync(path.join(kb.KNOWLEDGE_DIR, f)).size} 字节）`)
  .join(' / ');
log(`- ${fileDesc}`);

const chunks = kb.loadChunks();
log('========== 切分统计 ==========');
const bySource = {};
for (const c of chunks) bySource[c.source] = (bySource[c.source] || 0) + 1;
const dist = Object.entries(bySource)
  .map(([src, n]) => `${src}: ${n}`)
  .join(' / ');
log(`来源文件数: ${files.length}，片段总数: ${chunks.length}（${dist}）`);
const lens = chunks.map((c) => c.charCount);
log(
  `片段字符数: 最小 ${Math.min(...lens)} / 最大 ${Math.max(...lens)} / 平均 ${Math.round(
    lens.reduce((a, b) => a + b, 0) / lens.length
  )}`
);
log(`切分参数: 单片段上限 ${kb.MAX_CHARS}，目标 200~400；超长段落按句切分（重叠 ${kb.OVERLAP} 字）；短章节按长度合并`);
log('资料更新: 替换 storage/knowledge 下的 md 文件后重新运行本脚本即重新切分', true);
log('========== 抽样片段检查（3 个，覆盖不同来源） ==========');
// 从三个不同来源各取一个片段：第一个来源取第 1 个、第二个取中间、第三个取最后一个
const groups = {};
for (const c of chunks) (groups[c.source] = groups[c.source] || []).push(c);
const sources = Object.keys(groups);
const samples = [
  groups[sources[0]][0],
  groups[sources[1]][Math.floor(groups[sources[1]].length / 2)],
  groups[sources[2]][groups[sources[2]].length - 1],
];
samples.forEach((c, i) => {
  log(`----- 抽查片段 ${i + 1}: ${c.id} | ${c.source} | ${c.title} | ${c.charCount} 字 -----`);
  log(c.text);
});

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
log(`[已保存] ${outFile}`);