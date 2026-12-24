<template>
  <div class="home">
    <section class="workbench" aria-labelledby="home-title">
      <div class="workbench-copy">
        <div class="workbench-greeting">
          <p class="greeting">你好，{{ userStore.displayName }}</p>
          <img class="workbench-art" :src="workbenchArt" alt="" fetchpriority="high" />
        </div>
        <h1 id="home-title"><span>3D</span> 教学工作台</h1>
        <p class="workbench-description">
          {{ userStore.isTeacher
            ? '创建教学模型，配上学科讲义，让学生在模型详情里边看边学。'
            : '浏览教学模型，观察空间结构，结合讲义了解每个部位。' }}
        </p>
      </div>
      <nav class="workbench-actions" :class="{ 'has-create': userStore.isTeacher }" aria-label="工作台快捷入口">
        <RouterLink v-if="userStore.isTeacher" class="hero-action hero-create" :to="{ name: 'model-create' }">
          <span class="hero-action-top" aria-hidden="true"><span class="hero-symbol">＋</span><span>↗</span></span>
          <strong>创建模型</strong>
        </RouterLink>
        <RouterLink class="hero-action hero-library" :to="{ name: 'model-list' }">
          <span class="hero-action-top" aria-hidden="true"><span class="hero-symbol">▦</span><span>↗</span></span>
          <strong>浏览模型库</strong>
        </RouterLink>
      </nav>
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
    const { data } = await getModels({ page: 1, pageSize: 3 });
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
  grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding: clamp(24px, 4vw, 50px) clamp(22px, 4.5vw, 58px);
  border: 1px solid #d7dfed;
  border-radius: 22px;
  overflow: hidden;
  background: linear-gradient(107deg, var(--edu-surface) 18%, var(--edu-tint-blue) 70%, var(--edu-tint-mint));
}

.workbench-copy { z-index: 1; min-width: 0; }
.workbench-greeting { display: flex; align-items: center; gap: clamp(8px, 1.15vw, 16px); margin-bottom: 6px; }
.greeting { min-width: 0; color: var(--edu-ink); font-size: clamp(20px, 2.05vw, 28px); font-weight: 750; line-height: 1.25; overflow-wrap: anywhere; }
.workbench h1 { margin-bottom: 10px; font-size: clamp(27px, 4.1vw, 58px); line-height: 1.16; letter-spacing: -.045em; font-weight: 800; }
.workbench h1 span { color: var(--edu-primary); }
.workbench-art { display: block; flex-shrink: 0; width: clamp(74px, 11.3vw, 160px); height: auto; filter: drop-shadow(0 5px 6px #53669026); }
.workbench-description { max-width: 390px; color: var(--edu-muted); line-height: 1.65; font-size: clamp(14px, 1.4vw, 17px); }
.workbench-actions {
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  justify-self: center;
  width: min(100%, 480px);
  min-height: 164px;
  aspect-ratio: 1.62;
}
.workbench-actions::before {
  content: '';
  position: absolute;
  inset: -36px -42px;
  z-index: -1;
  background-image: radial-gradient(circle, #7285a6 1px, transparent 1px);
  background-size: 16px 16px;
  mask-image: radial-gradient(ellipse at center, #000 28%, transparent 73%);
  opacity: .28;
  pointer-events: none;
}

.hero-action, .ask-entry {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid var(--action-edge);
  border-radius: 7px 10px 9px 7px;
  background: linear-gradient(145deg, var(--action-light), var(--action-paper) 78%);
  box-shadow: inset 0 1px 0 #ffffffb3, 0 3px 0 #20364a15, 3px 9px 17px #20364a24;
  color: var(--action-ink);
  text-decoration: none;
  transition: translate .18s ease, box-shadow .18s ease;
}
.hero-action {
  flex-direction: column;
  width: min(84%, 238px);
  aspect-ratio: 1.44;
  padding: clamp(10px, 1.55vw, 22px);
  transform: rotate(var(--action-angle));
}
.hero-action::before, .ask-entry::before {
  content: '';
  position: absolute;
  top: -9px;
  left: 50%;
  width: clamp(43px, 4.6vw, 67px);
  height: 17px;
  background: repeating-linear-gradient(125deg, var(--action-tape) 0 7px, var(--action-light) 7px 14px);
  clip-path: polygon(0 6%, 100% 0, 95% 50%, 100% 95%, 0 100%, 5% 48%);
  transform: translateX(-50%) rotate(var(--tape-angle));
  pointer-events: none;
}
.hero-create, .ask-entry {
  --action-light: #e4f7e9;
  --action-paper: #bfe4cc;
  --action-edge: #add1ba;
  --action-ink: #174a35;
  --action-tape: #82c8a1;
}
.hero-create {
  --action-angle: -7deg;
  --tape-angle: 4deg;
  z-index: 2;
}
.hero-library {
  --action-light: #e7f4fe;
  --action-paper: #c4e2f5;
  --action-edge: #abcde7;
  --action-ink: #204c76;
  --action-tape: #89bddf;
  --action-angle: 6deg;
  --tape-angle: -4deg;
  z-index: 1;
}
.has-create .hero-action { position: absolute; width: 51%; }
.has-create .hero-create { top: 9%; left: 2.5%; }
.has-create .hero-library { right: 2.5%; bottom: 5%; }
.hero-action-top { display: flex; align-items: center; justify-content: space-between; font-size: clamp(15px, 1.5vw, 21px); }
.hero-symbol { display: grid; place-items: center; width: 1.72em; height: 1.72em; border-radius: 50%; background: #ffffffb3; line-height: 1; }
.has-create .hero-library .hero-symbol { margin-inline-start: clamp(14px, 1.8vw, 26px); }
.hero-action strong { font-size: clamp(15px, 1.8vw, 23px); line-height: 1.2; }
.hero-action:is(:hover, :focus-visible), .ask-entry:is(:hover, :focus-visible) { translate: 0 -3px; box-shadow: 3px 11px 19px #20364a36; }
.hero-action:is(:hover, :focus-visible) strong, .ask-entry:is(:hover, :focus-visible) strong { text-decoration: underline; text-underline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  .hero-action, .ask-entry { transition: none; }
  .hero-action:is(:hover, :focus-visible), .ask-entry:is(:hover, :focus-visible) { translate: none; }
}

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
.ask-entry {
  --tape-angle: -5deg;
  align-items: center;
  margin-top: 5px;
  padding: 16px 15px 13px;
}
.ask-entry p { margin-top: 3px; font-size: 12px; line-height: 1.5; }
.ask-entry > span { display: grid; flex: none; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: #ffffffb3; }

@media (min-width: 700px) {
  .recent .model-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 790px) {
  .home-content { grid-template-columns: 1fr; }
  .home-aside { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; }
}
@media (max-width: 680px) {
  .workbench { grid-template-columns: 1fr; gap: 10px; }
  .workbench-actions { max-width: 400px; }
}
@media (max-width: 540px) {
  .workbench { padding: 19px 16px 14px; border-radius: 16px; }
  .workbench-actions::before { inset: -15px; }
  .home-content { margin-top: 18px; }
  .section-header h2 { font-size: 19px; }
  .home-aside { grid-template-columns: 1fr; }
}
</style>
