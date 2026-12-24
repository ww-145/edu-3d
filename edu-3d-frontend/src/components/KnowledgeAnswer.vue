<template>
  <div class="knowledge-answer" :class="{ 'is-compact': compact }">
    <strong role="status">{{ result.status === 'answered' ? answerLabel : statusLabels[result.status] }}</strong>
    <p class="answer-text">{{ result.answer }}</p>
    <p v-if="result.webSearch?.links?.length" class="source-label">历史延伸阅读</p>
    <ul v-if="result.webSearch?.links?.length" class="reference-links">
      <li v-for="link in result.webSearch.links" :key="link.id">
        <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }}</a>
      </li>
    </ul>
    <div v-if="!compact && result.sources?.length" class="answer-sources">
      <strong>引用依据</strong>
      <details v-for="source in result.sources" :key="source.id">
        <summary>{{ source.title }}</summary>
        <p class="source-label">{{ source.documentTitle || source.source }} · {{ source.id }}</p>
        <p class="answer-text">{{ source.text }}</p>
        <a v-if="source.url" :href="source.url" class="source-link" target="_blank" rel="noopener noreferrer">查看来源文章</a>
      </details>
    </div>
    <p v-if="!compact" class="answer-stats">
      {{ result.agent ? 'AI 建模讲解' : retrievalLabels[result.retrievalMode] || '关键词检索' }}
      · 耗时 {{ result.ms }} 毫秒 · 模型调用 {{ result.calls }} 次
      <span v-if="result.usage?.total_tokens != null"> · {{ result.usage.total_tokens }} Token</span>
    </p>
    <details v-if="result.agent">
      <summary>查看执行过程</summary>
      <ol class="agent-attempts">
        <li v-for="(step, index) in result.agent.attempts" :key="index">{{ agentSteps[step] }}</li>
      </ol>
      <p v-if="result.agent.tool" class="source-label">
        换算结果 · {{ result.agent.tool.value }} {{ result.agent.tool.from }} = {{ result.agent.tool.converted }} {{ result.agent.tool.to }}
      </p>
    </details>
    <p v-if="['model_error', 'invalid_output', 'model_refused'].includes(result.status)" class="answer-stats">
      查询编号 {{ result.traceId }}
    </p>
  </div>
</template>

<script setup>
defineProps({
  result: { type: Object, required: true },
  answerLabel: { type: String, default: '回答' },
  compact: Boolean,
});

const statusLabels = {
  clarify: '需要补充信息',
  out_of_scope: '超出建模讲解范围',
  no_evidence: '课程资料不足',
  invalid_output: '结果未通过核对',
  model_error: '暂时无法生成',
  model_refused: '模型未能处理',
};
const retrievalLabels = { hybrid: '混合检索', lecture: '模型讲义', web: '联网检索' };
const agentSteps = {
  answered: '生成讲解并通过格式校验',
  clarify: '请求补充必要信息',
  out_of_scope: '识别为课程范围外的问题',
  tool_completed: '校验参数并执行长度换算',
  invalid_tool: '工具请求未通过校验',
  invalid_output: '回答格式未通过校验',
  truncated: '模型输出被截断',
  timeout: '模型调用超时',
  upstream_error: '模型服务调用失败',
  model_refused: '模型拒答',
};

</script>

<style scoped>
.knowledge-answer {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid #e1e5ef;
  overflow-wrap: anywhere;
}
.knowledge-answer.is-compact { margin-top: 12px; padding-top: 10px; }
.answer-text { margin-top: 8px; line-height: 1.75; white-space: pre-wrap; }
.answer-sources { margin-top: 16px; }
details { margin-top: 8px; padding: 10px 14px; border: 1px solid #e1e5ef; border-radius: 8px; background: #f8f9fc; }
summary { color: #3349b7; cursor: pointer; font-weight: 600; }
.source-label, .answer-stats { margin-top: 8px; color: #606266; font-size: 0.85rem; }
.source-link { display: inline-block; margin-top: 8px; color: #3349b7; }
.reference-links, .agent-attempts { padding-left: 20px; margin-top: 8px; line-height: 1.6; }
.reference-links a { color: #3349b7; }
</style>
