require('./index'); // 加载 .env，命令行与 HTTP 入口使用同一份配置。

const threshold = Number(process.env.QA_EMBEDDING_MIN_SIMILARITY || 0.62);
const provider = process.env.QA_PROVIDER?.trim().toLowerCase() || 'deepseek';
const ollamaUrl = process.env.QA_OLLAMA_URL || 'http://127.0.0.1:11434';
const configuredTimeout = Number(process.env.QA_TIMEOUT_MS);
module.exports = {
  provider,
  model: process.env.QA_MODEL || 'deepseek-flash',
  ollama: { url: ollamaUrl, model: process.env.QA_OLLAMA_MODEL || 'qwen3:4b' },
  temperature: 0.2,
  thinking: 'disabled',
  maxTokens: 600,
  timeoutMs: Number.isInteger(configuredTimeout) && configuredTimeout > 0 && configuredTimeout <= 120000
    ? configuredTimeout : provider === 'ollama' ? 90000 : 30000,
  maxQuestionLength: 200,
  retrieval: { limit: 3, threshold: 2 },
  embedding: {
    enabled: process.env.QA_EMBEDDING_ENABLED !== 'false',
    url: process.env.QA_EMBEDDING_URL || ollamaUrl,
    model: process.env.QA_EMBEDDING_MODEL || 'qwen3-embedding:0.6b',
    minSimilarity: threshold > 0 && threshold <= 1 ? threshold : 0.62,
    timeoutMs: 12000,
  },
};
