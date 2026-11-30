require('./index'); // 加载 .env，命令行与 HTTP 入口使用同一份配置。

const threshold = Number(process.env.QA_EMBEDDING_MIN_SIMILARITY || 0.62);
module.exports = {
  model: process.env.QA_MODEL || 'deepseek-flash',
  temperature: 0.2,
  thinking: 'disabled',
  maxTokens: 600,
  timeoutMs: 30000,
  maxQuestionLength: 200,
  retrieval: { limit: 3, threshold: 2 },
  embedding: {
    enabled: process.env.QA_EMBEDDING_ENABLED !== 'false',
    url: process.env.QA_EMBEDDING_URL || 'http://127.0.0.1:11434',
    model: process.env.QA_EMBEDDING_MODEL || 'qwen3-embedding:0.6b',
    minSimilarity: threshold > 0 && threshold <= 1 ? threshold : 0.62,
    timeoutMs: 12000,
  },
  promptVersion: 'v3',
};
