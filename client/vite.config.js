import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    coverage: { allowExternal: true, include: ['src/**/*.{js,jsx}', '../shared/diary.mjs'], reporter: ['text', 'html'] }
  },
  server: {
    fs: { allow: ['.', '../shared'] },
    proxy: { '/api': 'http://127.0.0.1:3000' }
  }
});
