<template>
  <div class="lecture-upload">
    <input
      id="model-lecture"
      ref="input"
      type="file"
      accept=".md,.txt"
      aria-required="true"
      aria-describedby="model-lecture-hint"
      :disabled="disabled"
      @change="select"
    >
    <p id="model-lecture-hint">上传本模型的学科讲义。学生可在模型详情页依据讲义提问。支持 UTF-8 的 .md 和 .txt 文件，最大 128 KB。</p>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';

defineProps({ disabled: Boolean });
const lecture = defineModel({ type: File, default: null });
const input = ref(null);

function select(event) {
  const file = event.target.files[0];
  if (file && (!/\.(md|txt)$/i.test(file.name) || !file.size || file.size > 128 * 1024)) {
    event.target.value = '';
    lecture.value = null;
    ElMessage.error('请选择非空的 .md 或 .txt 讲义，文件大小不能超过 128 KB');
    return;
  }
  lecture.value = file || null;
}

watch(lecture, (file) => {
  if (!file && input.value) input.value.value = '';
});
</script>

<style scoped>
.lecture-upload { width: 100%; min-width: 0; padding-top: 6px; }
input { display: block; max-width: 100%; }
p { margin-top: 6px; color: #606266; font-size: 0.82rem; line-height: 1.55; }
</style>
