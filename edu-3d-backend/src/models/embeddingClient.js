const { embedding } = require('../config/qa');
const { redactText } = require('../services/qaPrivacy');

async function embedTexts(input, { query = false, signal } = {}) {
  const host = new URL(embedding.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname)
    || !['http:', 'https:'].includes(host.protocol)) {
    throw new Error('Embedding endpoint must be local');
  }
  const clean = input.map(redactText);
  const inputs = query && embedding.model.startsWith('qwen3-embedding')
    ? clean.map((text) => `Instruct: Retrieve course passages that answer the question.\nQuery: ${text}`)
    : clean;
  const timeout = AbortSignal.timeout(embedding.timeoutMs);
  const response = await fetch(new URL('/api/embed', host), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: embedding.model, input: inputs }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(`Local embedding service returned HTTP ${response.status}`);
  const { embeddings } = await response.json();
  if (!Array.isArray(embeddings) || embeddings.length !== input.length) throw new Error('Invalid embedding response');
  return embeddings;
}

module.exports = { embedTexts };
