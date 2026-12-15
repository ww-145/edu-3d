<template>
  <div class="home">
    <section class="welcome">
      <h1>你好，{{ userStore.displayName }} 👋</h1>
      <p>{{ userStore.isTeacher ? '创建、预览和管理你的 3D 教学模型。' : '浏览 3D 教学模型，查看学科知识讲解或学习建模方法。' }}</p>
    </section>

    <section class="quick-entry">
      <div v-if="userStore.isTeacher" class="entry-card primary" @click="router.push('/generate')">
        <div class="entry-icon">✨</div>
        <div class="entry-title">AI 生成模型</div>
        <div class="entry-desc">用文字或图片生成 3D 模型，并上传配套讲义</div>
      </div>
      <div v-if="userStore.isTeacher" class="entry-card" @click="router.push('/models/create')">
        <div class="entry-icon">➕</div>
        <div class="entry-title">上传模型</div>
        <div class="entry-desc">上传 3D 模型文件和配套知识讲义</div>
      </div>
      <div class="entry-card" @click="router.push('/models')">
        <div class="entry-icon">📚</div>
        <div class="entry-title">模型库</div>
        <div class="entry-desc">{{ userStore.isTeacher ? '浏览教学模型并审核自己创建的模型' : '按学科查找已发布的模型并查看讲解' }}</div>
      </div>
      <div v-if="!userStore.isTeacher" class="entry-card" @click="router.push('/qa')">
        <div class="entry-icon">💬</div>
        <div class="entry-title">建模讲解</div>
        <div class="entry-desc">提问建模、渲染及 3D 打印，查看回答出处</div>
      </div>
    </section>

    <section class="recent">
      <div class="section-header">
        <h2>{{ userStore.isTeacher ? '最近创建的模型' : '近期教学模型' }}</h2>
        <el-button text type="primary" @click="router.push('/models')">查看全部</el-button>
      </div>
      <div v-if="loading" class="recent-loading">
        <el-skeleton :rows="2" animated />
      </div>
      <div v-else-if="recentList.length === 0" class="recent-empty">
        <el-empty :description="userStore.isTeacher ? '暂无模型' : '暂无已发布的模型'">
          <el-button v-if="userStore.isTeacher" type="primary" @click="router.push('/generate')">生成模型</el-button>
        </el-empty>
      </div>
      <div v-else class="recent-grid">
        <ModelCard v-for="m in recentList" :key="m.model_id" :model="m" />
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import { getModels } from '../api/model';
import ModelCard from '../components/ModelCard.vue';

const router = useRouter();
const userStore = useUserStore();
const recentList = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const res = await getModels({ page: 1, pageSize: 3 });
    recentList.value = res.data.list || [];
  } catch (e) {
    recentList.value = [];
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.welcome {
  margin-bottom: 24px;
}

.welcome h1 {
  font-size: 24px;
  margin-bottom: 8px;
}

.welcome p {
  color: #606266;
}

.quick-entry {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 32px;
}

.entry-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  transition: box-shadow 0.2s, transform 0.2s;
}

.entry-card:hover {
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
  transform: translateY(-2px);
}

.entry-card.primary {
  background: linear-gradient(135deg, var(--edu-gradient-start), var(--edu-gradient-end));
  color: #fff;
}

.entry-icon {
  font-size: 28px;
  margin-bottom: 8px;
}

.entry-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 4px;
}

.entry-desc {
  font-size: 13px;
  opacity: 0.85;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.section-header h2 {
  font-size: 18px;
}

.recent-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

@media (max-width: 660px) {
  .quick-entry, .recent-grid { grid-template-columns: 1fr; }
}
</style>
