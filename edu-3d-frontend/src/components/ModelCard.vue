<template>
  <div class="model-card" @click="goDetail">
    <div class="model-thumb" :style="{ background: thumbColor }">
      <span class="thumb-icon">🧊</span>
    </div>
    <div class="model-body">
      <div class="model-name">{{ model.name }}</div>
      <div class="model-meta">
        <el-tag size="small" type="info">{{ subjectLabel(model.subject) }}</el-tag>
        <el-tag v-if="model.grade" size="small" type="info" effect="plain">{{ model.grade }}</el-tag>
      </div>
      <div class="model-status">
        <el-tag size="small" :type="auditInfo(model.audit_status).type">
          {{ auditInfo(model.audit_status).label }}
        </el-tag>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { subjectLabel, auditInfo } from '../utils/constants';

const props = defineProps({
  model: { type: Object, required: true },
});

const router = useRouter();

const THUMB_COLORS = ['#EFF0FF', '#f0f9eb', '#fdf6ec', '#fef0f0', '#f4f4f5'];
const thumbColor = THUMB_COLORS[props.model.model_id.length % THUMB_COLORS.length];

function goDetail() {
  router.push(`/models/${props.model.model_id}`);
}
</script>

<style scoped>
.model-card {
  background: #fff;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 0.2s, transform 0.2s;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.model-card:hover {
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
  transform: translateY(-2px);
}

.model-thumb {
  height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.thumb-icon {
  font-size: 48px;
}

.model-body {
  padding: 14px 16px 16px;
}

.model-name {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 10px;
  color: #303133;
}

.model-meta {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.model-status {
  display: flex;
}
</style>
