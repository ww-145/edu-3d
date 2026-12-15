const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const backend = path.resolve(__dirname, '../..');
const repo = path.dirname(backend);
const baseline = 'd712a54d7da5502bb0fd48cc0f80cb7fa5b01838';
const cases = require('./cases.json');
const outputDir = path.resolve(process.argv[2] || path.join(__dirname, 'results'));
const savedVersions = process.argv[3] && path.resolve(process.argv[3]);
const repeated = ['N01', 'S01', 'F01', 'F03', 'F04'];
const roundChanges = {
  R1: ['src/services/courseRetrieval.js', 'src/services/courseDocuments.js', 'src/services/promptService.js'],
  R2: ['src/models/llmClient.js', 'src/services/qaService.js'],
};
const timeoutMs = 250;
const keys = ['base', 'R1', 'R2'];
let stopping = false;
process.once('SIGINT', () => { stopping = true; });

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const write = (file, data) => fs.writeFileSync(path.join(outputDir, file), JSON.stringify(data, null, 2) + '\n');

function createFixture() {
  let active;
  const server = http.createServer(async (req, res) => {
    const started = performance.now();
    const context = active;
    try {
      if (req.method !== 'POST' || req.url !== '/chat/completions' || !context) {
        return res.writeHead(404).end();
      }
      const body = [];
      for await (const piece of req) body.push(piece);
      const parsed = JSON.parse(Buffer.concat(body));
      const block = parsed.messages[0].content.split('资料（JSON）\n')[1].split('\n只输出一个 JSON 对象')[0];
      const chunks = JSON.parse(block);
      const { item } = context;
      const call = {
        attempt: context.calls.length + 1,
        sources: chunks.map(({ id, source }) => ({ id, source })),
        received: parsed.messages.at(-1).content,
      };
      context.calls.push(call);
      const prefix = item.precondition;
      const status = ({
        always_503: 503,
        auth_401: 401,
        limit_429: 429,
        bad_request_400: 400,
        once_502: call.attempt === 1 ? 502 : 200,
        once_503: call.attempt === 1 ? 503 : 200,
      })[prefix] || 200;
      const evidence = chunks.find(({ source }) => source === item.expected.source) || chunks[0];
      const reply = item.fixtureAnswer || evidence?.text?.slice(0, 120) || '测试回答';
      const response = prefix === 'clarify'
        ? { status: 'clarify', answer: reply, refs: [] }
        : { status: 'answered', answer: reply, refs: [prefix === 'bad_ref' ? 'UNKNOWN' : evidence?.id] };
      const content = prefix === 'bad_json' ? 'format error }' : JSON.stringify(response);
      const usage = {
        prompt_tokens: Math.ceil(Buffer.byteLength(JSON.stringify(parsed.messages), 'utf8') / 4),
        completion_tokens: Math.ceil(Buffer.byteLength(content, 'utf8') / 4),
      };
      usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;
      const result = status === 200 ? {
        model: 'edu3d-local-fixture',
        choices: [{ finish_reason: prefix === 'truncated' ? 'length' : 'stop', message: { content } }],
        usage,
      } : { error: { message: `Fixture HTTP ${status}` } };
      const timer = setTimeout(() => {
        call.http = status;
        call.elapsedMs = Math.round(performance.now() - started);
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
      }, prefix === 'timeout' ? timeoutMs * 2 : 12);
      res.once('close', () => {
        clearTimeout(timer);
        if (!res.writableEnded) {
          call.http = 'aborted';
          call.elapsedMs = Math.round(performance.now() - started);
        }
      });
    } catch {
      if (!res.headersSent) res.writeHead(500).end();
    }
  });
  return {
    listen: () => new Promise((resolve, reject) => {
      server.once('error', reject).listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
    }),
    reset: (item) => (active = { item, calls: [] }).calls,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }),
  };
}

function prepare(stage, key, url) {
  const target = path.join(stage, key);
  fs.mkdirSync(target);
  const tar = path.join(stage, 'baseline.tar');
  if (!fs.existsSync(tar)) {
    execFileSync('git', ['-C', repo, 'archive', '--format=tar', '-o', tar, baseline, 'edu-3d-backend']);
  }
  execFileSync('tar', ['-xf', tar, '-C', target]);
  const root = path.join(target, 'edu-3d-backend');
  const activeChanges = key === 'base' ? [] : key === 'R1' ? roundChanges.R1 : [...roundChanges.R1, ...roundChanges.R2];
  for (const file of activeChanges) {
    const snapshot = savedVersions ? path.join(savedVersions, key, file) : path.join(backend, file);
    const bytes = fs.readFileSync(snapshot);
    fs.writeFileSync(path.join(root, file), bytes);
    const saved = path.join(outputDir, 'version-files', key, file);
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    fs.writeFileSync(saved, bytes);
  }
  const load = (name) => require(path.join(root, 'src', name));
  const config = load('config');
  config.deepseek.baseUrl = url;
  config.deepseek.apiKey = 'local-experiment9-fixture';
  const qa = load('config/qa');
  Object.assign(qa, { timeoutMs, model: 'deepseek-flash', temperature: 0.2, maxTokens: 600 });
  qa.embedding.enabled = false;
  Object.assign(qa.retrieval, { limit: 3, threshold: 2 });
  load('services/courseDocuments').loadCourseChunks = async () => [];
  return {
    validateQa: load('middleware/validateQa').validateQa,
    retrieve: load('services/courseRetrieval').searchCourse,
    answerQuestion: load('services/qaService').answerQuestion,
    manifest: Object.fromEntries([...new Set([...roundChanges.R1, ...roundChanges.R2])]
      .map(file => [file, sha(fs.readFileSync(path.join(root, file)))])),
  };
}

function judge(item, result, calls) {
  const expected = item.expected;
  const issues = [];
  if (result.status !== expected.status) issues.push(`status: ${result.status} != ${expected.status}`);
  if (calls.length !== expected.maxCalls) issues.push(`calls: ${calls.length} != ${expected.maxCalls}`);
  if (expected.source && !result.sources?.some(source => source.source === expected.source)) issues.push('expected source missing');
  if (expected.required?.some(term => !result.answer?.includes(term))) issues.push('answer points missing');
  if (result.status !== 'answered' && result.refs?.length) issues.push('unexpected reference');
  if (result.sources?.some(source => !result.trace?.sentIds.includes(source.id))) issues.push('reference outside context');
  return issues;
}

async function runOne(version, item, api, fixture, run) {
  const taskId = randomUUID();
  if (stopping) return { version, run, id: item.id, taskId, input: item.input, verdict: 'not_run' };
  const start = performance.now();
  const calls = fixture.reset(item);
  const req = { body: { question: item.input } };
  const row = { version, run, id: item.id, taskId, input: item.input, fixture: item.precondition };
  let invalid;
  const res = { status: httpStatus => ({ json: data => { invalid = { httpStatus, data }; } }) };
  try {
    api.validateQa(req, res, () => {});
    const output = invalid ? { status: 'invalid_input', ms: 0, refs: [], sources: [], ...invalid }
      : await api.answerQuestion(req.body.question, { version: 'course', diagnostic: true, retrieve: api.retrieve });
    await new Promise(resolve => setImmediate(resolve));
    const issues = judge(item, output, calls);
    return { ...row, verdict: issues.length ? 'fail' : 'pass', issues, output, modelAttempts: calls,
      elapsedMs: Math.round((performance.now() - start) * 10) / 10, humanReview: null };
  } catch (error) {
    return { ...row, verdict: 'fail', issues: ['runner error'], error: error.message, modelAttempts: calls,
      elapsedMs: Math.round((performance.now() - start) * 10) / 10, humanReview: null };
  }
}

function summarize(rows) {
  const executed = rows.filter(row => row.verdict !== 'not_run');
  const passed = rows.filter(row => row.verdict === 'pass').length;
  return {
    planned: rows.length, passed, failed: executed.length - passed, notRun: rows.length - executed.length,
    passRate: +(passed * 100 / rows.length).toFixed(2),
    meanMs: executed.length ? +(executed.reduce((sum, row) => sum + row.elapsedMs, 0) / executed.length).toFixed(2) : null,
    calls: executed.reduce((sum, row) => sum + row.modelAttempts.length, 0),
    simulatedTokens: executed.reduce((sum, row) => sum + (row.output?.usage?.total_tokens || 0), 0),
    paidCost: 0,
  };
}

async function main() {
  fs.mkdirSync(outputDir, { recursive: true });
  const tempRoot = path.join(backend, 'evaluation');
  const stage = fs.mkdtempSync(path.join(tempRoot, '.exp9-'));
  const fixture = createFixture();
  const summary = { baseline, startedAt: new Date().toISOString(), settings: { timeoutMs, retrieval: 'keyword', limit: 3, threshold: 2 }, versions: {} };
  const stability = [];
  try {
    const url = await fixture.listen();
    for (const key of keys) {
      const api = prepare(stage, key, url);
      const rows = [];
      for (const item of cases) rows.push(await runOne(key, item, api, fixture, 'full'));
      write(`${key}.json`, rows);
      summary.versions[key] = { ...summarize(rows), hashes: api.manifest };
      if (key !== 'R1') {
        for (const id of repeated) {
          for (let n = 1; n <= 3; n++) stability.push(await runOne(key, cases.find(item => item.id === id), api, fixture, n));
        }
      }
    }
    write('stability.json', stability);
    write('summary.json', summary);
    const rowsByVersion = Object.fromEntries(keys.map(key => [key, JSON.parse(fs.readFileSync(path.join(outputDir, `${key}.json`)))]));
    const matrix = cases.map(item => [item.id, ...keys.map(key => rowsByVersion[key].find(row => row.id === item.id).verdict)]);
    fs.writeFileSync(path.join(outputDir, 'matrix.csv'), ['id,baseline,r1,r2', ...matrix.map(row => row.join(','))].join('\n'));
    console.table(Object.fromEntries(keys.map(key => {
      const { hashes, ...metrics } = summary.versions[key];
      return [key, metrics];
    })));
  } finally {
    await fixture.close();
    assert.equal(path.dirname(stage), tempRoot);
    assert.match(path.basename(stage), /^\.exp9-/);
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
