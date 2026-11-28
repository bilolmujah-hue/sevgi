import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    // three.js o'zi ~540 KB (gzip ~135 KB): bu kutilgan hajm
    chunkSizeWarningLimit: 800,
  },
  server: { port: 5173 },
});
