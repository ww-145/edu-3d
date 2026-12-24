// 实验5 2.2 Prompt 模板与上下文组织实验脚本（不依赖 API Key）
// 用法：
//   node scripts/prompt-test.js          全量输出写入 results/prompt-test.log
//   node scripts/prompt-test.js --tpl    控制台展示 V1/V2/V2c 三个模板原文（截图用）
//   node scripts/prompt-test.js --build  控制台展示 RAG 版组装出的完整实际输入（截图用）
//   node scripts/prompt-test.js --cmp    控制台展示 V1→V2 修改对比与 V2→V2c 精简对比（截图用）
const fs = require('fs');
const path = require('path');
const {
  TEMPLATE_V1,
  TEMPLATE_V2,
  TEMPLATE_V2C,
  buildMessages,
} = require('../src/services/promptService');
const { loadChunks } = require('../src/services/knowledgeService');

const resultsDir = path.join(__dirname, '..', 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const SAMPLE_QUESTION = 'FDM和SLA打印方式有什么区别？';
// 取知识库中真实片段作演示（首条含 FDM 的片段）
const demoChunk = loadChunks().find((c) => c.text.includes('FDM')) || loadChunks()[0];
const SAMPLE_CHUNKS = [demoChunk];

const c1 = TEMPLATE_V1.length;
const c2 = TEMPLATE_V2.length;
const c3 = TEMPLATE_V2C.length;

// 控制台显示折行：按显示列宽折行（中文占2列、ASCII占1列），优先整句断行。
// 配合启动命令 "mode con cols=140" 使用，保证每行不超窗口列宽、不产生二次折行。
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

function tplSection() {
  const lines = [];
  lines.push('========== 2.2 Prompt 模板（三段版本） ==========');
  lines.push('');
  lines.push(`----- 【模板 V1 · 初版：直接调用】(${c1} 字) -----`);
  lines.push(wrapText(TEMPLATE_V1));
  lines.push('');
  lines.push(`----- 【模板 V2 · RAG 版】(${c2} 字，含 {CHUNKS} 占位) -----`);
  lines.push(wrapText(TEMPLATE_V2));
  lines.push('');
  lines.push(`----- 【模板 V2c · 精简版】(${c3} 字) -----`);
  lines.push(wrapText(TEMPLATE_V2C));
  lines.push('');
  lines.push('[说明] V1 无资料、凭模型记忆回答；V2 增加检索资料占位与 refs 引用要求；V2c 精简强调词与重复说明、要求不变');
  return lines;
}

function buildSection() {
  const messages = buildMessages({ question: SAMPLE_QUESTION, chunks: SAMPLE_CHUNKS, version: 'v2' });
  const lines = [];
  lines.push('========== 2.2 组装出的完整实际输入（真正发给模型的 messages） ==========');
  lines.push('');
  lines.push('[结构说明] 任务要求放在 system 消息中，用户问题单独作为 user 消息（任务与问题分离）；多轮历史向中间追加');
  lines.push(`[片段渲染] ${SAMPLE_CHUNKS.length} 条检索片段由 renderChunks 渲染后替换 {CHUNKS} 占位`);
  lines.push('');
  lines.push('----- message[0] role=system -----');
  lines.push(wrapText(messages[0].content));
  lines.push('');
  lines.push('----- message[1] role=user -----');
  lines.push(messages[1].content);
  lines.push('');
  lines.push('[对比] V1 版把问题直接拼接在提示词末尾（任务与问题混为一体），V2 版二者分离，便于区分与扩展多轮会话');
  return lines;
}

function cmpSection() {
  const lines = [];
  lines.push('========== 2.2 模板修改对比 ==========');
  lines.push('');
  lines.push('【V1 → V2 修改原因】');
  lines.push('  直接调用时模型凭自身记忆回答，无法溯源课程知识库，可能与本课程内容不一致或凭空编造');
  lines.push('【V1 → V2 修改内容】');
  lines.push('  1) 增加【检索资料】占位 {CHUNKS}：要求回答必须依据资料、不得编造资料中没有的内容');
  lines.push('  2) 输出格式增加 refs 字段：列出回答实际依据的片段编号，实现回答可溯源');
  lines.push('  3) 资料不足时明确要求回答"资料不足"并追问，禁止凭记忆作答');
  lines.push(`【长度对比】V1 ${c1} 字 → V2 ${c2} 字（增加 ${c2 - c1} 字）`);
  lines.push('');
  lines.push('【V2 → V2c 精简内容】');
  lines.push('  1) 删除"请务必""请严格"等无信息量强调词');
  lines.push('  2) 删除重复的字段解释与"不要输出任何多余内容"等冗余说明');
  lines.push(`【长度对比】V2 ${c2} 字 → V2c ${c3} 字（减少 ${c2 - c3} 字，结构与要求不变）`);
  return lines;
}

const sections = { tpl: tplSection(), build: buildSection(), cmp: cmpSection() };

function save(name, lines) {
  const file = path.join(resultsDir, `prompt-test-${name}.log`);
  fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return file;
}

const mode = process.argv[2] || '';
if (mode === '--tpl' || mode === '--build' || mode === '--cmp') {
  const name = mode.slice(2);
  const lines = sections[name];
  console.log(lines.join('\n'));
  const file = save(name, lines);
  console.log('');
  console.log(`[已保存] ${path.relative(path.join(__dirname, '..'), file)}`);
} else {
  const all = [...sections.tpl, '', '', ...sections.build, '', '', ...sections.cmp];
  const file = path.join(resultsDir, 'prompt-test.log');
  fs.writeFileSync(file, all.join('\n') + '\n', 'utf8');
  console.log(`2.2 全量输出已保存到 results\\prompt-test.log（共 ${all.length} 行）`);
  console.log('可用 --tpl / --build / --cmp 分段输出（供截图）');
}