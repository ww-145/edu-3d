<template>
  <div class="model-list">
    <div class="list-header">
      <h1>模型库</h1>
      <el-button v-if="user.isTeacher" type="primary" @click="router.push('/models/create')">创建模型</el-button>
    </div>

    <div class="filters">
      <el-input
        v-model="keyword"
        placeholder="按名称搜索模型"
        clearable
        class="search-input"
        @keyup.enter="load"
        @clear="load"
      >
        <template #prefix><span>🔍</span></template>
      </el-input>
      <el-select v-model="subject" placeholder="按学科筛选" clearable class="subject-select" @change="load">
        <el-option v-for="s in SUBJECTS" :key="s.value" :label="s.label" :value="s.value" />
      </el-select>
      <el-button @click="load">查询</el-button>
    </div>

    <div v-if="loading" class="list-loading">
      <el-skeleton :rows="3" animated />
    </div>
    <div v-else-if="list.length === 0" class="list-empty">
      <el-empty description="未找到符合条件的模型">
        <el-button v-if="user.isTeacher" type="primary" @click="router.push('/models/create')">创建模型</el-button>
      </el-empty>
    </div>
    <div v-else class="model-grid">
      <ModelCard v-for="m in list" :key="m.model_id" :model="m" />
    </div>

    <div v-if="total > 0" class="pagination">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next, total"
        @current-change="load"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import { getModels } from '../api/model';
import { SUBJECTS } from '../utils/constants';
import ModelCard from '../components/ModelCard.vue';

const router = useRouter();
const user = useUserStore();
const list = ref([]);
const total = ref(0);
const loading = ref(true);
const keyword = ref('');
const subject = ref('');
const page = ref(1);
const pageSize = 10;

async function load() {
  loading.value = true;
  try {
    const params = { page: page.value, pageSize };
    if (subject.value) params.subject = subject.value;
    if (keyword.value.trim()) params.keyword = keyword.value.trim();
    const res = await getModels(params);
    list.value = res.data.list || [];
    total.value = res.data.total || 0;
  } catch (e) {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.model-list {
  padding: 8px 0;
}

.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.list-header h1 {
  font-size: 22px;
}

.filters {
  display: flex;
  gap: 12px;
  margin-bottom: 24px;
}

.search-input {
  max-width: 280px;
}

.subject-select {
  width: 160px;
}

.model-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.pagination {
  margin-top: 24px;
  display: flex;
  justify-content: center;
}
</style>
