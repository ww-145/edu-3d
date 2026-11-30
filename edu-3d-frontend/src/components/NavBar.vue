<template>
  <header class="navbar">
    <div class="navbar-inner">
      <router-link class="brand" to="/">
        <span class="brand-logo">3D</span>
        <span class="brand-text">教学模型系统</span>
      </router-link>
      <nav class="nav-links">
        <router-link to="/" class="nav-link" :class="{ active: isActive('/') }">首页</router-link>
        <router-link v-if="userStore.isTeacher" to="/generate" class="nav-link" :class="{ active: isActive('/generate') }">
          AI 生成
        </router-link>
        <router-link to="/models" class="nav-link" :class="{ active: isActive('/models') }">模型库</router-link>
        <router-link v-if="userStore.isTeacher" to="/models/create" class="nav-link" :class="{ active: isActive('/models/create') }">
          手动创建
        </router-link>
        <router-link to="/qa" class="nav-link" :class="{ active: isActive('/qa') }">课后答疑</router-link>
        <router-link v-if="userStore.isTeacher" to="/knowledge" class="nav-link" :class="{ active: isActive('/knowledge') }">
          课程资料
        </router-link>
      </nav>
      <div class="user-info">
        <el-tag size="small" type="info">{{ userStore.isTeacher ? '教师端' : '学生端' }}</el-tag>
        <span class="username">{{ userStore.displayName }}</span>
        <el-button text size="small" :loading="signingOut" @click="logout">退出登录</el-button>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';

const router = useRouter();
const userStore = useUserStore();
const signingOut = ref(false);

async function logout() {
  signingOut.value = true;
  try {
    await userStore.signOut();
    await router.replace({ name: 'login' });
  } catch {
    // 请求拦截器显示退出失败的原因。
  } finally {
    signingOut.value = false;
  }
}

function isActive(path) {
  return router.currentRoute.value.path === path;
}
</script>

<style scoped>
.navbar {
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  position: sticky;
  top: 0;
  z-index: 100;
}

.navbar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 16px;
  height: 60px;
  display: flex;
  align-items: center;
  gap: 32px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: inherit;
  text-decoration: none;
}

.brand-logo {
  width: 32px;
  height: 32px;
  background: linear-gradient(135deg, var(--edu-gradient-start), var(--edu-gradient-end));
  color: #fff;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.brand-text {
  font-size: 16px;
  font-weight: 600;
}

.nav-links {
  display: flex;
  gap: 8px;
  flex: 1;
}

.nav-link {
  text-decoration: none;
  color: #606266;
  padding: 6px 14px;
  border-radius: 6px;
  font-size: 14px;
}

.nav-link.active {
  color: var(--edu-primary);
  background: var(--edu-primary-light-9);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.username {
  font-size: 14px;
  color: #303133;
}

@media (max-width: 850px) {
  .navbar-inner { height: auto; min-height: 60px; flex-wrap: wrap; gap: 8px 16px; padding-block: 10px; }
  .nav-links { order: 1; flex-basis: 100%; flex-wrap: wrap; }
  .user-info { margin-left: auto; }
}
</style>
