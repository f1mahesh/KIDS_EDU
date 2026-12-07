import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const { AI_PORT } = loadEnv(mode, '.', 'AI_PORT');
  const proxy = {
    '/api/colouring': { target: `http://127.0.0.1:${Number(AI_PORT || 3001)}`, changeOrigin: false }
  };

  return {
    base: './',
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy }
  };
});
