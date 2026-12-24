<template>
  <div class="model-list">
    <header class="list-header">
      <div>
        <h1>模型库</h1>
        <p v-if="!loading && !loadError">{{ total }} 个模型{{ currentSubject ? ` · ${currentSubject.label}` : '' }}</p>
      </div>
      <RouterLink v-if="user.isTeacher" class="create-link" :to="{ name: 'model-create' }">
        <span aria-hidden="true">＋</span> 创建模型
      </RouterLink>
    </header>

    <div class="filters">
      <div class="subject-filter" role="group" aria-label="按学科筛选">
        <button type="button" :aria-pressed="!currentSubject" @click="chooseSubject()">全部</button>
        <button v-for="subject in SUBJECTS" :key="subject.value" type="button"
          :aria-pressed="currentSubject?.value === subject.value" @click="chooseSubject(subject.value)">
          {{ subject.label }}
        </button>
      </div>
      <form class="search-form" role="search" @submit.prevent="search">
        <el-input v-model="keyword" placeholder="按名称搜索模型" aria-label="模型名称" clearable @clear="search" />
        <el-button native-type="submit">搜索</el-button>
      </form>
    </div>

    <div v-if="loading" class="list-placeholder">
      <el-skeleton :rows="4" animated />
    </div>
    <div v-else-if="loadError || !models.length" class="list-placeholder list-empty">
      <h2>{{ loadError ? '暂时无法加载模型' : '没有找到符合条件的模型' }}</h2>
      <el-button v-if="loadError" @click="load">重新加载</el-button>
      <el-button v-else-if="currentSubject || keyword" @click="clearFilters">清空筛选</el-button>
    </div>
    <div v-else class="model-grid">
      <ModelCard v-for="model in models" :key="model.model_id" :model="model" />
    </div>

    <div v-if="total > pageSize" class="pagination">
      <el-pagination :current-page="page" :page-size="pageSize" :total="total" layout="prev, pager, next, total"
        @update:current-page="goToPage" />
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import { getModels } from '../api/model';
import { SUBJECTS } from '../utils/constants';
import ModelCard from '../components/ModelCard.vue';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const models = ref([]);
const total = ref(0);
const loading = ref(true);
const loadError = ref(false);
const keyword = ref('');
const page = ref(1);
const pageSize = 12;
const currentSubject = computed(() => SUBJECTS.find(subject => subject.value === route.query.subject));
let controller;

async function load() {
  controller?.abort();
  const requestController = new AbortController();
  controller = requestController;
  loading.value = true;
  loadError.value = false;
  try {
    const { data } = await getModels({
      page: page.value, pageSize, subject: currentSubject.value?.value, keyword: keyword.value.trim() || undefined,
    }, { signal: requestController.signal, silent: true });
    if (requestController.signal.aborted) return;
    models.value = data.list;
    total.value = data.total;
  } catch {
    if (!requestController.signal.aborted) {
      loadError.value = true;
      total.value = 0;
    }
  } finally {
    if (controller === requestController && !requestController.signal.aborted) loading.value = false;
  }
}

function search() {
  page.value = 1;
  load();
}

function goToPage(nextPage) {
  if (page.value === nextPage) return;
  page.value = nextPage;
  load();
}

function chooseSubject(subject) {
  if (subject === currentSubject.value?.value) return;
  router.replace({ query: { ...route.query, subject } });
}

function clearFilters() {
  keyword.value = '';
  if (currentSubject.value) chooseSubject();
  else search();
}

watch(currentSubject, search, { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<style scoped>
.list-header {
  display: flex;
  gap: 14px;
  align-items: center;
  justify-content: space-between;
  padding: 17px 20px;
  border: 1px solid #dce4ef;
  border-radius: 14px;
  background: linear-gradient(106deg, var(--edu-surface), var(--edu-tint-blue));
  margin-bottom: 14px;
}
.list-header h1 { font-size: clamp(23px, 3.8vw, 34px); font-weight: 780; }
.list-header p { margin-top: 3px; font-size: 13px; color: var(--edu-muted); }
.create-link { flex: none; display: inline-flex; gap: 4px; align-items: center; color: #fff; background: var(--edu-primary); border-radius: 8px; padding: 9px 12px; text-decoration: none; font-size: 14px; font-weight: 650; }
.create-link:hover { background: var(--edu-primary-dark); }

.filters { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; }
.subject-filter { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; background: #f6f3eb; border: 1px solid #e4dfd2; border-radius: 9px; }
.subject-filter button { border: 1px solid transparent; background: transparent; color: var(--edu-muted); border-radius: 6px; padding: 5px 11px; line-height: 1.4; font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
.subject-filter button[aria-pressed="true"] { background: #fff; border-color: #e1ded4; color: var(--edu-primary-dark); font-weight: 650; }
.subject-filter button:hover:not([aria-pressed="true"]) { color: var(--edu-primary-dark); }
.search-form { display: flex; gap: 6px; width: min(100%, 290px); }
.search-form .el-input { min-width: 0; }
.list-placeholder { border: 1px dashed var(--edu-line); border-radius: 12px; padding: 22px; background: var(--edu-surface); }
.list-empty { display: grid; justify-items: center; align-content: center; gap: 12px; min-height: 165px; }
.list-empty h2 { font-size: 17px; }
.pagination { display: flex; justify-content: center; margin-top: 18px; }

@media (max-width: 540px) {
  .list-header { padding: 12px 13px; }
  .search-form { width: 100%; }
  .subject-filter button { padding-inline: 7px; }
}
</style>
