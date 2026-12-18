const qa = require('../config/qa');
const { searchCourse } = require('./courseRetrieval');
const { answerQuestion } = require('./qaService');
const { searchModelingWeb } = require('./modelingWebSearch');
const { isWebSource } = require('../models/modelingKnowledge');

const REVIEW_MS = 15 * 60 * 1000;

async function runModelingAgent(question, { searchWeb = false, signal } = {}) {
  let webSearch;
  let searchedIds = new Set();
  const result = await answerQuestion(question, {
    signal,
    version: 'course',
    async retrieve(query) {
      if (!searchWeb) return searchCourse(query, { signal });
      const { status, sources } = await searchModelingWeb(query, { signal });
      webSearch = { status };
      const local = await searchCourse(query, { signal });
      if (!sources.length) return local;
      searchedIds = new Set(sources.map(source => source.id));
      const evidence = [...sources, ...local.chunks.filter(chunk => !searchedIds.has(chunk.id))]
        .slice(0, qa.retrieval.limit);
      return { ...local, chunks: evidence, matched: true, mode: 'web' };
    },
  });
  if (webSearch?.status === 'found') {
    const reviewIds = result.sources.filter(source => searchedIds.has(source.id) && isWebSource(source))
      .map(source => source.id);
    if (reviewIds.length) webSearch = { status: 'review', reviewIds, reviewUntil: Date.now() + REVIEW_MS };
  }
  return webSearch ? { ...result, webSearch } : result;
}

module.exports = { runModelingAgent };
