import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import './styles/theme.css';
import App from './App.vue';
import router from './router';
import request from './api/request';
import { useUserStore } from './stores/user';

const app = createApp(App);
app.use(createPinia());
const user = useUserStore();
request.interceptors.response.use(undefined, (error) => {
  const route = router.currentRoute.value;
  if (error.response?.status === 401 && !error.config?.silent && user.user) {
    user.user = null;
    router.replace({ name: 'login', query: { redirect: route.fullPath } });
  }
  return Promise.reject(error);
});
app.use(router);
app.use(ElementPlus);
app.mount('#app');
