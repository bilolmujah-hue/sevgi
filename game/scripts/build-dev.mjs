// Sinov uchun to'liq (hamma sifat darajali) lokal yig'ma: O'rta va Yuqorini 127.0.0.1 server bilan ko'rish.
// Keyin Past yig'mani qaytaring: node game/scripts/build-low.mjs
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
delete process.env.VITE_LOCAL_LOW;
process.env.VITE_API_URL = 'http://127.0.0.1:8765';
process.env.VITE_DEV_LOGIN = '1';
await build({ root: fileURLToPath(new URL('../', import.meta.url)), configFile: false, envDir: false, base: './', build: { outDir: 'dist-dev', target: 'es2020', chunkSizeWarningLimit: 4500 } });
