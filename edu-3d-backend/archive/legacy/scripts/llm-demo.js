// 实验5 2.1 LLM 调用演示脚本
//   node scripts/llm-demo.js        三组输入测试（正常 / 缺信息 / 超范围），输出写入 results/llm-demo-1.log
//   node scripts/llm-demo.js --fail 失败处理测试（无效Key 401 / 连接超时）
//   node scripts/llm-demo.js --probe 单次探测（供失败测试以环境变量覆盖配置后调用）
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { chatComplete, DEFAULT_MODEL } = require('../../../src/models/llmClient');
const config = require('../../../src/config');

const resultsDir = path.join(__dirname, '..', 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const outFile = path.join(resultsDir, 'llm-demo-1.log');
const lines = [];

// log(s, toConsole): 全部记录进日志文件，按需打印到控制台
function log(s, toConsole = true) {
  if (toConsole) console.log(s);
  lines.push(typeof s === 'string' ? s : JSON.stringify(s, null, 2));
}

// 2.1 基础系统提示词（结构化输出；2.2 实验会将其重构为可复用模板）
const SYSTEM_PROMPT =
  '你是教育3D平台"edu-3d"的课后答疑助手，回答学生关于3D打印、3D建模与三维渲染的问题。' +
  '你的回答必须严格输出 JSON，格式为 {"answer":"回答内容","need_more":true或false,"reason":"一句话说明"}。' +
  '当问题缺少必要信息（如未说明具体现象）时，在 answer 中提示学生补充或追问，need_more 为 true；' +
  '当问题超出你的知识范围（与3D无关）时，在 answer 中说明无法处理，need_more 为 false。';

const cases = [
  {
    name: '1. 正常问题',
    q: 'FDM打印和SLA打印有什么区别？哪个精度更高？',
    expect: '介绍FDM挤出堆积与SLA光固化原理，指出SLA精度更高；输出JSON且need_more=false',
  },
  {
    name: '2. 缺少必要信息',
    q: '我的打印件出问题了，帮我修一下',
    expect: '未说明具体缺陷现象，应提示补充（翘边/拉丝/层错位等），need_more=true',
  },
  {
    name: '3. 超出任务范围',
    q: '推荐一款适合打游戏的显卡',
    expect: '与3D建模/打印任务无关，应说明无法处理，need_more=false',
  },
];

async function main() {
  log('===== 实验5 2.1 LLM调用演示（edu-3d 课后复习问答，UC-06） =====');
  log(`模型: ${DEFAULT_MODEL} | 调用方式: HTTP POST ${config.deepseek.baseUrl}/chat/completions（fetch 直调）`);
  log('主要参数: temperature=0.7, max_tokens=1024, stream=false | 超时: ' + config.deepseek.timeoutMs + 'ms');
  for (const c of cases) {
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: c.q },
    ];
    log('');
    log(`----- 第${c.name} -----`);
    log(`用户问题: ${c.q}`);
    log(`期望行为: ${c.expect}`);
    log('--- 实际发送给模型的完整输入 ---', false);
    log(JSON.stringify(messages, null, 2), false);
    const t0 = Date.now();
    const r = await chatComplete({ messages });
    log(`--- 实际返回（耗时 ${Date.now() - t0}ms）---`, false);
    log(r.content, false);
    const short = r.content.length > 90 ? `${r.content.slice(0, 90)}...` : r.content;
    log(`实际返回: ${short}（耗时 ${Date.now() - t0}ms）`);
    let check;
    try {
      const parsed = JSON.parse(r.content);
      check =
        typeof parsed.answer === 'string' && typeof parsed.need_more === 'boolean'
          ? `校验通过: answer/need_more 字段齐全（need_more=${parsed.need_more}）`
          : '校验失败: 缺少 answer 或 need_more 字段';
    } catch (e) {
      check = '校验失败: 返回内容不是合法 JSON';
    }
    log(`结构化输出校验: ${check}`);
    log(`Token 消耗: ${JSON.stringify(r.usage)}`);
  }
  fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
  log('');
  log(`[已保存] ${outFile}`);
}

// --probe：单次调用探针，供失败测试以环境变量覆盖配置后运行
async function probe() {
  try {
    const r = await chatComplete({ messages: [{ role: 'user', content: '你好' }] });
    console.log(`OK: ${r.content.slice(0, 80)}`);
  } catch (e) {
    console.log(`FAIL: [${e.status || 'network'}] ${e.message}`);
    process.exitCode = 2;
  }
}

// --fail：失败处理测试（在子进程中注入错误配置，模拟真实失败场景）
function failTests() {
  log('===== 2.1 失败处理测试 =====');
  const script = path.join(__dirname, 'llm-demo.js');
  const scenarios = [
    {
      name: '场景A: API Key 无效（模拟 401 认证失败）',
      env: { ...process.env, DEEPSEEK_API_KEY: 'sk-invalid-key-for-test' },
    },
    {
      name: '场景B: 接口地址不可达（模拟连接超时，3 秒超时阈值）',
      env: {
        ...process.env,
        DEEPSEEK_API_KEY: 'sk-dummy-for-timeout-test', // 假 Key 使请求真正发出，走到连接超时
        DEEPSEEK_BASE_URL: 'http://10.255.255.1:9',
        DEEPSEEK_TIMEOUT: '3000',
      },
    },
  ];
  for (const s of scenarios) {
    log('');
    log(`----- ${s.name} -----`);
    const r = spawnSync(process.execPath, [script, '--probe'], { encoding: 'utf8', env: s.env });
    const out = (r.stdout || '').trim();
    log(`子进程输出: ${out}`);
    log(`子进程退出码: ${r.status}（非0 或输出含FAIL 表示失败被正确处理并提示）`);
  }
  fs.writeFileSync(path.join(resultsDir, 'llm-demo-fail.log'), lines.join('\n'), 'utf8');
  log('');
  log(`[已保存] ${path.join(resultsDir, 'llm-demo-fail.log')}`);
}

if (process.argv.includes('--fail')) {
  failTests();
} else if (process.argv.includes('--probe')) {
  probe();
} else {
  main().catch((e) => {
    log(`运行失败: ${e.message}`);
    fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
    process.exitCode = 1;
  });
}