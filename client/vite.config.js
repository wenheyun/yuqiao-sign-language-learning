import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const apiProxy = {
  '/api': 'http://127.0.0.1:3000',
  '/uploads': 'http://127.0.0.1:3000',
};

const spaRoutes = [
  'login',
  'register',
  'learn',
  'translate',
  'credits',
  'admin',
  'admin/words',
  'admin/import',
  'admin/users',
  'admin/logs',
];

function spaFallbacks() {
  return {
    name: 'spa-fallbacks',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (!index) return;
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source });
      for (const route of spaRoutes) {
        this.emitFile({
          type: 'asset',
          fileName: `${route}/index.html`,
          source: index.source,
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), spaFallbacks()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    proxy: apiProxy,
  },
});
