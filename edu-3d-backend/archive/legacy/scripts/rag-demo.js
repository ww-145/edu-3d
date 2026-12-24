// 实验5 2.4 关键词检索演示脚本（不依赖 API Key）
// 用法：
//   node scripts/rag-demo.js          全部演示输出写入 results/rag-demo.log 并打印
//   node scripts/rag-demo.js --part1  控制台打印分词演示 + 知识库内问题 1/2 的 Top-3 检索（截图用）
//   node scripts/rag-demo.js --part2  控制台打印知识库内问题 3 + 超范围问题资料不足场景（截图用）
const fs = require('fs');
const path = require('path');
const { search, tokenize, THRESHOLD } = require('../src/services/ragService');

const QUESTIONS = [
  { q: 'FDM和SLA打印方式有什么区别？', type: '知识库内（单片段）' },
  { q: '打印模型悬空的部分需要加支撑吗？', type: '知识库内（单片段）' },
  { q: 'three.js加载GLB模型并做渲染性能优化，步骤是什么？', type: '知识库内（多片段）' },
  { q: '推荐一款2000元预算的游戏显卡', type: '超范围（资料不足）' },
];

function renderSearch(idx) {
  const { q, type } = QUESTIONS[idx];
  const result = search(q);
  const lines = [];
  lines.push('');
  lines.push(`[问题${idx + 1}] ${q}（${type}）`);
  lines.push(`检索词(${tokenize(q).length}个): ${tokenize(q).join(', ')}`);
  if (!result.matched) {
    const best = result.scored[0] ? result.scored[0].score : 0;
    lines.push(`检索判定: 最高得分 ${best} < 阈值 ${THRESHOLD} → 资料不相关（matched=false）`);
    lines.push('上下文处理: 不注入任何片段，模板渲染为"本轮未检索到相关资料…按资料不足处理"');
    lines.push('预期行为: 模型按要求返回"资料不足"并提示补充，不得凭记忆编造');
    return lines;
  }
  lines.push(`排序依据: ${result.reason}，Top-3 展示如下：`);
  result.scored.forEach((s, i) => {
    const titleHits = s.titleHits.length ? s.titleHits.join(',') : '无';
    lines.push(`  ${i + 1}. ${s.id} | ${s.title} | ${s.source} | 得分${s.score} | 命中词[${s.hits.join(',')}] | 标题命中[${titleHits}]`);
  });
  lines.push(`采纳: 得分>0 的片段共 ${result.chunks.length} 条，写入上下文 {CHUNKS} 占位供模型参考`);
  return lines;
}

const part1Lines = [
  '========== 2.4 关键词检索演示（知识库 9 片段，Top-3） ==========',
  '',
  '[分词演示] 问题: FDM和SLA打印方式有什么区别？',
  `  分词结果: ${tokenize('FDM和SLA打印方式有什么区别？').join(', ')}`,
  '  说明: 英文/数字取整词 + 中文按二元词组(bigram)滑窗，无需分词库与向量嵌入，无外部依赖、结果可解释',
  ...renderSearch(0),
  ...renderSearch(1),
];

const part2Lines = [
  '========== 2.4 关键词检索演示（多片段 + 资料不足） ==========',
  ...renderSearch(2),
  ...renderSearch(3),
  '',
  '[说明] 检索不消耗 API Key；搜索后的片段渲染进 2.2 的 V2 模板，由模型调用得到最终回答（见 qa 完整链路）',
];

function run() {
  const mode = process.argv[2] || '';
  if (mode === '--part1') {
    const file = path.join(resultsDir, 'rag-demo-part1.log');
    fs.writeFileSync(file, part1Lines.join('\n') + '\n', 'utf8');
    console.log(part1Lines.join('\n'));
    console.log('');
    console.log(`[已保存] ${path.relative(path.join(__dirname, '..'), file)}`);
  } else if (mode === '--part2') {
    const file = path.join(resultsDir, 'rag-demo-part2.log');
    fs.writeFileSync(file, part2Lines.join('\n') + '\n', 'utf8');
    console.log(part2Lines.join('\n'));
    console.log('');
    console.log(`[已保存] ${path.relative(path.join(__dirname, '..'), file)}`);
  } else {
    const all = [...part1Lines, '', ...part2Lines];
    const file = path.join(resultsDir, 'rag-demo.log');
    fs.writeFileSync(file, all.join('\n') + '\n', 'utf8');
    console.log(all.join('\n'));
    console.log('');
    console.log('[说明] 可用 --part1 / --part2 分段输出（供截图）');
  }
}

const resultsDir = path.join(__dirname, '..', 'results');
fs.mkdirSync(resultsDir, { recursive: true });
run();