<template>
  <section class="model-explanation">
    <h2>AI 模型讲解</h2>
    <p>根据课程资料和模型标注讲解{{ annotation ? `「${annotation.name}」` : '当前模型' }}。</p>
    <el-button type="primary" :loading="loading" :disabled="loading" @click="generate">
      {{ annotation ? '讲解所选部位' : '生成模型讲解' }}
    </el-button>
    <KnowledgeAnswer v-if="result" :result="result" answer-label="讲解" />
  </section>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue';
import KnowledgeAnswer from './KnowledgeAnswer.vue';
import { requestExplanation } from '../api/qa';

const props = defineProps({
  modelId: { type: String, required: true },
  annotation: { type: Object, default: null },
});
const result = ref(null);
const loading = ref(false);
let controller;

async function generate() {
  if (loading.value) return;
  loading.value = true;
  result.value = null;
  controller = new AbortController();
  try {
    const { data } = await requestExplanation(props.modelId, props.annotation?.anno_id, controller.signal);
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
.model-explanation { margin-top: 20px; padding: 20px; background: white; border-radius: 12px; }
h2 { margin-bottom: 8px; font-size: 1.2rem; }
p { margin-bottom: 12px; color: #606266; }
</style>
