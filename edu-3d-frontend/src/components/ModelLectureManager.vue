<template>
  <el-dialog v-model="open" title="管理讲义" width="min(580px, calc(100% - 32px))" append-to-body
    :show-close="!busy" :close-on-press-escape="!busy" :close-on-click-modal="false" @open="clearUpload">
    <p class="lecture-hint">这 {{ lectures.length }} 份讲义用于当前模型的知识讲解。模型至少需要保留一份讲义。</p>
    <ul class="lecture-list" aria-label="当前模型讲义">
      <li v-for="lecture in lectures" :key="lecture.id" class="lecture-row">
        <span class="lecture-filename">{{ lecture.filename }}</span>
        <div class="lecture-actions">
          <el-button size="small" text type="primary" :disabled="Boolean(busy)"
            :aria-label="`替换 ${lecture.filename}`" @click="selectUpload(lecture)">替换</el-button>
          <el-button size="small" text type="danger" :loading="busy === `delete:${lecture.id}`"
            :disabled="lectures.length <= 1 || Boolean(busy)" :aria-label="`删除 ${lecture.filename}`"
            @click="remove(lecture)">删除</el-button>
        </div>
      </li>
    </ul>
    <el-button v-if="!uploadOpen" type="primary" plain :disabled="Boolean(busy)" @click="selectUpload()">补充讲义</el-button>
    <form v-else class="lecture-form" @submit.prevent="save">
      <label for="model-lecture">{{ replacing ? `替换 ${replacing.filename}` : '选择要补充的讲义' }}</label>
      <LectureUpload v-model="file" :disabled="Boolean(busy)" />
      <div class="form-actions">
        <el-button :disabled="Boolean(busy)" @click="clearUpload">取消</el-button>
        <el-button type="primary" native-type="submit" :disabled="!file || Boolean(busy)" :loading="busy === 'upload'">
          {{ replacing ? '确认替换' : '确认补充' }}
        </el-button>
      </div>
    </form>
    <template #footer>
      <el-button :disabled="Boolean(busy)" @click="open = false">完成</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import LectureUpload from './LectureUpload.vue';
import { deleteModelLecture, saveModelLecture } from '../api/model';

const props = defineProps({
  modelId: { type: String, required: true },
  lectures: { type: Array, required: true },
});
const open = defineModel({ type: Boolean, required: true });
const emit = defineEmits(['updated']);
const uploadOpen = ref(false);
const replacing = ref(null);
const file = ref(null);
const busy = ref('');
let active = true;

function clearUpload() {
  uploadOpen.value = false;
  replacing.value = null;
  file.value = null;
}

function selectUpload(lecture = null) {
  file.value = null;
  replacing.value = lecture;
  uploadOpen.value = true;
}

async function save() {
  if (!file.value || busy.value) return;
  const id = props.modelId;
  const lectureId = replacing.value?.id;
  busy.value = 'upload';
  try {
    const { data } = await saveModelLecture(id, file.value, lectureId);
    if (!active) return;
    emit('updated', id, data);
    clearUpload();
    ElMessage.success(lectureId ? '讲义已替换' : '讲义已补充');
  } catch {
    // 请求拦截器显示错误，保留文件以便重试。
  } finally {
    busy.value = '';
  }
}

async function remove(lecture) {
  if (props.lectures.length <= 1 || busy.value) return;
  const id = props.modelId;
  busy.value = `delete:${lecture.id}`;
  try {
    await ElMessageBox.confirm(`确定删除「${lecture.filename}」？删除后，新的知识讲解将停止引用这份讲义。`, '删除讲义', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消',
    });
    if (!active || !open.value) return;
    const { data } = await deleteModelLecture(id, lecture.id);
    if (!active) return;
    emit('updated', id, data);
    if (replacing.value?.id === lecture.id) clearUpload();
    ElMessage.success('讲义已删除');
  } catch {
    // 用户取消，或请求拦截器已经显示错误。
  } finally {
    busy.value = '';
  }
}

onBeforeUnmount(() => { active = false; });
</script>

<style scoped>
.lecture-hint { margin: 0 0 12px; color: #46556b; line-height: 1.55; }
.lecture-list { display: grid; gap: 8px; padding: 0; margin: 0 0 16px; max-height: min(30dvh, 300px); overflow-y: auto; list-style: none; }
.lecture-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border: 1px solid var(--edu-line); border-radius: 8px; background: var(--edu-surface); }
.lecture-filename { font-weight: 600; overflow-wrap: anywhere; }
.lecture-actions { display: flex; flex: none; }
.lecture-actions .el-button + .el-button { margin-left: 0; }
.lecture-form { padding: 12px; border-radius: 8px; background: #f3f6fb; }
.lecture-form label { font-weight: 600; overflow-wrap: anywhere; }
.form-actions { display: flex; justify-content: flex-end; margin-top: 10px; }
</style>
