// 展示知识库 Markdown 文件内容（node 直接输出控制台中文无乱码，供截图与验收）
// 用法：node scripts/kb-show.js                   列出 3 个知识文件的章节标题
//       node scripts/kb-show.js <文件名.md>        打印该文件全文
const fs = require('fs');
const path = require('path');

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

const dir = path.join(__dirname, '..', 'storage', 'knowledge');
const target = process.argv[2];
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();

if (!target) {
  console.log('========== 知识库文件清单（storage/knowledge） ==========');
  files.forEach((f) => {
    const content = fs.readFileSync(path.join(dir, f), 'utf8');
    console.log(`· ${f}（${Buffer.byteLength(content, 'utf8')} 字节）:`);
    content
      .split('\n')
      .filter((l) => /^#{1,2}\s/.test(l))
      .forEach((t) => console.log(`    - ${t.replace(/^#+\s*/, '')}`));
  });
  console.log('');
  console.log('用法: node scripts/kb-show.js 3d-printing-basics.md  查看单文件全文');
} else {
  const file = path.join(dir, target);
  if (!fs.existsSync(file)) {
    console.log(`[失败] 文件不存在: ${target}（可用文件: ${files.join(', ')}）`);
    process.exit(1);
  }
  console.log(`========== 知识库文件: ${target} ==========`);
  const wrapped = wrapText(fs.readFileSync(file, 'utf8')).split('\n');
  // 截屏窗口约 55 行可见，最多显示 44 行，其余从略（全文见文件本体）
  const MAX_LINES = 44;
  wrapped.slice(0, MAX_LINES).forEach((l) => console.log(l));
  const rest = wrapped.length - MAX_LINES;
  if (rest > 0) {
    console.log(`[从略] 后续 ${rest} 行未显示，全文见 storage/knowledge/${target}`);
  }
  console.log('');
  console.log('[说明] 以上为知识库原始 Markdown 文件，经 knowledgeService 切分后用于 RAG 检索');
}