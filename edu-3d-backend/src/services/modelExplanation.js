const { searchCourse } = require('./courseRetrieval');
const { answerQuestion } = require('./qaService');
const modelService = require('./modelService');

async function explainModel(modelId, annotationId, viewer, {
  getModel = modelService.getModelById,
  search = searchCourse,
  answer = answerQuestion,
} = {}) {
  const model = await getModel(modelId, viewer);
  if (!model) return null;

  const annotation = model.annotations.find((item) => item.anno_id === annotationId);
  if (annotationId !== undefined && !annotation) {
    throw Object.assign(new Error('所选标注不属于当前模型'), { status: 400 });
  }
  const notes = (annotation ? [annotation] : model.annotations.slice(0, 8))
    .filter((item) => item.description?.trim())
    .map((item) => `${item.name}：${item.description.slice(0, 280)}`);
  // A creator's original generation prompt is not evidence of a model's geometry.
  const modelSources = notes.length ? [{
    id: 'M1',
    title: annotation ? `${model.name} · ${annotation.name}` : model.name,
    source: '模型库部位标注',
    text: notes.join('\n'),
  }] : [];
  const topic = annotation ? `${model.name}的${annotation.name}` : model.name;
  const query = [model.name, annotation?.name, ...(!annotation ? model.annotations.slice(0, 4).map((item) => item.name) : [])]
    .filter(Boolean).join(' ').slice(0, 220);

  return answer(`请面向学生讲解“${topic}”，说明资料支持的主要结构或教学要点。`, {
    version: 'explain',
    emptyAnswer: '当前模型没有可用于讲解的部位标注，课程资料中也没有找到足够依据。',
    retrieve: async () => {
      const retrieval = await search(query);
      const chunks = [...modelSources, ...retrieval.chunks];
      return { ...retrieval, chunks, matched: chunks.length > 0 };
    },
  });
}

module.exports = { explainModel };
