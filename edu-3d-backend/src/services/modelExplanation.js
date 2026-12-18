const { createCourseRetriever } = require('./courseRetrieval');
const { chunkText } = require('./knowledgeService');
const { answerQuestion } = require('./qaService');
const modelService = require('./modelService');
const { redactText } = require('./qaPrivacy');

async function explainModel(modelId, annotationId, viewer, {
  question = '',
  signal,
  getModel = modelService.getModelById,
  createRetriever = createCourseRetriever,
  answer = answerQuestion,
} = {}) {
  const model = await getModel(modelId, viewer);
  if (!model?.lecture) return null;

  const annotation = model.annotations.find((item) => item.anno_id === annotationId);
  if (annotationId !== undefined && !annotation) {
    throw Object.assign(new Error('所选标注不属于当前模型'), { status: 400 });
  }

  const { body, filename, title } = model.lecture;
  const chunks = chunkText(body, filename, title).map((chunk, index) => ({
    ...chunk, text: redactText(chunk.text),
    id: `M${index + 1}`,
    documentTitle: filename,
  }));
  const topic = annotation ? `${model.name}的${annotation.name}` : model.name;
  const focus = redactText([question, annotation?.name].filter(Boolean).join(' '));
  const retrieve = async () => {
    if (!focus || chunks.length <= 3) {
      return { chunks: chunks.slice(0, 3), matched: chunks.length > 0, mode: 'lecture' };
    }
    return createRetriever({ load: async () => chunks })(focus, { signal });
  };

  return answer(question
    ? `当前模型或部位：${topic}\n学生问题：${question}`
    : `请面向学生介绍“${topic}”在本模型讲义中的主要教学要点。`, {
    version: 'explain',
    emptyAnswer: '当前模型的讲义没有提供足够的依据。可以试试讲义提到的结构、功能或现象。',
    retrieve,
    signal,
  });
}

module.exports = { explainModel };
