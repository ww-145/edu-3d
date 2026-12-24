const { embedding } = require('../config/qa');
const { redactText } = require('../services/qaPrivacy');
const { localOllamaUrl, postOllama } = require('./ollamaClient');

async function embedTexts(input, { query = false, signal } = {}) {
  const url = localOllamaUrl(embedding.url, '/api/embed');
  const clean = input.map(redactText);
  const inputs = query && embedding.model.startsWith('qwen3-embedding')
    ? clean.map((text) => `Instruct: Retrieve course passages that answer the question.\nQuery: ${text}`)
    : clean;
  const timeout = AbortSignal.timeout(embedding.timeoutMs);
  const response = await postOllama(url, { model: embedding.model, input: inputs },
    signal ? AbortSignal.any([signal, timeout]) : timeout);
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Local embedding service returned HTTP ${response.status}`);
  }
  const { embeddings } = await response.json();
  if (!Array.isArray(embeddings) || embeddings.length !== input.length) throw new Error('Invalid embedding response');
  return embeddings;
}

module.exports = { embedTexts };
