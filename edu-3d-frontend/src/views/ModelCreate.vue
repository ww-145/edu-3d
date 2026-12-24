<template>
  <div class="model-create">
    <div class="create-header">
      <h1>创建模型</h1>
      <el-button @click="router.push({ name: 'model-list' })">返回模型库</el-button>
    </div>

    <div class="create-card">
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        :validate-on-rule-change="false"
        :disabled="busy"
        label-width="120px"
        @submit.prevent="submit"
      >
        <el-form-item label="创建方式" required>
          <el-radio-group v-model="method" aria-label="创建方式" @change="clearFeedback">
            <el-radio-button value="ai">AI 创建</el-radio-button>
            <el-radio-button value="manual">手动创建</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item v-if="isAi" label="生成方式" required>
          <el-radio-group v-model="generationMode" aria-label="生成方式" @change="clearFeedback">
            <el-radio-button value="text">文字生成</el-radio-button>
            <el-radio-button value="image">图片生成</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item v-else label="模型名称" prop="name">
          <el-input v-model="form.name" :validate-event="false" placeholder="如：人体心脏结构" maxlength="100" show-word-limit />
        </el-form-item>

        <el-form-item v-if="isAi" :key="generationMode" :label="isImageMode ? '补充描述（选填）' : '模型描述'" prop="prompt">
          <el-input
            v-model="form.prompt"
            :validate-event="false"
            type="textarea"
            :rows="4"
            maxlength="200"
            show-word-limit
            :placeholder="isImageMode ? '补充说明希望生成的模型效果' : '如：人体心脏结构，包含心房、心室、瓣膜和主要血管'"
          />
        </el-form-item>

        <el-form-item v-else label="模型描述（选填）" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="4" maxlength="500" show-word-limit />
        </el-form-item>

        <el-form-item v-if="uploadSpec" :key="uploadSpec.field" :label="uploadSpec.label" required>
          <el-upload
            v-model:file-list="uploadedFiles"
            class="asset-upload"
            drag
            :auto-upload="false"
            :limit="1"
            :accept="uploadSpec.accept"
            :on-change="validateUpload"
            :on-exceed="onUploadExceed"
          >
            <div class="el-upload__text">拖拽文件到此处，或<em>点击选择</em></div>
            <template #tip>
              <div class="el-upload__tip">{{ uploadSpec.hint }}</div>
            </template>
          </el-upload>
        </el-form-item>

        <el-form-item label="学科" prop="subject">
          <el-select v-model="form.subject" :validate-event="false" placeholder="请选择学科" class="full-width">
            <el-option v-for="subject in SUBJECTS" :key="subject.value" :label="subject.label" :value="subject.value" />
          </el-select>
        </el-form-item>

        <el-form-item label="年级（选填）" prop="grade">
          <el-select v-model="form.grade" placeholder="请选择年级" clearable class="full-width">
            <el-option v-for="grade in GRADES" :key="grade" :label="grade" :value="grade" />
          </el-select>
        </el-form-item>

        <el-form-item label="知识讲义" for="model-lecture" required>
          <LectureUpload v-model="lectureFile" :disabled="busy" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" native-type="submit" :loading="submitting" :disabled="isAi && !!waitingTask">
            {{ generating ? '生成中…' : isAi ? '生成模型' : '创建模型' }}
          </el-button>
          <el-button @click="resetForm">重置</el-button>
        </el-form-item>
      </el-form>

      <section v-if="generating" class="generation-progress" aria-label="模型生成进度">
        <el-progress :percentage="progress" />
        <p role="status">{{ progressMessage }}</p>
        <el-button text type="primary" @click="cancelWaiting">取消等待</el-button>
        <el-button v-if="waitingModelId" text @click="openWaitingModel">查看模型详情</el-button>
      </section>

      <section v-if="generationNotice" class="generation-feedback">
        <el-alert :title="generationNotice" :type="waitingTask ? 'info' : 'error'" :closable="false" show-icon />
        <el-button v-if="waitingTask" class="resume-button" type="primary" @click="pollTask(waitingTask)">继续查询</el-button>
        <el-button v-if="waitingModelId" text @click="openWaitingModel">查看模型详情</el-button>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import LectureUpload from '../components/LectureUpload.vue';
import { createModel } from '../api/model';
import { createImageTo3d, createTextTo3d, getGenerateTask } from '../api/generate';
import { SUBJECTS } from '../utils/constants';

const GRADES = ['初一', '初二', '初三', '高一', '高二', '高三'];
const POLL_INTERVAL = 3000;
const SLOW_POLL_INTERVAL = 7000;
const POLL_TIMEOUT = 10 * 60 * 1000;
const POLL_REQUEST_TIMEOUT = 60 * 1000;
const modelUpload = {
  label: '模型文件', field: 'file', accept: '.glb,.gltf', pattern: /\.(glb|gltf)$/i, maxMb: 30,
  hint: '支持 30 MB 以内的 .glb 或 .gltf 单文件。请将纹理和缓冲区嵌入模型文件。',
};
const imageUpload = {
  label: '参考图片', field: 'image', accept: 'image/jpeg,image/png,image/webp', pattern: /\.(jpe?g|png|webp)$/i, maxMb: 10,
  hint: '支持 10 MB 以内的 JPG、PNG 或 WebP 图片。',
};

const router = useRouter();
const route = useRoute();
const formRef = ref(null);
const method = ref(route.query.method === 'ai' ? 'ai' : 'manual');
const generationMode = ref('text');
const lectureFile = ref(null);
const modelFiles = ref([]);
const imageFiles = ref([]);
const submitting = ref(false);
const generating = ref(false);
const progress = ref(0);
const progressMessage = ref('');
const generationNotice = ref('');
const waitingTask = ref('');
const waitingModelId = ref('');
let pollController;
let pollTimer;
let disposed = false;

const form = reactive({ name: '', description: '', prompt: '', subject: '', grade: '' });
const isAi = computed(() => method.value === 'ai');
const isImageMode = computed(() => isAi.value && generationMode.value === 'image');
const busy = computed(() => submitting.value || generating.value);
const uploadSpec = computed(() => isAi.value ? (isImageMode.value ? imageUpload : null) : modelUpload);
const uploadedFiles = computed({
  get: () => isImageMode.value ? imageFiles.value : modelFiles.value,
  set: files => {
    if (isImageMode.value) imageFiles.value = files;
    else modelFiles.value = files;
  },
});

const rules = computed(() => ({
  name: [{ required: true, whitespace: true, message: '请输入模型名称' }],
  subject: [{ required: true, message: '请选择学科' }],
  prompt: isAi.value && generationMode.value === 'text' ? [{
    required: true,
    min: 5,
    max: 200,
    transform: value => value.trim(),
    message: '请输入 5–200 个字符的模型描述',
  }] : [],
}));

function validateUpload(file, files) {
  const spec = uploadSpec.value;
  const raw = file.raw;
  if (!spec || !raw) return;
  const matchesType = spec.pattern.test(file.name)
    || (spec === imageUpload && spec.accept.split(',').includes(raw.type));
  if (matchesType && raw.size > 0 && raw.size <= spec.maxMb * 1024 * 1024) return;
  uploadedFiles.value = files.filter(item => item.uid !== file.uid);
  ElMessage.error(spec.hint);
}

function onUploadExceed() {
  ElMessage.warning(`请先移除已选${uploadSpec.value.label}`);
}

function clearFeedback() {
  generationNotice.value = '';
  waitingTask.value = '';
  waitingModelId.value = '';
  formRef.value?.clearValidate();
}

watch(() => route.query.method, value => {
  if (!busy.value && value === 'ai') {
    method.value = 'ai';
    clearFeedback();
  }
});

function resetForm() {
  Object.assign(form, { name: '', description: '', prompt: '', subject: '', grade: '' });
  lectureFile.value = null;
  modelFiles.value = [];
  imageFiles.value = [];
  clearFeedback();
}

function stopPolling() {
  clearTimeout(pollTimer);
  pollController?.abort();
  pollController = undefined;
  generating.value = false;
}

function cancelWaiting() {
  stopPolling();
  generationNotice.value = '已暂停查询。生成任务仍在后台运行，稍后可以继续查询。';
}

function openWaitingModel() {
  router.push({ name: 'model-detail', params: { id: waitingModelId.value } });
}

function pollTask(taskId, { starting = false } = {}) {
  stopPolling();
  const controller = new AbortController();
  pollController = controller;
  const startedAt = Date.now();
  const deadline = startedAt + POLL_TIMEOUT;
  waitingTask.value = taskId;
  generating.value = true;
  if (starting) progress.value = 0;
  progressMessage.value = starting ? '任务已提交，等待生成…' : '正在查询生成进度…';
  generationNotice.value = '';

  function schedule(delay) {
    pollTimer = setTimeout(poll, Math.max(0, Math.min(delay, deadline - Date.now())));
  }

  const poll = async () => {
    try {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        stopPolling();
        generationNotice.value = '自动查询已暂停。可以继续查询同一个任务，或稍后在模型详情页查看。';
        return;
      }
      const { data } = await getGenerateTask(taskId, {
        signal: controller.signal, timeout: Math.min(POLL_REQUEST_TIMEOUT, remaining), silent: true,
      });
      if (controller.signal.aborted) return;
      if (data.status === 'success') {
        stopPolling();
        waitingTask.value = '';
        waitingModelId.value = '';
        ElMessage.success('模型生成成功');
        router.push({ name: 'model-detail', params: { id: data.model_id } });
      } else if (['failed', 'cancelled'].includes(data.status)) {
        stopPolling();
        waitingTask.value = '';
        generationNotice.value = data.error_message || (data.status === 'cancelled' ? '生成任务已取消。' : '生成任务失败，可以重新提交。');
      } else {
        progress.value = Math.max(progress.value, Number(data.progress) || 0);
        progressMessage.value = data.status === 'queued' ? '正在排队，生成开始后会自动更新进度。'
          : `正在生成模型，进度 ${progress.value}%。`;
        schedule(Date.now() - startedAt < 60000 ? POLL_INTERVAL : SLOW_POLL_INTERVAL);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error.response?.status;
      if (!status || status === 429 || status >= 500) {
        progressMessage.value = '暂时无法查询进度，正在自动重试…';
        schedule(SLOW_POLL_INTERVAL);
        return;
      }
      stopPolling();
      if (status === 404) waitingTask.value = '';
      generationNotice.value = error.response?.data?.message || '无法查询生成进度，请稍后再试。';
    }
  };
  schedule(starting ? POLL_INTERVAL : 0);
}

async function submit() {
  if (!formRef.value || busy.value || (isAi.value && waitingTask.value)) return;
  submitting.value = true;
  try {
    if (!await formRef.value.validate().catch(() => false) || disposed) return;
    const asset = uploadSpec.value && uploadedFiles.value[0]?.raw;
    if (uploadSpec.value && !asset) {
      ElMessage.warning(`请上传${uploadSpec.value.label}`);
      return;
    }
    if (!lectureFile.value) {
      ElMessage.warning('请上传模型知识讲义');
      return;
    }

    clearFeedback();
    const data = new FormData();
    data.append('lecture', lectureFile.value);
    data.append('subject', form.subject);
    if (form.grade) data.append('grade', form.grade);
    if (asset) data.append(uploadSpec.value.field, asset);

    if (isAi.value) {
      if (form.prompt.trim()) data.append('prompt', form.prompt.trim());
      const create = isImageMode.value ? createImageTo3d : createTextTo3d;
      const { data: task } = await create(data);
      if (disposed) return;
      if (task?.task_id) {
        waitingModelId.value = task.model_id || '';
        pollTask(task.task_id, { starting: true });
      } else generationNotice.value = '创建生成任务失败，请重新提交。';
      return;
    }

    data.append('name', form.name.trim());
    if (form.description.trim()) data.append('prompt_text', form.description.trim());
    const { data: model } = await createModel(data);
    if (disposed) return;
    ElMessage.success('创建成功');
    router.push({ name: 'model-detail', params: { id: model.model_id } });
  } catch {
    // The shared request handler displays upload and submission failures.
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => {
  disposed = true;
  stopPolling();
});
</script>

<style scoped>
.model-create { max-width: 1000px; margin: 0 auto; }
.create-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
.create-header h1 { font-size: clamp(23px, 3vw, 31px); }
.create-card {
  background: var(--edu-surface);
  border: 1px solid var(--edu-line);
  border-radius: 12px;
  padding: 32px;
  margin: 0 auto;
  box-shadow: 0 1px 4px rgb(0 0 0 / 6%);
}
.full-width, .asset-upload { width: 100%; }
.asset-upload :deep(.el-upload-dragger) { padding: 23px 14px; background: #f2f5fc; }
.asset-upload .el-upload__text em { color: var(--edu-primary); font-style: normal; }
.asset-upload .el-upload__tip { color: #606266; font-size: 12px; line-height: 1.5; }
.generation-progress, .generation-feedback { margin-top: 20px; }
.generation-progress { padding: 16px; border-radius: 8px; background: var(--edu-primary-light-9); }
.generation-progress p { margin-top: 8px; font-size: 14px; }
.resume-button { margin-top: 12px; }
@media (max-width: 600px) {
  .create-card { padding: 20px 16px; }
  .create-card :deep(.el-form-item) { display: block; }
  .create-card :deep(.el-form-item__label) { justify-content: flex-start; width: auto !important; }
  .create-card :deep(.el-form-item__content) { margin-left: 0 !important; }
}
</style>
