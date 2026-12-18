<template>
  <div class="app-shell">
    <NavBar v-if="$route.matched.length && !$route.meta.guest" />
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import NavBar from './components/NavBar.vue';
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: 'Segoe UI Variable Text', 'PingFang SC', 'Microsoft YaHei', -apple-system, sans-serif;
  background: var(--edu-page-bg);
  color: var(--edu-ink);
}

.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-main {
  flex: 1;
  width: 100%;
  max-width: var(--edu-content-width);
  margin: 0 auto;
  padding: clamp(16px, 2.1vw, 28px) clamp(14px, 3vw, 32px) 28px;
}
</style>
