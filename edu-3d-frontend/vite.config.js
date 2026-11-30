import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      // 开发环境将 /api 代理到后端，避免跨域
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // 模型文件（GLB/GLTF）由后端静态服务提供；仅代理文件请求，
      // 避免把 /models 前缀的 SPA 前端路由（模型库、详情页等）也转发给后端导致刷新 404
      '^/models/.*\\.(glb|gltf)$': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
