<template>
  <div class="qa">
    <div class="qa-header">
      <h1>课后答疑</h1>
      <p class="subtitle">
        提问 3D 打印、3D 建模或三维渲染问题，并查看回答依据。
      </p>
    </div>

    <div class="qa-card">
      <el-input
        v-model="question"
        type="textarea"
        :rows="4"
        maxlength="200"
        show-word-limit
        placeholder="例如：FDM和SLA打印方式有什么区别？"
        :disabled="loading"
        @keydown.enter.exact.prevent="onAsk"
      />

      <div class="qa-actions">
        <el-button type="primary" size="large" :loading="loading" @click="onAsk">
          {{ loading ? '检索与回答中...' : '提问' }}
        </el-button>
        <el-button size="large" :disabled="loading" @click="onReset">清空</el-button>
      </div>

      <div v-if="result" class="qa-result">
        <div class="qa-answer">
          <div class="qa-label" role="status">{{ statusLabels[result.status] }}</div>
          <p>{{ result.answer }}</p>
        </div>

        <div v-if="result.sources.length" class="qa-meta">
          <div class="qa-label">回答依据</div>
          <details v-for="source in result.sources" :key="source.id" class="qa-source">
            <summary>{{ source.id }} · {{ source.title }}</summary>
            <p class="qa-source-file">{{ source.source }}</p>
            <p class="qa-source-text">{{ source.text }}</p>
          </details>
        </div>
        <p class="qa-stat">
          耗时 {{ result.ms }} 毫秒 · 模型调用 {{ result.calls }} 次<span v-if="tokens !== undefined"> · {{ tokens }} Token</span>
        </p>
        <p v-if="['model_error', 'invalid_output'].includes(result.status)" class="qa-stat">查询编号 {{ result.traceId }}</p>
      </div>

      <el-empty
        v-else-if="!loading"
        description="输入课程相关问题，AI 将基于知识库资料回答"
        :image-size="90"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { askQuestion } from '../api/qa';

const question = ref('');
const result = ref(null);
const loading = ref(false);

const tokens = computed(() => result.value?.usage?.total_tokens);
const statusLabels = {
  answered: '回答',
  clarify: '需要补充信息',
  no_evidence: '课程资料不足',
  invalid_output: '回答未通过核对',
  model_error: '暂时无法回答',
};

async function onAsk() {
  const q = question.value.trim();
  if (!q || loading.value) return;
  loading.value = true;
  result.value = null;
  try {
    const res = await askQuestion(q);
    result.value = res.data;
  } catch (err) {
    // 错误提示由 request 拦截器统一弹出
  } finally {
    loading.value = false;
  }
}

function onReset() {
  question.value = '';
  result.value = null;
}
</script>

<style scoped>
.qa {
  max-width: 900px;
  margin: 0 auto;
  padding: 32px 16px 60px;
}

.qa-header h1 {
  margin: 0 0 8px;
  font-size: 24px;
  color: #303133;
}

.subtitle {
  margin: 0 0 24px;
  color: #909399;
  font-size: 14px;
}

.qa-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.qa-actions {
  margin-top: 16px;
}

.qa-result {
  margin-top: 24px;
  border-top: 1px dashed #e4e7ed;
  padding-top: 20px;
}

.qa-label {
  font-size: 13px;
  color: #909399;
  margin-bottom: 8px;
}

.qa-answer p {
  margin: 0;
  font-size: 15px;
  line-height: 1.8;
  color: #303133;
  white-space: pre-wrap;
}

.qa-meta {
  margin-top: 16px;
}

.qa-source {
  padding: 10px 14px;
  margin-bottom: 8px;
  border: 1px solid #e1e5ef;
  border-radius: 8px;
  background: #f8f9fc;
}

.qa-source summary {
  cursor: pointer;
  color: #3349b7;
  font-weight: 600;
}

.qa-source-file {
  margin-top: 8px;
  font-size: 13px;
  color: #606266;
  overflow-wrap: anywhere;
}

.qa-source-text {
  margin-top: 6px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.qa-stat {
  margin-top: 8px;
  font-size: 13px;
  color: #606266;
  overflow-wrap: anywhere;
}
</style>
