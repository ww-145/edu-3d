<template>
  <div class="generate">
    <div class="generate-header">
      <h1>AI 生成模型</h1>
      <p class="subtitle">输入文字描述或上传参考图片，AI 生成可交互的 3D 教学模型</p>
    </div>

    <div class="generate-card">
      <el-radio-group v-model="mode" class="mode-switch" :disabled="generating || submitting" @change="onModeChange">
        <el-radio-button value="text">文字生成</el-radio-button>
        <el-radio-button value="image">图片生成</el-radio-button>
      </el-radio-group>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
        @submit.prevent="onSubmit"
      >
        <el-form-item v-if="mode === 'image'" label="参考图片" prop="image">
          <el-upload
            ref="uploadRef"
            class="image-uploader"
            drag
            :auto-upload="false"
            :limit="1"
            :file-list="fileList"
            accept="image/jpeg,image/png,image/webp"
            :on-change="onImageChange"
            :on-remove="onImageRemove"
            :on-exceed="onImageExceed"
            :disabled="generating"
          >
            <div class="el-upload__text">拖拽图片到此处，或<em>点击选择图片</em></div>
            <template #tip>
              <div class="el-upload__tip">
                支持 JPG/PNG/WebP 格式，不超过 10MB；AI 将根据图片内容生成对应的 3D 教学模型
              </div>
            </template>
          </el-upload>
        </el-form-item>

        <el-form-item :label="mode === 'image' ? '描述（选填）' : '描述'" prop="prompt">
          <el-input
            v-model="form.prompt"
            type="textarea"
            :rows="5"
            :placeholder="mode === 'image'
              ? '选填：补充说明期望的模型效果，如：用于课堂展示的人体心脏结构模型'
              : '例如：人体心脏结构，包含心房、心室、瓣膜和主要血管'"
            maxlength="200"
            show-word-limit
            :disabled="generating"
          />
        </el-form-item>

        <div class="form-row">
          <el-form-item label="学科" prop="subject">
            <el-select v-model="form.subject" placeholder="请选择学科" class="w-160" :disabled="generating">
              <el-option v-for="s in SUBJECTS" :key="s.value" :label="s.label" :value="s.value" />
            </el-select>
          </el-form-item>

          <el-form-item label="年级" prop="grade">
            <el-select v-model="form.grade" placeholder="选填" clearable class="w-160" :disabled="generating">
              <el-option v-for="g in GRADES" :key="g" :label="g" :value="g" />
            </el-select>
          </el-form-item>
        </div>

        <el-form-item label="知识讲义" for="model-lecture" required>
          <LectureUpload v-model="lectureFile" :disabled="generating || submitting" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" size="large" :loading="submitting" :disabled="generating" @click="onSubmit">
            {{ generating ? '生成中...' : '生成模型' }}
          </el-button>
          <el-button size="large" :disabled="generating || submitting" @click="resetForm">重置</el-button>
        </el-form-item>
      </el-form>

      <!-- 生成进度展示 -->
      <div v-if="generating" class="generating-panel">
        <el-progress :percentage="progress" :stroke-width="14" text-inside />
        <p class="gen-status">
          {{ statusText }}
          <span class="gen-tip">（生成约需 15-30 秒，请稍候）</span>
        </p>
        <el-button v-if="elapsedVisible" text type="primary" @click="cancelPolling">
          取消等待（任务仍在后台继续）
        </el-button>
      </div>

      <!-- 失败提示 -->
      <div v-if="failed" class="fail-panel">
        <el-alert :title="failMessage" type="error" :closable="false" show-icon />
        <el-button class="retry-btn" type="primary" @click="resetAndRetry">重新生成</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import LectureUpload from '../components/LectureUpload.vue';
import { createTextTo3d, createImageTo3d, getGenerateTask } from '../api/generate';
import { SUBJECTS } from '../utils/constants';

const GRADES = ['初一', '初二', '初三', '高一', '高二', '高三'];
const POLL_INTERVAL = 3000; // 3 秒轮询一次
const POLL_TIMEOUT = 60000; // 60 秒超时
const MAX_IMAGE_SIZE_MB = 10;

const router = useRouter();
const formRef = ref(null);
const uploadRef = ref(null);
const mode = ref('text'); // text: 文字生成；image: 图片生成
const imageFile = ref(null);
const lectureFile = ref(null);
const fileList = ref([]);
const submitting = ref(false);
const generating = ref(false);
const progress = ref(0);
const failed = ref(false);
const failMessage = ref('');
const elapsed = ref(0);
let timer = null;

const form = reactive({
  prompt: '',
  subject: '',
  grade: '',
  image: '',
});

// 校验规则随生成模式动态变化：文字模式描述必填；图片模式图片必填、描述选填
const rules = computed(() => {
  const result = {
    subject: [{ required: true, message: '请选择学科', trigger: 'change' }],
  };

  if (mode.value === 'text') {
    result.prompt = [
      { required: true, message: '请输入模型描述', trigger: 'blur' },
      { min: 5, message: '描述过短，请补充更详细的描述（至少5字）', trigger: 'blur' },
    ];
  } else {
    result.prompt = [{ max: 200, message: '描述不能超过200字', trigger: 'blur' }];
    result.image = [
      {
        validator: (rule, value, callback) => {
          if (imageFile.value) callback();
          else callback(new Error('请上传参考图片'));
        },
        trigger: 'change',
      },
    ];
  }

  return result;
});

const statusText = computed(() => {
  if (progress.value <= 0) return '任务已提交，等待生成...';
  return `正在生成模型，进度 ${progress.value}%`;
});

const elapsedVisible = computed(() => generating.value);

function onModeChange() {
  failed.value = false;
  imageFile.value = null;
  fileList.value = [];
  formRef.value?.clearValidate();
}

function onImageChange(uploadFile) {
  const raw = uploadFile.raw;
  const isImage =
    ['image/jpeg', 'image/png', 'image/webp'].includes(raw.type) ||
    /\.(jpe?g|png|webp)$/i.test(uploadFile.name || '');
  const isLt10M = raw.size / 1024 / 1024 <= MAX_IMAGE_SIZE_MB;

  if (!isImage) {
    uploadRef.value?.clearFiles();
    ElMessage.error('仅支持 JPG/PNG/WebP 格式图片');
    return;
  }
  if (!isLt10M) {
    uploadRef.value?.clearFiles();
    ElMessage.error(`图片大小不能超过 ${MAX_IMAGE_SIZE_MB}MB`);
    return;
  }

  imageFile.value = raw;
  formRef.value?.validateField('image');
}

function onImageRemove() {
  imageFile.value = null;
}

function onImageExceed() {
  ElMessage.warning('最多上传一张图片，请先移除已选图片');
}

function resetForm() {
  mode.value = 'text';
  imageFile.value = null;
  lectureFile.value = null;
  fileList.value = [];
  failed.value = false;
  form.prompt = '';
  form.subject = '';
  form.grade = '';
  formRef.value?.clearValidate();
}

function stopPolling() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  generating.value = false;
  submitting.value = false;
}

function cancelPolling() {
  stopPolling();
  failed.value = false;
  ElMessage.info('已停止等待，生成任务仍在后台进行，可稍后在模型库查看');
}

function startPolling(taskId) {
  generating.value = true;
  failed.value = false;
  progress.value = 0;
  elapsed.value = 0;

  const poll = async () => {
    const activeTimer = timer;
    elapsed.value += POLL_INTERVAL;
    try {
      const res = await getGenerateTask(taskId);
      if (timer !== activeTimer) return;
      const data = res.data || {};

      if (data.status === 'success') {
        stopPolling();
        ElMessage.success('模型生成成功');
        router.push(`/models/${data.model_id}`);
      } else if (data.status === 'failed' || data.status === 'cancelled') {
        stopPolling();
        failed.value = true;
        failMessage.value = data.error_message || '生成失败，请重试';
      } else if (elapsed.value >= POLL_TIMEOUT) {
        stopPolling();
        failed.value = true;
        failMessage.value = '生成超时，请稍后重试（任务可能在后台继续）';
      } else {
        progress.value = data.progress || 0;
        timer = setTimeout(poll, POLL_INTERVAL);
      }
    } catch (e) {
      if (timer !== activeTimer) return;
      stopPolling();
      failed.value = true;
      failMessage.value = '查询生成状态失败，请检查网络后重试';
    }
  };
  timer = setTimeout(poll, POLL_INTERVAL);
}

async function onSubmit() {
  if (!formRef.value || submitting.value || generating.value) return;
  try {
    await formRef.value.validate();
  } catch (e) {
    return;
  }

  if (!lectureFile.value) {
    ElMessage.warning('请上传模型知识讲义');
    return;
  }

  submitting.value = true;
  failed.value = false;
  try {
    const formData = new FormData();
    formData.append('lecture', lectureFile.value);
    formData.append('subject', form.subject);
    if (form.grade) formData.append('grade', form.grade);
    if (form.prompt.trim()) formData.append('prompt', form.prompt.trim());
    if (mode.value === 'image') formData.append('image', imageFile.value);
    const res = await (mode.value === 'image' ? createImageTo3d(formData) : createTextTo3d(formData));

    const { task_id } = res.data || {};
    if (!task_id) {
      submitting.value = false;
      failed.value = true;
      failMessage.value = '创建生成任务失败';
      return;
    }
    startPolling(task_id);
  } catch (e) {
    submitting.value = false;
    failed.value = true;
    failMessage.value = e.response?.data?.message || '创建生成任务失败，请稍后重试';
  }
}

function resetAndRetry() {
  failed.value = false;
  onSubmit();
}

onUnmounted(stopPolling);
</script>

<style scoped>
.generate {
  padding: 8px 0;
}

.generate-header {
  margin-bottom: 20px;
}

.generate-header h1 {
  font-size: 22px;
  margin-bottom: 6px;
}

.subtitle {
  color: #909399;
  font-size: 14px;
}

.generate-card {
  background: #fff;
  border-radius: 12px;
  padding: 32px;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.mode-switch {
  margin-bottom: 24px;
}

.image-uploader {
  width: 100%;
}

.image-uploader .el-upload__text em {
  color: var(--edu-primary);
  font-style: normal;
}

.image-uploader .el-upload__tip {
  color: #909399;
  font-size: 12px;
  line-height: 1.5;
}

.form-row {
  display: flex;
  gap: 24px;
}

.w-160 {
  width: 160px;
}

/* 窄屏适配：卡片内边距收紧、双列表单项改为纵向堆叠 */
@media (max-width: 768px) {
  .generate-card {
    padding: 20px 16px;
  }

  .form-row {
    flex-direction: column;
    gap: 0;
  }

  .w-160 {
    width: 100%;
  }
}

.generating-panel {
  margin-top: 20px;
  padding: 20px;
  background: var(--edu-primary-light-9);
  border-radius: 8px;
}

.gen-status {
  margin-top: 12px;
  color: var(--edu-primary);
  font-size: 14px;
}

.gen-tip {
  color: #909399;
  font-size: 12px;
}

.fail-panel {
  margin-top: 20px;
}

.retry-btn {
  margin-top: 12px;
}
</style>
