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
          <h2 class="viewer-title">模型预览</h2>
          <div class="viewer-panel model-preview" :class="modelColorClass(model.model_id)">
            <ModelViewer
              v-if="viewerPath" :key="model.model_id"
              :model-path="viewerPath"
              :subject="model.subject"
              :annotations="model.annotations"
              @annotation-click="onAnnotationClick"
            />
            <el-empty v-else description="模型文件尚未就绪" />
          </div>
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
          <el-button size="small" type="primary" plain @click="lectureManagerOpen = true">管理讲义</el-button>
          <el-button v-if="model.task_id && !model.model_path" size="small" :loading="checkingTask" @click="checkGeneration">
            查询生成进度
          </el-button>
          <span v-if="model.model_path" class="file-tip">已绑定知识讲义，请选用与讲义内容一致的模型文件。</span>
          <ModelLectureManager :key="model.model_id" v-model="lectureManagerOpen"
            :model-id="model.model_id" :lectures="lectures" @updated="onLecturesUpdated" />
        </div>

        <aside class="detail-sidebar" aria-label="模型资料">
          <section class="info-panel">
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
              <el-descriptions-item label="知识讲义">
                <ul class="lecture-names">
                  <li v-for="lecture in lectures" :key="lecture.id">{{ lecture.filename }}</li>
                </ul>
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatTime(model.created_at) }}</el-descriptions-item>
            </el-descriptions>

            <div v-if="model.reject_reason" class="reject-reason">
              <span class="reject-label">拒绝原因：</span>{{ model.reject_reason }}
            </div>

            <div class="audit-actions">
              <template v-if="canManage && model.audit_status === 'pending'">
                <el-button type="success" :disabled="!model.model_path" @click="onApprove">批准</el-button>
                <el-button type="danger" @click="onReject">拒绝</el-button>
              </template>
              <el-button v-else @click="router.push('/models')">返回模型库</el-button>
            </div>
          </section>
          <section class="annotations" aria-labelledby="annotations-title">
            <div class="annotations-heading">
              <h2 id="annotations-title">标注与讲解<span v-if="model.annotations.length" class="annotation-count">{{ model.annotations.length }} 条</span></h2>
              <el-button v-if="canManage && !annotationFormOpen" size="small" type="primary" plain @click="openAnnotationForm">
                ＋ 添加标注
              </el-button>
            </div>
            <el-form v-if="annotationFormOpen && canManage" class="annotation-form" label-position="top"
              :disabled="savingAnnotation" @submit.prevent="onSaveAnnotation">
              <el-form-item label="部位标注" required>
                <el-input ref="annotationNameField" v-model="annotationName" maxlength="50" placeholder="例如：地幔" />
              </el-form-item>
              <el-form-item label="知识讲解" required>
                <el-input v-model="annotationText" type="textarea" :rows="4" maxlength="1600" show-word-limit
                  placeholder="填写该部位对应的知识内容" />
              </el-form-item>
              <div class="annotation-form-actions">
                <el-button :disabled="savingAnnotation" @click="annotationFormOpen = false">取消</el-button>
                <el-button type="primary" native-type="submit" :loading="savingAnnotation"
                  :disabled="!annotationName.trim() || !annotationText.trim()">保存标注</el-button>
              </div>
            </el-form>
            <p v-if="model.annotations.length === 0 && !annotationFormOpen" class="anno-empty">暂无标注</p>
            <ul v-if="model.annotations.length" class="anno-list">
              <li v-for="anno in model.annotations" :key="anno.anno_id" class="anno-item"
                :class="{ active: activeAnnotation?.anno_id === anno.anno_id }">
                <button type="button" class="anno-select" :aria-pressed="activeAnnotation?.anno_id === anno.anno_id"
                  @click="onAnnotationClick(anno)">
                  <span class="anno-name">{{ anno.name }}</span>
                  <span v-if="anno.description" class="anno-desc">{{ anno.description }}</span>
                </button>
                <el-button v-if="canManage" type="danger" text size="small" :aria-label="`删除标注 ${anno.name}`"
                  :loading="deletingAnnotation === anno.anno_id" :disabled="!!deletingAnnotation || savingAnnotation"
                  @click="onDeleteAnnotation(anno)">删除</el-button>
              </li>
            </ul>
          </section>
        </aside>
        <div class="knowledge-dock">
          <button ref="knowledgeButton" class="knowledge-trigger" type="button"
            aria-controls="model-knowledge-panel" :aria-expanded="explanationOpen" @click="toggleExplanation">
            <span>知识讲解</span><span class="knowledge-arrow" aria-hidden="true">↗</span>
          </button>
          <section v-if="explanationOpen && !loading" id="model-knowledge-panel" class="knowledge-panel"
            aria-labelledby="model-knowledge-title" @keydown.esc.stop="toggleExplanation">
            <header>
              <h2 id="model-knowledge-title">模型知识讲解</h2>
              <button ref="closeKnowledgeButton" class="knowledge-close" type="button" aria-label="关闭知识讲解" @click="toggleExplanation">×</button>
            </header>
            <ModelExplanation :key="`${model.model_id}:${activeAnnotation?.anno_id || ''}:${lectureRevision}`"
              :model-id="model.model_id" :model-name="model.name" :lectures="lectures" :annotation="activeAnnotation" />
          </section>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { getModelById, auditModel, uploadModelFile, addModelAnnotation, deleteModelAnnotation } from '../api/model';
import { getGenerateTask } from '../api/generate';
import { subjectLabel, auditInfo, modelColorClass } from '../utils/constants';
import ModelViewer from '../components/ModelViewer.vue';
import ModelExplanation from '../components/ModelExplanation.vue';
import ModelLectureManager from '../components/ModelLectureManager.vue';
import { useUserStore } from '../stores/user';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const model = ref(null);
const loading = ref(true);
const loadError = ref('');
const activeAnnotation = ref(null);
const annotationFormOpen = ref(false);
const annotationNameField = ref(null);
const annotationName = ref('');
const annotationText = ref('');
const savingAnnotation = ref(false);
const deletingAnnotation = ref('');
const uploading = ref(false);
const checkingTask = ref(false);
const explanationOpen = ref(false);
const lectureManagerOpen = ref(false);
const lectureRevision = ref(0);
const knowledgeButton = ref(null);
const closeKnowledgeButton = ref(null);
const fileRevision = ref('');
const canManage = computed(() => user.isTeacher && model.value?.user_id === user.user?.user_id);
const lectures = computed(() => model.value?.lectures
  ?? (model.value?.lecture ? [{ ...model.value.lecture, id: 'original' }] : []));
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
  if (model.value?.model_id !== id) {
    explanationOpen.value = false;
    annotationFormOpen.value = false;
    lectureManagerOpen.value = false;
  }
  loading.value = true;
  try {
    const res = await getModelById(id);
    if (version !== requestVersion) return;
    if (model.value?.model_id !== id) {
      fileRevision.value = '';
      activeAnnotation.value = null;
    } else if (activeAnnotation.value) {
      activeAnnotation.value = res.data.annotations.find(anno => anno.anno_id === activeAnnotation.value.anno_id) || null;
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

function onLecturesUpdated(id, data) {
  if (route.params.id !== id || model.value?.model_id !== id) return;
  model.value = { ...model.value, ...data };
  lectureRevision.value++;
}

function onAnnotationClick(anno) {
  activeAnnotation.value = activeAnnotation.value?.anno_id === anno.anno_id ? null : anno;
}

async function openAnnotationForm() {
  annotationName.value = '';
  annotationText.value = '';
  annotationFormOpen.value = true;
  await nextTick();
  annotationNameField.value?.focus();
}

async function onSaveAnnotation() {
  if (!canManage.value || savingAnnotation.value) return;
  const name = annotationName.value.trim();
  const description = annotationText.value.trim();
  if (!name || !description) return;
  const id = model.value.model_id;
  savingAnnotation.value = true;
  try {
    const { data } = await addModelAnnotation(id, { name, description });
    if (route.params.id === id && model.value?.model_id === id) {
      model.value.annotations = [...model.value.annotations, data];
      activeAnnotation.value = data;
      annotationFormOpen.value = false;
      ElMessage.success('标注已添加');
    }
  } catch {
    // 由请求拦截器显示错误，保留输入以便重试。
  } finally {
    savingAnnotation.value = false;
  }
}

async function onDeleteAnnotation(anno) {
  if (!canManage.value || deletingAnnotation.value) return;
  const id = model.value.model_id;
  deletingAnnotation.value = anno.anno_id;
  try {
    await ElMessageBox.confirm(`删除「${anno.name}」的标注和讲解？`, '删除标注', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消',
    });
    if (route.params.id !== id) return;
    await deleteModelAnnotation(id, anno.anno_id);
    if (route.params.id === id && model.value?.model_id === id) {
      model.value.annotations = model.value.annotations.filter(item => item.anno_id !== anno.anno_id);
      if (activeAnnotation.value?.anno_id === anno.anno_id) activeAnnotation.value = null;
      ElMessage.success('标注已删除');
    }
  } catch {
    // 用户取消，或请求拦截器已显示错误。
  } finally {
    deletingAnnotation.value = '';
  }
}

async function toggleExplanation() {
  explanationOpen.value = !explanationOpen.value;
  await nextTick();
  if (explanationOpen.value) closeKnowledgeButton.value?.focus();
  else knowledgeButton.value?.focus();
}

async function checkGeneration() {
  const { task_id: taskId, model_id: modelId } = model.value;
  checkingTask.value = true;
  try {
    const { data } = await getGenerateTask(taskId);
    if (route.params.id !== modelId) return;
    if (data.status === 'success') await load();
    else if (['failed', 'cancelled'].includes(data.status)) ElMessage.error(data.error_message || '生成未完成，可上传现有模型文件');
    else ElMessage.info(`模型生成中（${data.progress}%）`);
  } catch {
    // 错误提示由请求拦截器处理。
  } finally {
    checkingTask.value = false;
  }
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

.viewer-title {
  margin-bottom: 12px;
  font-size: 17px;
}
.knowledge-dock {
  grid-area: knowledge;
  position: relative;
  display: flex;
  justify-content: flex-end;
}
.knowledge-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 8px 12px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #184b3d;
  background: linear-gradient(155deg, #e3f6e9, #bee4d2);
  border: 1px solid #95c4af;
  border-radius: 6px;
  box-shadow: 0 2px 0 #96bcac, 0 4px 9px #235c3f22;
  cursor: pointer;
}
.knowledge-trigger::before {
  content: '';
  position: absolute;
  top: -5px;
  left: 14px;
  width: 27px;
  height: 8px;
  background: repeating-linear-gradient(125deg, #80c3ddbb 0 5px, #bce6f2db 5px 10px);
  transform: rotate(-7deg);
  pointer-events: none;
}
.knowledge-trigger:hover, .knowledge-trigger[aria-expanded='true'] { background: #b7dfcc; }
.knowledge-arrow { display: grid; place-items: center; width: 23px; height: 23px; border-radius: 50%; background: #f6fffa; }
.knowledge-panel {
  position: absolute;
  z-index: 10;
  right: 0;
  bottom: calc(100% + 12px);
  width: 100%;
  max-height: 66dvh;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 18px;
  background: var(--edu-surface);
  border: 1px solid #aacbbc;
  border-radius: 10px;
  box-shadow: 0 9px 25px #203e3438;
}
.knowledge-panel header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.knowledge-panel h2 { font-size: 1.1rem; }
.knowledge-close { flex: none; width: 32px; height: 32px; font-size: 22px; color: #184b3d; background: #e8f4ed; border: 0; border-radius: 6px; cursor: pointer; }

.detail-status {
  margin-bottom: 8px;
  color: #606266;
}

.detail-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 360px);
  grid-template-areas:
    'viewer sidebar'
    'file-actions knowledge';
  align-items: start;
  column-gap: 20px;
}

.viewer-column {
  grid-area: viewer;
  min-width: 0;
}

.detail-sidebar { grid-area: sidebar; display: grid; gap: 16px; min-width: 0; }

.viewer-panel {
  height: 560px;
  border-radius: 8px;
}

.annotation-form { margin-bottom: 12px; padding: 12px; border-radius: 8px; background: #f3f5f9; }
.annotation-form-actions { display: flex; justify-content: flex-end; }

.model-file-actions {
  grid-area: file-actions;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.model-file-actions, .knowledge-dock {
  align-self: center;
  margin-top: 12px;
}
.model-file-actions .el-button + .el-button { margin-left: 0; }
.lecture-names { margin: 0; padding: 0; list-style: none; overflow-wrap: anywhere; }

.file-tip {
  color: #909399;
  font-size: 12px;
}

@media (max-width: 900px) {
  .detail-body {
    grid-template-columns: 1fr;
    grid-template-areas: 'viewer' 'file-actions' 'sidebar' 'knowledge';
  }

  .detail-sidebar { margin-top: 20px; }
  .viewer-panel { height: 420px; }
}

.info-panel, .annotations {
  background: var(--edu-surface);
  border: 1px solid var(--edu-line);
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  overflow-wrap: anywhere;
}

.info-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
  display: flex;
  gap: 12px;
}

.annotations-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.annotations h2 { font-size: 16px; }
.annotation-count { margin-left: 8px; color: var(--edu-muted); font-size: 12px; font-weight: 400; }

.anno-empty {
  color: #909399;
  font-size: 13px;
}

.anno-item {
  display: flex;
  align-items: flex-start;
  padding: 4px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  margin-bottom: 8px;
  transition: border-color 0.2s;
}

.anno-list { list-style: none; padding: 0; }
.anno-select {
  flex: 1;
  min-width: 0;
  padding: 6px 8px;
  text-align: left;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.anno-select:hover .anno-name { color: var(--edu-primary); }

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
  white-space: pre-wrap;
}
</style>
