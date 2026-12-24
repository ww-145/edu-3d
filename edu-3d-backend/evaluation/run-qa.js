const fs = require('node:fs/promises');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { runBaseline, searchExperiment7 } = require('./qa-baseline');
const qa = require('../src/config/qa');
const cases = require('./qa-cases.json');

async function main() {
  const [version, output] = process.argv.slice(2);
  if (!['baseline', 'revised'].includes(version) || !output) {
    throw new Error('用法：node evaluation/run-qa.js baseline|revised 输出文件.jsonl');
  }
  const run = version === 'baseline' ? runBaseline : require('../archive/legacy/src/services/qaService').answerQuestion;
  await fs.mkdir(path.dirname(output), { recursive: true });
  const file = await fs.open(output, 'ax');
  try {
    const startedAt = new Date().toISOString();
    await file.appendFile(JSON.stringify({
      record: 'settings', version, startedAt, model: qa.model,
      prompt: version === 'baseline' ? 'v2' : 'v3',
      temperature: qa.temperature, maxTokens: qa.maxTokens, timeoutMs: qa.timeoutMs,
      thinking: qa.thinking, retrieval: qa.retrieval,
    }) + '\n');
    for (const test of cases) {
      const start = performance.now();
      const { context, ...result } = await run(test.question, { diagnostic: true, retrieve: searchExperiment7 });
      const row = { ...test, elapsedMs: Math.round(performance.now() - start), ...result };
      await file.appendFile(JSON.stringify(row) + '\n');
      console.log(`${row.id} ${row.status} ${row.elapsedMs}ms calls=${row.calls} tokens=${row.usage?.total_tokens ?? '-'}`);
    }
  } finally {
    await file.close();
  }
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; });
