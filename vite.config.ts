import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Относительные пути: сборка одинаково работает и в корне домена,
  // и в подпапке GitHub Pages (/имя-репозитория/).
  base: './',
  // Нужны только для просмотра dev- и preview-сервера через прокси.
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    // В разработке API запущен отдельно: npm run server.
    proxy: { '/api': 'http://localhost:8787' },
  },
  preview: { host: '0.0.0.0', allowedHosts: true },
});
