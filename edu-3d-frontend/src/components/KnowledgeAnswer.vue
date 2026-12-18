<template>
  <div class="knowledge-answer">
    <strong role="status">{{ result.status === 'answered' ? answerLabel : statusLabels[result.status] }}</strong>
    <p class="answer-text">{{ result.answer }}</p>
    <p v-if="result.webSearch" class="source-label" role="status">
      {{ result.webSearch.status === 'saved'
        ? `已保存或刷新 ${result.webSearch.saved} 条网络资料。`
        : webSearchLabels[result.webSearch.status] }}
    </p>
    <div v-if="result.sources.length" class="answer-sources">
      <strong>引用依据</strong>
      <details v-for="source in result.sources" :key="source.id">
        <summary>{{ source.title }}</summary>
        <p class="source-label">{{ source.documentTitle || source.source }} · {{ source.id }}</p>
        <p class="answer-text">{{ source.text }}</p>
        <a v-if="source.url" :href="source.url" class="source-link" target="_blank" rel="noopener noreferrer">查看来源文章</a>
      </details>
    </div>
    <p class="answer-stats">
      {{ retrievalLabels[result.retrievalMode] || '关键词检索' }}
      · 耗时 {{ result.ms }} 毫秒 · 模型调用 {{ result.calls }} 次
      <span v-if="result.usage?.total_tokens != null"> · {{ result.usage.total_tokens }} Token</span>
    </p>
    <p v-if="['model_error', 'invalid_output', 'model_refused'].includes(result.status)" class="answer-stats">
      查询编号 {{ result.traceId }}
    </p>
  </div>
</template>

<script setup>
defineProps({
  result: { type: Object, required: true },
  answerLabel: { type: String, default: '回答' },
});

const statusLabels = {
  clarify: '需要补充信息',
  no_evidence: '课程资料不足',
  invalid_output: '结果未通过核对',
  model_error: '暂时无法生成',
  model_refused: '模型未能处理',
};
const retrievalLabels = { hybrid: '混合检索', lecture: '模型讲义', web: '联网检索' };
const webSearchLabels = {
  review: '网络资料已用于本次回答，等待教师核对。',
  found: '已找到相关网络资料。本次回答没有可保存的网络引用。',
  unsupported: '未识别到可联网搜索的建模关键词。',
  empty: '联网搜索没有找到符合条件的资料。',
  unavailable: '联网搜索暂时不可用，已尝试检索现有知识库。',
  save_failed: '已找到网络资料，知识库暂时无法保存。',
};
</script>

<style scoped>
.knowledge-answer {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid #e1e5ef;
  overflow-wrap: anywhere;
}
.answer-text { margin-top: 8px; line-height: 1.75; white-space: pre-wrap; }
.answer-sources { margin-top: 16px; }
details { margin-top: 8px; padding: 10px 14px; border: 1px solid #e1e5ef; border-radius: 8px; background: #f8f9fc; }
summary { color: #3349b7; cursor: pointer; font-weight: 600; }
.source-label, .answer-stats { margin-top: 8px; color: #606266; font-size: 0.85rem; }
.source-link { display: inline-block; margin-top: 8px; color: #3349b7; }
</style>
