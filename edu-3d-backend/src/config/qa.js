require('./index'); // 加载 .env，命令行与 HTTP 入口使用同一份配置。

module.exports = {
  model: process.env.QA_MODEL || 'deepseek-flash',
  temperature: 0.2,
  thinking: 'disabled',
  maxTokens: 600,
  timeoutMs: 30000,
  maxQuestionLength: 200,
  retrieval: { limit: 3, threshold: 2 },
  promptVersion: 'v3',
};
