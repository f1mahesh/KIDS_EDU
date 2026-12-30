import { fileURLToPath } from 'node:url';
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
    optimizeDeps: { include: ['@litert-lm/core'] },
    worker: {
      rollupOptions: { output: { inlineDynamicImports: true } }
    },
    build: {
      rollupOptions: {
        input: {
          home: fileURLToPath(new URL('./index.html', import.meta.url)),
          arLab: fileURLToPath(new URL('./ar-lab.html', import.meta.url)),
          bodyAR: fileURLToPath(new URL('./body-ar.html', import.meta.url)),
          cloneStudio: fileURLToPath(new URL('./clone-studio.html', import.meta.url)),
          worksheet: fileURLToPath(new URL('./worksheet-maker.html', import.meta.url)),
          pictureCreation: fileURLToPath(new URL('./picture-creation.html', import.meta.url)),
          schoolPractice: fileURLToPath(new URL('./puzzles-school-practice.html', import.meta.url)),
          schoolProjects: fileURLToPath(new URL('./school-project-ideas.html', import.meta.url)),
          storyStudio: fileURLToPath(new URL('./story-studio.html', import.meta.url))
        }
      }
    },
    server: { proxy },
    preview: { proxy }
  };
});
