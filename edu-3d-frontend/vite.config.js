import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => {
  const backendDir = fileURLToPath(new URL('../edu-3d-backend/', import.meta.url));
  const { PORT = '3000' } = loadEnv(mode, backendDir, 'PORT');
  const target = `http://127.0.0.1:${PORT}`;

  return {
    plugins: [vue()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        // 只代理模型文件，详情页仍由 Vue Router 处理。
        '^/models/.*\\.(glb|gltf)$': { target, changeOrigin: true },
      },
    },
  };
});
