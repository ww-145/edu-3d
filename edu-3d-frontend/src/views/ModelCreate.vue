<template>
  <div class="model-create">
    <div class="create-header">
      <h1>创建模型</h1>
      <el-button @click="router.push('/models')">返回模型库</el-button>
    </div>

    <div class="create-card">
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="80px"
        @submit.prevent="onSubmit"
      >
        <el-form-item label="模型名称" prop="name">
          <el-input
            v-model="form.name"
            placeholder="请输入模型名称，如：人体心脏结构"
            maxlength="100"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="学科" prop="subject">
          <el-select v-model="form.subject" placeholder="请选择学科" class="full-width">
            <el-option v-for="s in SUBJECTS" :key="s.value" :label="s.label" :value="s.value" />
          </el-select>
        </el-form-item>

        <el-form-item label="年级" prop="grade">
          <el-select v-model="form.grade" placeholder="请选择年级（选填）" clearable class="full-width">
            <el-option v-for="g in GRADES" :key="g" :label="g" :value="g" />
          </el-select>
        </el-form-item>

        <el-form-item label="描述" prop="prompt_text">
          <el-input
            v-model="form.prompt_text"
            type="textarea"
            :rows="4"
            placeholder="请输入模型描述，如：人体心脏结构，包含心房、心室、瓣膜和主要血管"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="模型文件" required>
          <el-upload
            ref="uploadRef"
            class="model-uploader"
            drag
            :auto-upload="false"
            :limit="1"
            :file-list="fileList"
            accept=".glb,.gltf"
            :on-change="onFileChange"
            :on-remove="onFileRemove"
            :on-exceed="onFileExceed"
          >
            <div class="el-upload__text">拖拽 3D 模型文件到此处，或<em>点击选择文件</em></div>
            <template #tip>
              <div class="el-upload__tip">
                支持 30 MB 以内的 .glb 或 .gltf 单文件。请将纹理和缓冲区嵌入模型文件。
              </div>
            </template>
          </el-upload>
        </el-form-item>

        <el-form-item label="知识讲义" for="model-lecture" required>
          <LectureUpload v-model="lectureFile" :disabled="submitting" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="submitting" @click="onSubmit">创建</el-button>
          <el-button :disabled="submitting" @click="resetForm">重置</el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import LectureUpload from '../components/LectureUpload.vue';
import { createModel } from '../api/model';
import { SUBJECTS } from '../utils/constants';

const GRADES = ['初一', '初二', '初三', '高一', '高二', '高三'];
const MAX_FILE_SIZE_MB = 30;

const router = useRouter();
const formRef = ref(null);
const uploadRef = ref(null);
const submitting = ref(false);
const modelFile = ref(null);
const lectureFile = ref(null);
const fileList = ref([]);

const form = reactive({
  name: '',
  subject: '',
  grade: '',
  prompt_text: '',
});

// 名称校验：去除首尾空格后不能为空（覆盖全空格场景）
const rules = {
  name: [
    { required: true, message: '名称不能为空', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value && value.trim() === '') callback(new Error('名称不能为空'));
        else callback();
      },
      trigger: 'blur',
    },
  ],
  subject: [{ required: true, message: '请选择学科', trigger: 'change' }],
};

function onFileChange(uploadFile) {
  const raw = uploadFile.raw;
  const isModel = /\.(glb|gltf)$/i.test(uploadFile.name || '');
  const isLt30M = raw.size / 1024 / 1024 <= MAX_FILE_SIZE_MB;

  if (!isModel) {
    uploadRef.value?.clearFiles();
    ElMessage.error('仅支持 .glb / .gltf 格式的 3D 模型文件');
    return;
  }
  if (!isLt30M) {
    uploadRef.value?.clearFiles();
    ElMessage.error(`模型文件大小不能超过 ${MAX_FILE_SIZE_MB}MB`);
    return;
  }

  modelFile.value = raw;
}

function onFileRemove() {
  modelFile.value = null;
}

function onFileExceed() {
  ElMessage.warning('最多上传一个模型文件，请先移除已选文件');
}

function resetForm() {
  form.name = '';
  form.subject = '';
  form.grade = '';
  form.prompt_text = '';
  modelFile.value = null;
  lectureFile.value = null;
  fileList.value = [];
  formRef.value?.clearValidate();
}

async function onSubmit() {
  if (!formRef.value || submitting.value) return;
  try {
    await formRef.value.validate();
  } catch (e) {
    return; // 校验未通过，表单已标红提示
  }

  if (!modelFile.value || !lectureFile.value) {
    ElMessage.warning(!modelFile.value ? '请上传 3D 模型文件' : '请上传模型知识讲义');
    return;
  }

  submitting.value = true;
  try {
    const formData = new FormData();
    formData.append('file', modelFile.value);
    formData.append('lecture', lectureFile.value);
    formData.append('name', form.name.trim());
    formData.append('subject', form.subject);
    if (form.grade) formData.append('grade', form.grade);
    if (form.prompt_text) formData.append('prompt_text', form.prompt_text);
    const res = await createModel(formData);
    ElMessage.success('创建成功');
    router.push(`/models/${res.data.model_id}`);
  } catch (e) {
    /* 错误提示已由拦截器统一处理 */
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.model-create {
  padding: 8px 0;
}

.create-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.create-header h1 {
  font-size: 22px;
}

.create-card {
  background: #fff;
  border-radius: 12px;
  padding: 32px;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.full-width {
  width: 100%;
}

/* 窄屏适配：卡片内边距收紧 */
@media (max-width: 768px) {
  .create-card {
    padding: 20px 16px;
  }
}

.model-uploader {
  width: 100%;
}

.model-uploader .el-upload__text em {
  color: var(--edu-primary);
  font-style: normal;
}

.model-uploader .el-upload__tip {
  color: #909399;
  font-size: 12px;
  line-height: 1.5;
}
</style>
