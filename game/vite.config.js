import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    // three ~560 KB; rapier-compat ichida wasm base64 bilan
    chunkSizeWarningLimit: 4500, // rapier-compat (wasm base64) ~4.3 MB, gzip ~1.7 MB
  },
  server: { port: 5173 },
});
