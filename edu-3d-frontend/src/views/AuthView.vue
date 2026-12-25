<template>
  <section class="auth-page">
    <div class="auth-intro">
      <img :src="brandLogo" class="auth-logo" alt="启形 3D" width="600" height="200" />
      <h1>3D 教学工作台</h1>
      <p>教师创建和管理教学模型，学生在模型库中探索结构、查看讲解并提问。</p>
    </div>
    <div class="auth-panel">
      <h2>{{ registering ? '创建账号' : '登录账号' }}</h2>
      <form class="auth-form" @submit.prevent="submit">
        <label>
          用户名
          <input v-model.trim="username" autocomplete="username" maxlength="50" required />
        </label>
        <label>
          密码
          <input v-model="password" type="password" :autocomplete="registering ? 'new-password' : 'current-password'"
            :minlength="registering ? 8 : 1" maxlength="128" required />
        </label>
        <fieldset v-if="registering">
          <legend>注册身份</legend>
          <label><input v-model="role" type="radio" value="student" name="role" /> 学生</label>
          <label><input v-model="role" type="radio" value="teacher" name="role" /> 教师</label>
        </fieldset>
        <label v-if="registering && role === 'teacher'">
          教师邀请码
          <input v-model="teacherCode" type="password" autocomplete="off" aria-describedby="teacher-code-hint" required />
          <small id="teacher-code-hint" class="auth-hint">本地演示邀请码：123456</small>
        </label>
        <p v-if="errorMessage" role="alert" class="auth-error">{{ errorMessage }}</p>
        <el-button type="primary" native-type="submit" :loading="submitting" :disabled="submitting">
          {{ registering ? '注册并登录' : '登录' }}
        </el-button>
      </form>
      <p class="auth-switch">
        {{ registering ? '已有账号？' : '还没有账号？' }}
        <router-link :to="{ name: registering ? 'login' : 'register', query: route.query }">
          {{ registering ? '去登录' : '去注册' }}
        </router-link>
      </p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import brandLogo from '../assets/qixing-logo.webp';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const registering = computed(() => route.name === 'register');
const username = ref('');
const password = ref('');
const role = ref('student');
const teacherCode = ref('');
const errorMessage = ref('');
const submitting = ref(false);

watch(registering, () => {
  password.value = '';
  teacherCode.value = '';
  errorMessage.value = '';
});

async function submit() {
  if (submitting.value) return;
  submitting.value = true;
  errorMessage.value = '';
  try {
    const mode = registering.value ? 'register' : 'login';
    const payload = { username: username.value, password: password.value };
    if (registering.value) {
      payload.role = role.value;
      if (role.value === 'teacher') payload.teacherCode = teacherCode.value;
    }
    await user.signIn(mode, payload);
    const redirect = route.query.redirect;
    const target = typeof redirect === 'string' && /^\/(?![\\/])/.test(redirect) ? redirect : '/';
    await router.replace(target);
  } catch (err) {
    errorMessage.value = err.response?.data?.message || '连接失败，请稍后重试';
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.auth-page {
  display: grid;
  grid-template-columns: 1fr 1fr;
  max-width: 860px;
  margin: clamp(10px, 5vh, 64px) auto 24px;
  overflow: hidden;
  background: var(--edu-surface);
  border: 1px solid var(--edu-line);
  border-radius: 20px;
  box-shadow: 0 16px 56px rgba(44, 59, 113, 0.13);
}
.auth-intro, .auth-panel { padding: clamp(24px, 5vw, 52px); }
.auth-intro {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  color: var(--edu-ink);
  background: linear-gradient(145deg, #fcfaf4, var(--edu-tint-blue) 75%, var(--edu-tint-mint));
}
.auth-logo {
  display: block;
  width: min(190px, 100%);
  height: auto;
  mix-blend-mode: multiply;
}
.auth-intro h1 { font-size: clamp(25px, 4vw, 38px); }
.auth-intro p { line-height: 1.7; color: var(--edu-muted); }
.auth-panel h2 { margin-bottom: 22px; }
.auth-form, .auth-form > label { display: grid; gap: 8px; }
.auth-form { gap: 16px; }
.auth-form > label, legend { font-weight: 600; }
.auth-form > label input {
  width: 100%;
  min-height: 43px;
  padding: 8px 12px;
  border: 1px solid #c5ccdd;
  border-radius: 8px;
  font: inherit;
  font-weight: 400;
}
.auth-form input:focus-visible { outline: 2px solid var(--edu-primary); outline-offset: 2px; }
.auth-form fieldset { border: 0; }
.auth-form fieldset label { display: inline-flex; align-items: center; gap: 5px; margin: 8px 18px 0 0; }
.auth-form button { min-height: 43px; }
.auth-hint { color: var(--edu-muted); font-size: 13px; font-weight: 400; line-height: 1.5; }
.auth-error { color: #a42635; }
.auth-switch { margin-top: 20px; }
.auth-switch a { color: #3349b7; font-weight: 600; }
@media (max-width: 660px) {
  .auth-page { grid-template-columns: 1fr; }
  .auth-intro { gap: 10px; }
}
</style>
