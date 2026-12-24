const { createCourseRetriever } = require('./courseRetrieval');
const { chunkText } = require('./knowledgeService');
const { answerQuestion } = require('./qaService');
const modelService = require('./modelService');
const { redactText } = require('./qaPrivacy');
const qa = require('../config/qa');

const searchLecture = createCourseRetriever();

async function explainModel(modelId, annotationId, viewer, {
  question = '',
  signal,
  getModel = modelService.getModelById,
  retrieveLecture = searchLecture,
  answer = answerQuestion,
} = {}) {
  const model = await getModel(modelId, viewer);
  if (!model?.lectures.length) return null;

  const annotation = model.annotations.find((item) => item.anno_id === annotationId);
  if (annotationId !== undefined && !annotation) {
    throw Object.assign(new Error('所选标注不属于当前模型'), { status: 400 });
  }

  let nextId = 1;
  const byLecture = model.lectures.map(({ body, filename, title }) => {
    const source = redactText(filename);
    return chunkText(body, filename, title).map((chunk) => ({
      text: redactText(chunk.text),
      title: redactText(chunk.title),
      source,
      id: `M${nextId++}`,
      documentTitle: source,
    }));
  });
  const chunks = byLecture.flat();
  const topic = annotation ? `${model.name}的${annotation.name}` : model.name;
  const focus = redactText([question, annotation?.name].filter(Boolean).join(' '));
  const retrieve = async () => {
    if (!focus) {
      const firstPassages = byLecture.map(([first]) => first).filter(Boolean);
      const overview = [...firstPassages, ...byLecture.flatMap((items) => items.slice(1))];
      return {
        chunks: overview.slice(0, qa.retrieval.limit), matched: overview.length > 0, mode: 'lecture',
        reason: `生成概览时优先选取各份讲义的开头片段，最多 ${qa.retrieval.limit} 段。`,
      };
    }
    return retrieveLecture(focus, { signal, passages: chunks });
  };

  const result = await answer(question
    ? `当前模型或部位：${topic}\n学生问题：${question}`
    : `当前模型或部位：${topic}\n请根据本次提供的讲义片段介绍主要教学要点。`, {
    emptyAnswer: '当前模型的讲义没有提供足够的依据。可以试试讲义提到的结构、功能或现象。',
    retrieve,
    signal,
  });

  const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));
  const scores = new Map((result.scoredChunks ?? []).map(record => [record.id, record]));
  const passages = result.trace.sentIds.map(id => {
    const { title, text, source } = byId.get(id);
    const { score, similarity, hits = [], titleHits = [] } = scores.get(id) ?? {};
    return { id, title, text, source, score, similarity, keywords: [...new Set([...titleHits, ...hits])].slice(0, 6) };
  });
  return { ...result, rag: {
    lectureCount: model.lectures.length,
    chunkCount: chunks.length,
    reason: result.retrievalReason,
    retrievalMs: result.trace.retrievalMs,
    modelMs: result.trace.modelMs ?? null,
    passages,
  } };
}

module.exports = { explainModel };
