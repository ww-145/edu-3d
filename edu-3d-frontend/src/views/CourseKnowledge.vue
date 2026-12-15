<template>
  <section class="course-knowledge">
    <h1>建模资料</h1>
    <form class="knowledge-form" @submit.prevent="publish">
      <h2>上传并发布</h2>
      <p>上传建模、渲染、导出或打印流程资料，供「建模讲解」引用。教育模型的学科讲义请随模型上传。生成回答时，相关片段会发送给系统配置的模型服务。</p>
      <label for="document-title">资料标题（选填）</label>
      <el-input id="document-title" v-model="title" maxlength="100" :disabled="busy" placeholder="默认使用文件名" />
      <label for="document-file">UTF-8 文本文件（.md 或 .txt，最大 128 KB）</label>
      <input id="document-file" ref="fileInput" name="file" type="file" accept=".md,.txt" required :disabled="busy">
      <el-button type="primary" native-type="submit" :loading="publishing" :disabled="busy">发布资料</el-button>
    </form>

    <section class="document-list" aria-labelledby="my-documents">
      <h2 id="my-documents">我的资料</h2>
      <el-skeleton v-if="loading" :rows="3" animated />
      <el-empty v-else-if="!documents.length" description="还没有发布资料" :image-size="72" />
      <ul v-else>
        <li v-for="document in documents" :key="document.document_id">
          <div>
            <strong>{{ document.title }}</strong>
            <p>{{ document.filename }} · {{ document.chunk_count }} 个检索片段</p>
            <p v-if="!document.modeling">旧资料，尚未归为建模资料。如需用于建模讲解，可重新上传。</p>
          </div>
          <el-button text type="danger" :disabled="busy" @click="remove(document)">移除</el-button>
        </li>
      </ul>
    </section>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { deleteCourseDocument, getCourseDocuments, publishCourseDocument } from '../api/knowledge';

const title = ref('');
const fileInput = ref(null);
const documents = ref([]);
const loading = ref(true);
const publishing = ref(false);
const removing = ref(false);
const busy = computed(() => loading.value || publishing.value || removing.value);

async function refresh() {
  loading.value = true;
  try {
    documents.value = (await getCourseDocuments()).data;
  } catch {
    // the shared request handler displays failures
  } finally {
    loading.value = false;
  }
}

async function publish() {
  const file = fileInput.value?.files[0];
  if (!file || busy.value) return;
  if (file.size > 128 * 1024) {
    ElMessage.error('资料不能超过 128 KB');
    return;
  }
  publishing.value = true;
  try {
    await publishCourseDocument(file, title.value);
    title.value = '';
    if (fileInput.value) fileInput.value.value = '';
    ElMessage.success('资料已发布');
    await refresh();
  } catch {
    // the shared request handler displays failures
  } finally {
    publishing.value = false;
  }
}

async function remove(document) {
  if (busy.value) return;
  removing.value = true;
  try {
    await ElMessageBox.confirm(`移除「${document.title}」后，新回答将无法引用该资料。`, '移除建模资料', {
      type: 'warning',
      confirmButtonText: '移除',
      cancelButtonText: '取消',
    });
    await deleteCourseDocument(document.document_id);
    documents.value = documents.value.filter((item) => item.document_id !== document.document_id);
    ElMessage.success('资料已移除');
  } catch {
    // dismissal needs no feedback; the request handler displays failures
  } finally {
    removing.value = false;
  }
}

onMounted(refresh);
</script>

<style scoped>
.course-knowledge { max-width: 860px; margin: 0 auto; display: grid; gap: 16px; }
.knowledge-form, .document-list { padding: clamp(16px, 4vw, 26px); background: white; border-radius: 12px; }
.knowledge-form { display: grid; gap: 10px; }
h1 { font-size: 1.5rem; }
h2 { font-size: 1.15rem; }
.knowledge-form p, li p { color: #606266; line-height: 1.65; }
.knowledge-form label { font-weight: 600; }
.knowledge-form input[type=file] { width: 100%; overflow-wrap: anywhere; }
.knowledge-form button { justify-self: start; }
ul { margin-top: 10px; list-style: none; }
li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid #e1e5ef; overflow-wrap: anywhere; }
</style>
