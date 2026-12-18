const { loadChunks } = require('./knowledgeService');
const { loadCourseChunks } = require('./courseDocuments');
const { loadWebChunks } = require('../models/modelingKnowledge');
const { tokenize } = require('./ragService');
const { embedTexts } = require('../models/embeddingClient');
const qa = require('../config/qa');

function unitVector(values) {
  if (!Array.isArray(values) || !values.length || values.some((value) => !Number.isFinite(value))) {
    throw new Error('Invalid embedding vector');
  }
  const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  if (!norm || !Number.isFinite(norm)) throw new Error('Empty embedding vector');
  return values.map((value) => value / norm);
}

function lexicalScores(question, chunks) {
  const tokens = tokenize(question);
  const scored = chunks.map((chunk) => {
    const text = chunk.text.toLowerCase();
    const titleTokens = new Set(tokenize(`${chunk.documentTitle || ''} ${chunk.title}`));
    const hits = tokens.filter((token) => text.includes(token));
    const titleHits = tokens.filter((token) => titleTokens.has(token));
    return { ...chunk, hits, titleHits, score: hits.length + 2 * titleHits.length };
  });
  const frequency = new Map();
  for (const chunk of scored) {
    for (const token of new Set([...chunk.hits, ...chunk.titleHits])) {
      frequency.set(token, (frequency.get(token) || 0) + 1);
    }
  }
  const weight = (token) => 1 + Math.log((chunks.length + 1) / (frequency.get(token) + 1));
  return scored.map((chunk) => ({
    ...chunk,
    keywordRank: chunk.hits.reduce((sum, token) => sum + weight(token), 0)
      + 2 * chunk.titleHits.reduce((sum, token) => sum + weight(token), 0),
  }));
}

function createCourseRetriever({
  embed = qa.embedding.enabled ? embedTexts : null,
  load = async () => [
    ...loadChunks(['3d-modeling-basics.md', '3d-printing-basics.md', 'render-and-light.md']),
    ...await loadCourseChunks(),
    ...await loadWebChunks(),
  ],
  minSimilarity = qa.embedding.minSimilarity,
} = {}) {
  const cache = new Map();

  function documentVectors(chunks) {
    const texts = chunks.map((chunk) => `${chunk.documentTitle || ''}\n${chunk.title}\n${chunk.text}`.trim());
    const missing = [...new Set(texts.filter((text) => !cache.has(text)))];
    // Limit concurrent work by sharing in-flight vectors for identical passages.
    for (let i = 0; i < missing.length; i += 32) {
      const batch = missing.slice(i, i + 32);
      const request = Promise.resolve().then(() => embed(batch)).then((vectors) => {
        if (vectors.length !== batch.length) throw new Error('Invalid document embedding count');
        return vectors.map(unitVector);
      });
      batch.forEach((text, index) => {
        const pending = request.then((vectors) => vectors[index]).catch((err) => {
          if (cache.get(text) === pending) cache.delete(text);
          throw err;
        });
        cache.set(text, pending);
      });
    }
    const results = Promise.all(texts.map((text) => cache.get(text)));
    while (cache.size > 2048) cache.delete(cache.keys().next().value);
    return results;
  }

  return async function retrieve(question, { signal } = {}) {
    const chunks = await load();
    signal?.throwIfAborted();
    const scored = lexicalScores(question, chunks);
    const highest = scored.reduce((max, chunk) => Math.max(max, chunk.keywordRank), 1);
    let mode = 'keyword';
    let embeddingUnavailable = false;
    const useVectors = embed && chunks.length > 0;
    if (useVectors) {
      try {
        // Query first so an unavailable service does not trigger a batch per document.
        const [query] = await embed([question], { query: true, signal });
        const normalized = unitVector(query);
        const vectors = await documentVectors(chunks);
        signal?.throwIfAborted();
        for (const vector of vectors) {
          if (vector.length !== normalized.length) {
            cache.clear();
            throw new Error('Embedding dimensions differ');
          }
        }
        scored.forEach((chunk, index) => {
          const cosine = vectors[index].reduce((sum, value, i) => sum + value * normalized[i], 0);
          chunk.similarity = cosine;
        });
        mode = 'hybrid';
      } catch {
        signal?.throwIfAborted();
        embeddingUnavailable = true;
      }
    }

    const ranking = (chunk) => mode === 'hybrid'
      ? 0.7 * Math.max(chunk.similarity, 0) + 0.3 * chunk.keywordRank / highest
      : chunk.keywordRank;
    scored.sort((a, b) => ranking(b) - ranking(a) || a.id.localeCompare(b.id, 'en', { numeric: true }));
    const candidates = scored
      .filter((chunk) => chunk.score >= qa.retrieval.threshold || (mode === 'hybrid' && chunk.similarity >= minSimilarity))
      .slice(0, qa.retrieval.limit);
    const diagnostics = (candidates.length ? candidates : scored.slice(0, qa.retrieval.limit))
      .map(({ id, title, source, score, hits, titleHits, similarity }) => ({ id, title, source, score, hits, titleHits, similarity }));
    return {
      chunks: candidates,
      matched: candidates.length > 0,
      scored: diagnostics,
      mode,
      reason: embeddingUnavailable ? '向量服务不可用，使用关键词检索'
        : mode === 'hybrid' ? '使用向量相似度和关键词相关性排序' : '使用关键词检索',
    };
  };
}

module.exports = { createCourseRetriever, searchCourse: createCourseRetriever() };
