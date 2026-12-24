<template>
  <header class="navbar">
    <div class="navbar-inner">
      <router-link class="brand" to="/">
        <img :src="brandLogo" class="brand-logo" alt="启形 3D 首页" width="600" height="200" />
      </router-link>
      <nav class="nav-links" aria-label="主导航">
        <router-link to="/" class="nav-link" :class="{ active: isActive('/') }">首页</router-link>
        <router-link to="/models" class="nav-link" :class="{ active: isActive('/models') }">模型库</router-link>
        <router-link v-if="userStore.isTeacher" to="/models/create" class="nav-link" :class="{ active: isActive('/models/create') }">
          创建模型
        </router-link>
        <router-link to="/qa" class="nav-link" :class="{ active: isActive('/qa') }">建模讲解</router-link>
      </nav>
      <div class="user-info">
        <span class="role-label">{{ userStore.isTeacher ? '教师端' : '学生端' }}</span>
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
import brandLogo from '../assets/qixing-logo.webp';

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
  background: var(--edu-surface);
  border-bottom: 1px solid var(--edu-line);
  position: sticky;
  top: 0;
  z-index: 100;
}

.navbar-inner {
  max-width: var(--edu-content-width);
  margin: 0 auto;
  padding: 0 var(--edu-content-gutter);
  min-height: 64px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
}

.brand {
  display: flex;
  align-items: center;
  justify-self: start;
}

.brand-logo {
  display: block;
  width: clamp(113px, 12vw, 154px);
  height: auto;
  mix-blend-mode: multiply;
}

.nav-links {
  display: flex;
  gap: 5px;
}

.nav-link {
  text-decoration: none;
  color: var(--edu-muted);
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.nav-link:hover, .nav-link.active {
  color: var(--edu-primary);
  background: var(--edu-primary-light-9);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-self: end;
  min-width: 0;
}

.username {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.role-label {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 7px;
  background: #e1f2eb;
  color: #205a48;
  border-radius: 5px;
}

@media (max-width: 790px) {
  .navbar-inner { grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; padding-block: 9px; }
  .nav-links { grid-row: 2; grid-column: 1 / -1; flex-wrap: wrap; }
  .nav-link { padding: 6px 10px; }
}

@media (max-width: 380px) {
  .username { display: none; }
}
</style>
