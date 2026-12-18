<template>
  <main class="qa-workspace">
    <header>
      <h1>建模讲解</h1>
      <p>询问 3D 建模、材质渲染、模型导出或打印流程。学习某个教育模型的学科知识时，请打开该模型详情页的「知识讲解」。</p>
    </header>
    <div class="qa-grid">
      <section class="qa-panel">
        <form class="qa-form" @submit.prevent="submit">
          <label for="qa-question">建模问题</label>
          <el-input id="qa-question" v-model="question" type="textarea" :rows="3" maxlength="200"
            show-word-limit placeholder="例如：FDM 和 SLA 有什么区别？"
            :disabled="submitting" @keydown.enter.exact.prevent="submit" />
          <label class="web-choice">
            <input v-model="searchWeb" type="checkbox" :disabled="submitting" aria-describedby="qa-search-help" />
            联网搜索
          </label>
          <p id="qa-search-help" class="search-help">使用建模关键词搜索维基百科。本次引用的网络资料经教师确认后可纳入共享知识库。</p>
          <div class="actions">
            <el-button type="primary" native-type="submit" :loading="submitting" :disabled="!canSubmit">提交问题</el-button>
          </div>
        </form>
        <p v-if="selectionError" class="notice" role="alert">{{ selectionError }}
          <el-button v-if="selectedId" text @click="selectTask(selectedId)">重新连接</el-button>
        </p>
        <section v-if="task" class="task" aria-label="当前任务">
          <div class="task-heading">
            <h2>{{ task.question }}</h2>
            <el-tag :type="stateTypes[task.state]">{{ stateLabels[task.state] }}</el-tag>
          </div>
          <p class="task-id">任务编号 {{ task.task_id }}</p>
          <div v-if="isActive(task.state)" class="notice" role="status">
            <p>{{ task.state === 'queued' ? '已提交，等待处理。' : task.search_web ? '正在联网搜索并生成回答。' : '正在检索资料和生成回答。' }} 刷新页面后可以继续查看状态。</p>
            <el-button size="small" :loading="acting" @click="cancel">取消任务</el-button>
          </div>
          <template v-else>
            <KnowledgeAnswer v-if="task.result" :result="task.result" />
            <p v-else class="notice" role="status">{{ taskMessage }}</p>
            <div class="actions followup">
              <el-button v-if="user.isTeacher && reviewSources.length" :disabled="acting" @click="approveSources">核对并保存网络资料</el-button>
              <el-button :loading="submitting" @click="submitTask(task.question, Boolean(task.search_web))">重新生成</el-button>
              <el-button v-if="task.result?.answer && task.result.status === 'answered'" @click="copyToNote">用回答起草笔记</el-button>
              <el-button @click="question = task.question">修改问题</el-button>
              <el-button text type="danger" :loading="acting" @click="remove">删除记录</el-button>
            </div>
            <form class="qa-form note" @submit.prevent="save">
              <label for="qa-note">我的复习笔记</label>
              <p>请对照讲义核对 AI 回答，也可以在这里整理待向老师确认的问题。</p>
              <el-input id="qa-note" v-model="note" type="textarea" :rows="4" maxlength="4000" show-word-limit />
              <div class="actions">
                <el-button type="primary" native-type="submit" :loading="acting" :disabled="!note.trim() || acting">保存笔记</el-button>
                <span v-if="task.note_saved_at" class="task-id">{{ note.trim() === task.note ? '已保存' : '有未保存的修改' }}</span>
              </div>
            </form>
          </template>
        </section>
      </section>
      <aside class="qa-panel history">
        <h2>最近任务</h2>
        <p>最近 20 条。结果和笔记自最后更新起保留 7 天。</p>
        <p v-if="!history.length" class="empty">暂无任务</p>
        <button v-for="item in history" :key="item.task_id" class="history-item" type="button"
          :aria-current="selectedId === item.task_id ? 'true' : undefined" @click="selectTask(item.task_id)">
          <span>{{ item.question }}</span>
          <small>{{ stateLabels[item.state] }}{{ item.note_saved_at ? ' · 有笔记' : '' }}</small>
        </button>
      </aside>
    </div>
  </main>
</template>

<script setup>
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import {
  approveQaSources, cancelQaTask, deleteQaTask, listQaTasks, readQaTask, saveQaNote, startQaTask,
} from '../api/qa';
import KnowledgeAnswer from '../components/KnowledgeAnswer.vue';

const stateLabels = { queued: '等待处理', running: '处理中', succeeded: '已完成', failed: '失败', cancelled: '已取消' };
const stateTypes = { queued: 'info', running: 'warning', succeeded: 'success', failed: 'danger', cancelled: 'info' };
const isActive = (state) => state === 'queued' || state === 'running';
const route = useRoute();
const router = useRouter();
const user = useUserStore();
const question = ref('');
const searchWeb = ref(false);
const note = ref('');
const task = ref(null);
const selectedId = ref(null);
const history = ref([]);
const selectionError = ref('');
const submitting = ref(false);
const acting = ref(false);
let epoch = 0;
let historyEpoch = 0;
let timer;
let disposed = false;
let pending;

const storageKey = `edu3d:qa:submission:${user.user.user_id}`;
const canSubmit = computed(() => question.value.trim() && !submitting.value
  && !history.value.some((item) => isActive(item.state) && item.question === question.value.trim()
    && Boolean(item.search_web) === searchWeb.value));
const reviewSources = computed(() => {
  const result = task.value?.result;
  if (result?.webSearch?.status !== 'review') return [];
  return result.sources.filter(source => result.webSearch.reviewIds.includes(source.id));
});
const taskMessage = computed(() => task.value.state === 'cancelled'
  ? '任务已取消。你可以重新生成或手动整理笔记。'
  : task.value.error === 'interrupted' ? '上次处理已中断。请重新生成，或先保存待核对的笔记。'
    : '这次任务未能完成。请重新生成，或先保存待核对的笔记。');

function remember(entry) {
  pending = entry;
  try {
    if (entry) sessionStorage.setItem(storageKey, JSON.stringify(entry));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The current tab can still reuse its key without browser storage.
  }
}

function showTask(data, resetNote = false) {
  historyEpoch++;
  task.value = data;
  if (resetNote) note.value = data.note || '';
  const index = history.value.findIndex((item) => item.task_id === data.task_id);
  if (index >= 0) history.value[index] = data;
  else history.value = [data, ...history.value].slice(0, 20);
}

async function refreshHistory() {
  const version = ++historyEpoch;
  try {
    const { data } = await listQaTasks();
    if (!disposed && version === historyEpoch) history.value = data;
  } catch {
    // The shared request handler displays errors.
  }
}

async function poll(id, version, resetNote = false) {
  try {
    const { data } = await readQaTask(id);
    if (version !== epoch) return;
    selectionError.value = '';
    showTask(data, resetNote);
    if (isActive(data.state)) timer = setTimeout(() => poll(id, version), 850);
  } catch (error) {
    if (version !== epoch) return;
    selectionError.value = error.response?.status === 404
      ? '任务不存在或已过保留期，可以重新提交。'
      : '暂时无法读取状态。重新连接会查询同一任务，不会再次提交。';
  }
}

async function selectTask(id) {
  if (disposed) return;
  const version = ++epoch;
  clearTimeout(timer);
  selectedId.value = id;
  task.value = null;
  selectionError.value = '';
  router.replace({ query: { ...route.query, task: id } });
  await poll(id, version, true);
}

async function submitTask(text, web = false) {
  if (!text || submitting.value) return;
  submitting.value = true;
  try {
    if (pending?.question !== text || Boolean(pending.web) !== web) {
      remember({ question: text, web, key: crypto.randomUUID() });
    }
    const { data } = await startQaTask(text, pending.key, web);
    remember(null);
    await selectTask(data.task_id);
  } catch (err) {
    if (err.response?.status >= 400 && err.response.status < 500) remember(null);
  } finally {
    submitting.value = false;
  }
}

function submit() {
  if (canSubmit.value) submitTask(question.value.trim(), searchWeb.value);
}

async function cancel() {
  if (acting.value || !task.value) return;
  const id = task.value.task_id;
  acting.value = true;
  try {
    await cancelQaTask(id);
    if (id === selectedId.value) await selectTask(id);
    else await refreshHistory();
  } catch {
    // The shared request handler displays errors.
  } finally {
    acting.value = false;
  }
}

function copyToNote() {
  const draft = [note.value.trim(), task.value.result.answer].filter(Boolean).join('\n\n');
  if (draft.length > 4000) {
    ElMessage.info('合并后会超过 4000 字，请先缩短笔记');
    return;
  }
  note.value = draft;
}

async function save() {
  if (acting.value || !task.value) return;
  const id = task.value.task_id;
  acting.value = true;
  try {
    const { data } = await saveQaNote(id, note.value.trim());
    if (id === selectedId.value) showTask(data);
    else await refreshHistory();
    ElMessage.success('笔记已保存');
  } catch {
    // The shared request handler displays errors.
  } finally {
    acting.value = false;
  }
}

async function approveSources() {
  if (acting.value || !reviewSources.value.length) return;
  const id = task.value.task_id;
  const sources = reviewSources.value;
  acting.value = true;
  try {
    await ElMessageBox.confirm(h('div', { class: 'source-review' }, [
      h('p', `确认后将保存以下 ${sources.length} 条资料。若已有相同来源，其摘要会被更新，之后的答疑可引用。`),
      h('ul', sources.map(source => h('li', [
        h('strong', `${source.title} · ${source.id}`), h('p', source.url), h('p', source.text),
      ]))),
    ]), '核对网络资料', { type: 'warning', confirmButtonText: '确认保存', cancelButtonText: '取消' });
    const { data } = await approveQaSources(id, sources.map(source => source.id));
    if (id === selectedId.value) showTask(data);
  } catch (error) {
    if (error instanceof Error && !error.response && id === selectedId.value) await poll(id, epoch);
  } finally {
    acting.value = false;
  }
}

async function remove() {
  if (acting.value || !task.value) return;
  const id = task.value.task_id;
  acting.value = true;
  try {
    await ElMessageBox.confirm('这条任务的回答、引用和笔记将一起删除。', '删除答疑记录', { type: 'warning' });
    await deleteQaTask(id);
    historyEpoch++;
    history.value = history.value.filter((item) => item.task_id !== id);
    if (id === selectedId.value) {
      epoch++;
      task.value = null;
      selectedId.value = null;
      const { task: previous, ...query } = route.query;
      router.replace({ query });
    }
  } catch {
    // Dismissing the dialog needs no feedback.
  } finally {
    acting.value = false;
  }
}

onMounted(async () => {
  try {
    pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (pending?.question) question.value = pending.question;
    searchWeb.value = Boolean(pending?.web);
  } catch {
    pending = null;
  }
  await refreshHistory();
  if (disposed || selectedId.value) return;
  const id = typeof route.query.task === 'string' ? route.query.task : history.value[0]?.task_id;
  if (id) selectTask(id);
});

onBeforeUnmount(() => {
  disposed = true;
  epoch++;
  clearTimeout(timer);
});
</script>

<style scoped>
.qa-workspace { max-width: 1200px; margin: 0 auto; }
header { margin-bottom: 14px; border-radius: 12px; padding: 13px 16px; border: 1px solid #dce4ef; background: linear-gradient(110deg, #fffefa, #edf2fc); }
h1 { font-size: clamp(23px, 3vw, 32px); margin-bottom: 4px; }
h2 { font-size: 1.1rem; }
header p, .note p, .history > p { color: #606266; line-height: 1.6; }
.qa-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 300px); gap: 18px; align-items: start; }
.qa-panel { background: var(--edu-surface); border: 1px solid var(--edu-line); border-radius: 12px; padding: clamp(14px, 3vw, 24px); min-width: 0; }
.qa-form { display: grid; gap: 9px; }
label { font-weight: 600; }
.web-choice { display: flex; align-items: center; gap: 7px; width: fit-content; }
.web-choice input { width: 1rem; height: 1rem; accent-color: #4055cd; }
.search-help { color: #606266; font-size: .85rem; line-height: 1.55; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.actions :deep(.el-button) { margin-left: 0; }
.task { border-top: 1px solid #e2e6ef; margin-top: 20px; padding-top: 18px; }
.task-heading { display: flex; gap: 8px; justify-content: space-between; align-items: start; }
.task-heading h2 { overflow-wrap: anywhere; }
.task-id { color: #606266; font-size: .82rem; overflow-wrap: anywhere; margin-block: 5px; }
.notice { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; background: #eef3ff; margin-top: 14px; padding: 10px; border-radius: 8px; }
.followup { margin-top: 14px; }
.note { margin-top: 16px; }
.history h2 { margin-bottom: 6px; }
.history .empty { margin-top: 12px; }
.history-item { display: grid; text-align: left; width: 100%; padding: 10px; gap: 4px; margin-top: 8px; border: 1px solid #e0e5ef; background: white; border-radius: 8px; font: inherit; cursor: pointer; overflow-wrap: anywhere; }
.history-item[aria-current] { border-color: var(--edu-primary); background: var(--edu-primary-light-9); }
.history-item small { color: #606266; }
:global(.source-review) { max-height: 42vh; overflow: auto; overflow-wrap: anywhere; }
:global(.source-review ul) { padding-left: 1.25em; }
:global(.source-review li) { margin-top: 10px; }
@media (max-width: 760px) { .qa-grid { grid-template-columns: 1fr; } }
</style>
