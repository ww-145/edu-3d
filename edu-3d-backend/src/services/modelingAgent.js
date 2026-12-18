const qa = require('../config/qa');
const logger = require('../middleware/logger');
const { searchCourse } = require('./courseRetrieval');
const { answerQuestion } = require('./qaService');
const { searchModelingWeb } = require('./modelingWebSearch');
const { saveSources } = require('../models/modelingKnowledge');

async function runModelingAgent(question, { searchWeb = false, signal } = {}) {
  let webSearch;
  const result = await answerQuestion(question, {
    signal,
    version: 'course',
    async retrieve(query) {
      if (!searchWeb) return searchCourse(query, { signal });
      const { status, sources } = await searchModelingWeb(query, { signal });
      webSearch = { status, saved: 0 };
      if (sources.length) {
        signal?.throwIfAborted();
        try {
          await saveSources(sources);
          webSearch = { status: 'saved', saved: sources.length };
        } catch (error) {
          logger.error(`建模搜索资料写入失败: ${error.code || error.name}`);
          webSearch.status = 'save_failed';
        }
      }
      const local = await searchCourse(query, { signal });
      if (!sources.length) return local;
      const searchedIds = new Set(sources.map(source => source.id));
      const evidence = [...sources, ...local.chunks.filter(chunk => !searchedIds.has(chunk.id))]
        .slice(0, qa.retrieval.limit);
      return { ...local, chunks: evidence, matched: true, mode: 'web' };
    },
  });
  return webSearch ? { ...result, webSearch } : result;
}

module.exports = { runModelingAgent };
