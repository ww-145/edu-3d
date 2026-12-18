<template>
  <div class="home">
    <section class="workbench" aria-labelledby="home-title">
      <div class="workbench-copy">
        <p class="greeting">你好，{{ userStore.displayName }}</p>
        <h1 id="home-title"><span>3D</span> 教学工作台</h1>
        <p class="workbench-description">
          {{ userStore.isTeacher
            ? '创建教学模型，配上学科讲义，让学生在模型详情里边看边学。'
            : '浏览教学模型，观察空间结构，结合讲义了解每个部位。' }}
        </p>
        <div class="workbench-actions">
          <RouterLink v-if="userStore.isTeacher" class="hero-action primary" :to="{ name: 'model-create' }">
            创建模型 <span aria-hidden="true">↗</span>
          </RouterLink>
          <RouterLink class="hero-action" :class="{ primary: !userStore.isTeacher }" :to="{ name: 'model-list' }">
            浏览模型库 <span v-if="!userStore.isTeacher" aria-hidden="true">↗</span>
          </RouterLink>
        </div>
      </div>
      <div class="workbench-visual" aria-hidden="true">
        <img :src="workbenchArt" alt="" fetchpriority="high" />
      </div>
    </section>

    <div class="home-content">
      <section class="recent" aria-labelledby="recent-title">
        <div class="section-header">
          <h2 id="recent-title">{{ userStore.isTeacher ? '最近创建的模型' : '近期教学模型' }}</h2>
          <RouterLink class="all-models" :to="{ name: 'model-list' }">查看全部 <span aria-hidden="true">→</span></RouterLink>
        </div>
        <div v-if="loading" class="recent-placeholder">
          <el-skeleton :rows="3" animated />
        </div>
        <div v-else-if="loadError || !recentModels.length" class="recent-placeholder recent-empty">
          <h3>{{ loadError ? '暂时无法加载模型' : '模型库暂时为空' }}</h3>
          <p v-if="!loadError">{{ userStore.isTeacher ? '创建一个带讲义的模型后，就可以在这里预览。' : '教师发布模型后，就可以在这里预览。' }}</p>
          <el-button v-if="loadError" @click="loadRecent">重新加载</el-button>
          <RouterLink v-else-if="userStore.isTeacher" class="all-models" :to="{ name: 'model-create' }">创建模型 <span aria-hidden="true">→</span></RouterLink>
        </div>
        <div v-else class="model-grid">
          <ModelCard v-for="model in recentModels" :key="model.model_id" :model="model" />
        </div>
      </section>

      <aside class="home-aside" aria-label="浏览入口">
        <section class="subject-panel" aria-labelledby="subject-heading">
          <div class="subject-heading">
            <h2 id="subject-heading">按学科浏览</h2>
            <span v-if="!loading && !loadError" class="catalog-count">{{ total }} 个模型</span>
          </div>
          <div class="subject-links">
            <RouterLink
              v-for="subject in SUBJECTS" :key="subject.value"
              :class="`subject-${subject.value}`"
              :to="{ name: 'model-list', query: { subject: subject.value } }"
            >{{ subject.label }} <span aria-hidden="true">↗</span></RouterLink>
          </div>
        </section>
        <RouterLink class="ask-entry" :to="{ name: 'qa' }">
          <div>
            <strong>建模讲解</strong>
            <p>提问建模、渲染和 3D 打印</p>
          </div>
          <span aria-hidden="true">↗</span>
        </RouterLink>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useUserStore } from '../stores/user';
import { getModels } from '../api/model';
import { SUBJECTS } from '../utils/constants';
import ModelCard from '../components/ModelCard.vue';
import workbenchArt from '../assets/workbench-hero.webp';

const userStore = useUserStore();
const recentModels = ref([]);
const total = ref(0);
const loading = ref(true);
const loadError = ref(false);

async function loadRecent() {
  loading.value = true;
  loadError.value = false;
  try {
    const { data } = await getModels({ page: 1, pageSize: 6 });
    recentModels.value = data.list;
    total.value = data.total;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(loadRecent);
</script>

<style scoped>
.workbench {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  align-items: center;
  gap: 16px;
  padding: clamp(24px, 4vw, 50px) clamp(22px, 4.5vw, 58px);
  border: 1px solid #d7dfed;
  border-radius: 22px;
  overflow: hidden;
  background: linear-gradient(107deg, #fffefa 18%, #edf2fb 70%, #e4f3f1);
}

.workbench-copy { z-index: 1; min-width: 0; }
.greeting { color: var(--edu-muted); font-size: 14px; font-weight: 650; overflow-wrap: anywhere; }
.workbench h1 { margin-block: 9px 14px; font-size: clamp(31px, 4.6vw, 62px); line-height: 1.16; letter-spacing: -.045em; font-weight: 800; }
.workbench h1 span { color: var(--edu-primary); }
.workbench-description { max-width: 390px; color: var(--edu-muted); line-height: 1.65; font-size: clamp(14px, 1.4vw, 17px); }
.workbench-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 21px; }

.hero-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-decoration: none;
  min-height: 42px;
  border-radius: 9px;
  border: 1px solid #cbd6e6;
  background: #fffefa;
  padding: 8px 15px;
  font-size: 14px;
  font-weight: 700;
  color: var(--edu-ink);
}
.hero-action:hover { border-color: var(--edu-primary); color: var(--edu-primary); }
.hero-action.primary { background: var(--edu-primary); border-color: var(--edu-primary); color: #fff; }
.hero-action.primary:hover { background: var(--edu-primary-dark); }

.workbench-visual { position: relative; display: grid; place-items: center; min-width: 0; }
.workbench-visual::before {
  content: '';
  position: absolute;
  inset: -60px -60px -45px -26px;
  z-index: -1;
  background-image: radial-gradient(circle, #7285a6 1px, transparent 1px);
  background-size: 16px 16px;
  mask-image: radial-gradient(ellipse at center, #000 28%, transparent 73%);
  opacity: .34;
}
.workbench-visual img { display: block; width: min(100%, 430px); max-height: 260px; object-fit: contain; filter: drop-shadow(0 14px 14px #53669029); }

.home-content { display: grid; grid-template-columns: minmax(0, 1fr) 254px; gap: clamp(16px, 2.25vw, 28px); align-items: start; margin-top: 24px; }
.section-header, .subject-heading { display: flex; align-items: baseline; gap: 10px; justify-content: space-between; }
.section-header { margin-bottom: 13px; }
.section-header h2 { font-size: 23px; line-height: 1.35; letter-spacing: -.02em; }
.all-models { display: inline-flex; align-items: center; gap: 6px; flex: none; color: var(--edu-primary-dark); font-size: 13px; font-weight: 650; text-decoration: none; }
.all-models:hover { text-decoration: underline; }
.recent-placeholder { min-height: 172px; background: var(--edu-surface); border: 1px dashed var(--edu-line); border-radius: 14px; padding: 22px; }
.recent-empty { display: grid; align-content: center; justify-items: start; gap: 8px; }
.recent-empty h3 { font-size: 17px; }
.recent-empty p { color: var(--edu-muted); font-size: 14px; line-height: 1.5; }

.home-aside { display: grid; gap: 11px; }
.subject-panel { padding: 16px; background: var(--edu-surface); border: 1px solid var(--edu-line); border-radius: 14px; }
.subject-heading { margin-bottom: 11px; }
.subject-heading h2 { font-size: 16px; white-space: nowrap; }
.catalog-count { color: var(--edu-muted); font-size: 12px; }
.subject-links { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.subject-links a { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-radius: 6px; padding: 7px 9px; font-size: 13px; font-weight: 600; text-decoration: none; color: var(--edu-ink); background: #e7eefc; }
.subject-links a:hover { box-shadow: inset 0 0 0 1px #7c91c6; }
.subject-links .subject-physics { background: #fcebd9; }
.subject-links .subject-biology { background: #e0f2e7; }
.subject-links .subject-chemistry { background: #eee6f8; }
.subject-links .subject-geography { background: #dff1f1; }
.ask-entry { display: flex; align-items: center; justify-content: space-between; gap: 9px; padding: 13px 15px; background: #dcefe8; border: 1px solid #c9e4da; border-radius: 12px; color: #17493f; text-decoration: none; }
.ask-entry p { margin-top: 3px; font-size: 12px; line-height: 1.5; }
.ask-entry:hover { background: #cee9de; }

@media (max-width: 790px) {
  .home-content { grid-template-columns: 1fr; }
  .home-aside { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; }
}
@media (max-width: 540px) {
  .workbench { grid-template-columns: 1fr; gap: 10px; padding: 19px 16px 10px; border-radius: 16px; }
  .workbench h1 { margin-block: 5px 8px; }
  .workbench-actions { margin-top: 12px; }
  .workbench-visual img { width: min(75%, 240px); max-height: 118px; }
  .workbench-visual::before { inset: -20px; }
  .home-content { margin-top: 18px; }
  .section-header h2 { font-size: 19px; }
  .home-aside { grid-template-columns: 1fr; }
}
</style>
