<template>
  <div class="model-explanation">
    <p>教师讲义 · {{ lectureName }}</p>
    <p v-if="annotation">当前部位 · {{ annotation.name }}</p>
    <form class="question-form" @submit.prevent="generate(question)">
      <label for="model-question">关于这个模型的问题</label>
      <el-input id="model-question" v-model="question" type="textarea" :rows="3" maxlength="200"
        show-word-limit placeholder="例如：这个部位有什么功能？" :disabled="loading" />
      <div class="question-actions">
        <el-button type="primary" native-type="submit" :loading="loading" :disabled="!question.trim() || loading">提问</el-button>
        <el-button :disabled="loading" @click="generate('')">
          {{ annotation ? '讲解所选部位' : '生成讲义概览' }}
        </el-button>
      </div>
    </form>
    <p v-if="loading" role="status">正在查阅当前模型讲义…</p>
    <KnowledgeAnswer v-if="result" :result="result" answer-label="讲解" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue';
import KnowledgeAnswer from './KnowledgeAnswer.vue';
import { requestExplanation } from '../api/qa';

const props = defineProps({
  modelId: { type: String, required: true },
  annotation: { type: Object, default: null },
  lectureName: { type: String, required: true },
});
const question = ref('');
const result = ref(null);
const loading = ref(false);
let controller;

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
.question-form { display: grid; gap: 8px; }
.question-form label { font-weight: 600; }
.question-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.question-actions .el-button { margin: 0; }
.question-form + p { margin-top: 10px; }
</style>
