<template>
  <div class="model-detail">
    <div v-if="loading && !model" class="detail-loading">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!model" class="detail-notfound">
      <el-empty :description="loadError">
        <el-button type="primary" @click="router.push('/models')">返回模型库</el-button>
      </el-empty>
    </div>

    <template v-else>
      <p v-if="loading" class="detail-status" role="status">正在加载模型详情…</p>
      <div class="detail-body" :aria-busy="loading" :inert="loading || undefined">
        <div class="viewer-column">
          <div class="viewer-panel">
            <ModelViewer
              :model-path="viewerPath"
              :subject="model.subject"
              :annotations="model.annotations"
              @annotation-click="onAnnotationClick"
            />
          </div>
          <div v-if="canManage" class="model-file-actions">
            <el-upload
              :auto-upload="false"
              :show-file-list="false"
              :disabled="uploading"
              accept=".glb,.gltf"
              :on-change="onFileChange"
            >
              <el-button type="primary" size="small" :loading="uploading">
                {{ model.model_path ? '切换模型' : '添加模型' }}
              </el-button>
            </el-upload>
            <span class="file-tip">{{ model.model_path ? '已上传模型文件，可点击切换' : '尚未上传模型文件，点击按钮添加后即可 3D 展示' }}</span>
          </div>
        </div>

        <div class="info-panel">
          <div class="info-header">
            <h1>{{ model.name }}</h1>
            <el-tag :type="auditInfo(model.audit_status).type" size="large">
              {{ auditInfo(model.audit_status).label }}
            </el-tag>
          </div>

          <el-descriptions :column="1" border class="info-desc">
            <el-descriptions-item label="学科">{{ subjectLabel(model.subject) }}</el-descriptions-item>
            <el-descriptions-item label="年级">{{ model.grade || '—' }}</el-descriptions-item>
            <el-descriptions-item label="描述">{{ model.prompt_text || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatTime(model.created_at) }}</el-descriptions-item>
          </el-descriptions>

          <div v-if="model.reject_reason" class="reject-reason">
            <span class="reject-label">拒绝原因：</span>{{ model.reject_reason }}
          </div>

          <div class="audit-actions">
            <template v-if="canManage && model.audit_status === 'pending'">
              <el-button type="success" @click="onApprove">批准</el-button>
              <el-button type="danger" @click="onReject">拒绝</el-button>
            </template>
            <el-button v-else @click="router.push('/models')">返回模型库</el-button>
          </div>

          <div class="annotations">
            <h3>标注与讲解</h3>
            <div v-if="model.annotations.length === 0" class="anno-empty">暂无标注</div>
            <div
              v-for="anno in model.annotations"
              :key="anno.anno_id"
              class="anno-item"
              :class="{ active: activeAnnotation && activeAnnotation.anno_id === anno.anno_id }"
              @click="onAnnotationClick(anno)"
            >
              <span class="anno-name">📍 {{ anno.name }}</span>
              <span class="anno-desc">{{ anno.description }}</span>
            </div>
          </div>
        </div>
      </div>
      <ModelExplanation
        v-if="!loading"
        :key="`${model.model_id}:${activeAnnotation?.anno_id || ''}`"
        :model-id="model.model_id"
        :annotation="activeAnnotation"
      />
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { getModelById, auditModel, uploadModelFile } from '../api/model';
import { subjectLabel, auditInfo } from '../utils/constants';
import ModelViewer from '../components/ModelViewer.vue';
import ModelExplanation from '../components/ModelExplanation.vue';
import { useUserStore } from '../stores/user';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const model = ref(null);
const loading = ref(true);
const loadError = ref('');
const activeAnnotation = ref(null);
const uploading = ref(false);
const fileRevision = ref('');
const canManage = computed(() => user.isTeacher && model.value?.user_id === user.user?.user_id);
const viewerPath = computed(() => {
  const path = model.value?.model_path || '';
  return path && fileRevision.value ? `${path}?v=${fileRevision.value}` : path;
});
let requestVersion = 0;

const MAX_FILE_SIZE_MB = 30;

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function load() {
  const version = ++requestVersion;
  const id = route.params.id;
  loading.value = true;
  try {
    const res = await getModelById(id);
    if (version !== requestVersion) return;
    if (model.value?.model_id !== id) {
      fileRevision.value = '';
      activeAnnotation.value = null;
    }
    model.value = res.data;
  } catch (e) {
    if (version !== requestVersion) return;
    model.value = null;
    loadError.value = e.response?.status === 404 ? '模型不存在或尚未发布' : '模型详情加载失败';
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

function onAnnotationClick(anno) {
  activeAnnotation.value = activeAnnotation.value?.anno_id === anno.anno_id ? null : anno;
}

// 上传/切换模型文件：校验格式与大小后提交，成功后刷新详情重新加载模型
async function onFileChange(uploadFile) {
  const raw = uploadFile.raw;
  if (!raw || uploading.value || !canManage.value) return;
  const id = model.value.model_id;
  const replacing = Boolean(model.value.model_path);
  const isModel = /\.(glb|gltf)$/i.test(uploadFile.name || '');
  const isLt30M = raw.size / 1024 / 1024 <= MAX_FILE_SIZE_MB;

  if (!isModel) {
    ElMessage.error('仅支持 .glb / .gltf 格式的 3D 模型文件');
    return;
  }
  if (!isLt30M) {
    ElMessage.error(`模型文件大小不能超过 ${MAX_FILE_SIZE_MB}MB`);
    return;
  }

  uploading.value = true;
  try {
    const formData = new FormData();
    formData.append('file', raw, raw.name);
    const { data } = await uploadModelFile(id, formData);
    if (route.params.id === id && model.value?.model_id === id) {
      const samePath = model.value.model_path === data.model_path;
      model.value = { ...model.value, ...data };
      fileRevision.value = samePath ? Date.now().toString(36) : '';
      ElMessage.success(replacing ? '模型文件已切换' : '模型文件已添加');
    }
  } catch (e) {
    /* 错误提示已由拦截器统一处理 */
  } finally {
    uploading.value = false;
  }
}

async function onApprove() {
  const id = model.value.model_id;
  try {
    await ElMessageBox.confirm('确认批准该模型吗？', '审核确认', { type: 'warning' });
  } catch (e) {
    return; // 用户取消
  }
  try {
    await auditModel(id, { action: 'approve' });
    ElMessage.success('审核成功');
    if (route.params.id === id) load();
  } catch (e) {
    /* 错误提示已由拦截器统一处理 */
  }
}

async function onReject() {
  const id = model.value.model_id;
  let reason;
  try {
    const res = await ElMessageBox.prompt('请输入拒绝原因', '拒绝模型', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputValidator: (v) => (v && v.trim() ? true : '拒绝原因不能为空'),
    });
    reason = res.value;
  } catch (e) {
    return; // 用户取消
  }
  try {
    await auditModel(id, { action: 'reject', reject_reason: reason });
    ElMessage.success('已拒绝该模型');
    if (route.params.id === id) load();
  } catch (e) {
    /* 错误提示已由拦截器统一处理 */
  }
}

watch(() => route.params.id, (id) => {
  if (route.name === 'model-detail' && id) load();
}, { immediate: true });
onBeforeUnmount(() => { requestVersion++; });
</script>

<style scoped>
.model-detail {
  padding: 8px 0;
}

.detail-status {
  margin-bottom: 8px;
  color: #606266;
}

.detail-body {
  display: grid;
  grid-template-columns: 1fr 360px;
  gap: 20px;
}

.viewer-column {
  min-width: 0;
}

.viewer-panel {
  height: 560px;
}

.model-file-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}

.file-tip {
  color: #909399;
  font-size: 12px;
}

/* 窄屏适配：信息面板移到 3D 视图下方 */
@media (max-width: 900px) {
  .detail-body {
    grid-template-columns: 1fr;
  }

  .viewer-panel {
    height: 420px;
  }
}

.info-panel {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.info-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.info-header h1 {
  font-size: 20px;
}

.info-desc {
  margin-bottom: 16px;
}

.reject-reason {
  background: #fef0f0;
  color: #f56c6c;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 16px;
  font-size: 13px;
}

.reject-label {
  font-weight: 600;
}

.audit-actions {
  margin-bottom: 20px;
  display: flex;
  gap: 12px;
}

.annotations h3 {
  font-size: 15px;
  margin-bottom: 12px;
}

.anno-empty {
  color: #909399;
  font-size: 13px;
}

.anno-item {
  padding: 10px 12px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  margin-bottom: 8px;
  cursor: pointer;
  transition: border-color 0.2s;
}

.anno-item.active {
  border-color: var(--edu-primary);
  background: var(--edu-primary-light-9);
}

.anno-name {
  display: block;
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 4px;
}

.anno-desc {
  display: block;
  font-size: 12px;
  color: #606266;
  line-height: 1.5;
}
</style>
