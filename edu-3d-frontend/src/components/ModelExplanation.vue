<template>
  <div class="model-explanation">
    <div class="lecture-scope">
      <span>当前模型讲义 · {{ lectures.length }} 份</span>
      <ul>
        <li v-for="lecture in lectures" :key="lecture.id">{{ lecture.filename }}</li>
      </ul>
      <p v-if="annotation">所选部位 · {{ annotation.name }}</p>
    </div>
    <form class="question-form" @submit.prevent="generate(question)">
      <label for="model-question">关于这个模型的问题</label>
      <el-input id="model-question" ref="questionInput" v-model="question" type="textarea" :rows="2" maxlength="200"
        show-word-limit :placeholder="suggestedQuestion" :disabled="loading" />
      <div class="question-examples" aria-label="示例问题">
        <button type="button" :disabled="loading" @click="useExample(suggestedQuestion)">填入示例问题</button>
        <button type="button" :disabled="loading" @click="useExample('怎样制作巧克力蛋糕？')">填入对照问题</button>
      </div>
      <div class="question-actions">
        <el-button type="primary" native-type="submit" :loading="loading" :disabled="!question.trim() || loading">提问</el-button>
        <el-button :disabled="loading" @click="generate('')">
          {{ annotation ? '讲解所选部位' : '生成讲义概览' }}
        </el-button>
      </div>
    </form>
    <p v-if="loading" role="status">正在查阅当前模型讲义…</p>
    <section v-if="result?.rag" class="rag-summary" aria-labelledby="model-rag-title">
      <div class="rag-heading">
        <h3 id="model-rag-title">本轮 RAG 过程</h3>
        <button v-if="canCopy" class="rag-copy" type="button" @click="copySummary">复制汇报摘要</button>
      </div>
      <ol class="rag-steps">
        <li><strong>检索讲义</strong><span>{{ result.rag.lectureCount ?? lectures.length }} 份讲义，共 {{ result.rag.chunkCount }} 段，选出 {{ result.rag.passages.length }} 段</span></li>
        <li><strong>补充上下文</strong><span>{{ result.rag.passages.length ? '将选中原文用作回答依据' : '无相关片段可补充' }}</span></li>
        <li><strong>生成与核对</strong><span>{{ result.calls }} 次模型调用 · {{ result.refs.length }} 条引用</span></li>
      </ol>
      <p class="rag-note">{{ result.rag.reason || retrievalLabel }} · 检索 {{ result.rag.retrievalMs }} 毫秒<span v-if="result.rag.modelMs != null"> · 生成 {{ result.rag.modelMs }} 毫秒</span></p>
      <p v-if="!result.rag.passages.length" class="rag-note">讲义中没有筛到相关证据，本轮直接返回资料不足。</p>
    </section>
    <KnowledgeAnswer v-if="result" :result="result" answer-label="讲解" :compact="Boolean(result.rag)" />
    <details v-if="result?.rag?.passages.length" class="rag-passages">
      <summary>查看生成上下文（{{ result.rag.passages.length }} 段）</summary>
      <article v-for="passage in result.rag.passages" :key="passage.id" class="rag-passage">
        <div class="passage-heading">
          <strong>{{ passage.id }} · {{ passage.title }}</strong>
          <span v-if="result.refs.includes(passage.id)">答案已引用</span>
        </div>
        <p v-if="passage.source" class="rag-note">来源讲义 · {{ passage.source }}</p>
        <p v-if="passage.score != null" class="rag-note">
          关键词分 {{ passage.score }}<span v-if="passage.similarity != null"> · 向量相似度 {{ passage.similarity.toFixed(2) }}</span>
          <span v-if="passage.keywords.length"> · 命中 {{ passage.keywords.join('、') }}</span>
        </p>
        <blockquote>{{ passage.text }}</blockquote>
      </article>
    </details>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { ElMessage } from 'element-plus';
import KnowledgeAnswer from './KnowledgeAnswer.vue';
import { requestExplanation } from '../api/qa';

const props = defineProps({
  modelId: { type: String, required: true },
  modelName: { type: String, required: true },
  annotation: { type: Object, default: null },
  lectures: { type: Array, required: true },
});
const question = ref('');
const questionInput = ref(null);
const result = ref(null);
const loading = ref(false);
const suggestedQuestion = computed(() => props.annotation
  ? `讲义如何描述${props.annotation.name}？`
  : `讲义介绍了${props.modelName}的哪些知识点？`);
const retrievalLabels = { lecture: '讲义顺序选取', keyword: '关键词检索', hybrid: '关键词与向量混合检索' };
const retrievalLabel = computed(() => retrievalLabels[result.value?.retrievalMode] || '讲义检索');
const canCopy = typeof navigator.clipboard?.writeText === 'function';
let controller;

async function copySummary() {
  const { rag, refs, calls } = result.value;
  const summary = [
    `模型知识讲解 · ${props.modelName}`,
    `资料：${props.lectures.map(lecture => lecture.filename).join('、')}`,
    `检索：${retrievalLabel.value}，${rag.chunkCount} 段中选出 ${rag.passages.length} 段。`,
    `生成上下文：${rag.passages.map(({ id, source }) => source ? `${id}（${source}）` : id).join('、') || '无'}。`,
    `模型调用：${calls} 次。答案引用：${refs.join('、') || '无'}。`,
  ].join('\n');
  try {
    await navigator.clipboard.writeText(summary);
    ElMessage.success('已复制本轮汇报摘要');
  } catch {
    ElMessage.warning('无法访问剪贴板，可选中本轮过程文字复制');
  }
}

function useExample(text) {
  question.value = text;
  questionInput.value?.focus();
}

async function generate(text) {
  if (loading.value) return;
  loading.value = true;
  result.value = null;
  controller = new AbortController();
  try {
    const { data } = await requestExplanation(props.modelId, {
      annotationId: props.annotation?.anno_id,
      question: text.trim(),
    }, controller.signal);
    result.value = data;
  } catch {
    // the shared request handler displays failures
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(() => controller?.abort());
</script>

<style scoped>
.model-explanation { overflow-wrap: anywhere; }
.model-explanation > p { margin-bottom: 12px; color: #606266; }
.lecture-scope { display: grid; gap: 4px; margin-bottom: 14px; padding: 10px 12px; border: 1px solid #d6e8df; border-radius: 8px; background: #f3faf6; color: #245445; }
.lecture-scope span, .lecture-scope p { font-size: 13px; }
.lecture-scope ul { margin: 0; padding: 0; list-style: none; font-weight: 600; }
.question-form { display: grid; gap: 8px; }
.question-form label { font-weight: 600; }
.question-examples { display: flex; flex-wrap: wrap; gap: 6px; }
.question-examples button { border: 1px solid #dbe3ef; border-radius: 5px; background: #f5f8fd; color: #294479; padding: 4px 7px; font: inherit; font-size: 12px; cursor: pointer; }
.question-examples button:disabled { opacity: .55; cursor: default; }
.question-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.question-actions .el-button { margin: 0; }
.question-form + p { margin-top: 10px; }
.rag-summary { display: grid; gap: 8px; margin-top: 14px; padding: 10px; border: 1px solid #dce5f2; border-radius: 8px; background: #f6f9fd; }
.rag-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.rag-summary h3 { font-size: 14px; }
.rag-copy { border: 0; border-radius: 4px; padding: 3px 4px; background: transparent; color: #294479; font: inherit; font-size: 12px; cursor: pointer; }
.rag-copy:hover { background: #e9f0fa; }
.rag-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; list-style: none; counter-reset: rag-step; }
.rag-steps li { display: grid; align-content: start; gap: 4px; padding: 6px 7px; border: 1px solid #e1e7f1; border-radius: 5px; background: white; counter-increment: rag-step; }
.rag-steps strong { color: #253c68; font-size: 12px; }
.rag-steps strong::before { content: counter(rag-step) '. '; }
.rag-steps span, .rag-note { color: var(--edu-muted); font-size: 12px; line-height: 1.5; }
.rag-passages { margin-top: 12px; padding: 9px 10px; border: 1px solid #dce5f2; border-radius: 8px; background: #f6f9fd; }
.rag-passages summary { color: #294479; font-size: 13px; font-weight: 650; cursor: pointer; }
.rag-passage { display: grid; gap: 5px; margin-top: 7px; padding: 7px; border-top: 1px solid #dce5f2; }
.passage-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 13px; }
.passage-heading span { padding: 2px 5px; border-radius: 4px; color: #245445; background: #e2f3e9; font-size: 11px; }
.rag-passage blockquote { margin: 0; padding-left: 8px; border-left: 2px solid #a8bcde; color: var(--edu-ink); font-size: 13px; line-height: 1.55; white-space: pre-wrap; }
</style>
