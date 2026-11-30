import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Generate from '../views/Generate.vue';
import ModelList from '../views/ModelList.vue';
import ModelCreate from '../views/ModelCreate.vue';
import QaAsk from '../views/QaAsk.vue';
import AuthView from '../views/AuthView.vue';
import { useUserStore } from '../stores/user';

const routes = [
  { path: '/', name: 'home', component: Home, meta: { title: '首页' } },
  { path: '/login', name: 'login', component: AuthView, meta: { title: '登录', guest: true } },
  { path: '/register', name: 'register', component: AuthView, meta: { title: '注册', guest: true } },
  { path: '/generate', name: 'generate', component: Generate, meta: { title: '生成模型', teacher: true } },
  { path: '/models', name: 'model-list', component: ModelList, meta: { title: '模型库' } },
  { path: '/models/create', name: 'model-create', component: ModelCreate, meta: { title: '创建模型', teacher: true } },
  { path: '/models/:id', name: 'model-detail', component: () => import('../views/ModelDetail.vue'), meta: { title: '模型详情' } },
  { path: '/qa', name: 'qa', component: QaAsk, meta: { title: '课后答疑' } },
  { path: '/knowledge', name: 'knowledge', component: () => import('../views/CourseKnowledge.vue'), meta: { title: '课程资料', teacher: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const user = useUserStore();
  try {
    await user.restore();
  } catch {
    // 登录表单可在服务恢复后重新提交。
  }
  if (to.meta.guest) return user.user ? { name: 'home' } : true;
  if (!user.user) return { name: 'login', query: { redirect: to.fullPath } };
  if (to.meta.teacher && !user.isTeacher) return { name: 'model-list' };
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 3D教学模型系统` : '3D教学模型系统';
});

export default router;
