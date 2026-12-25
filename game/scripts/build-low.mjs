import {build} from 'vite';
import {fileURLToPath} from 'node:url';
process.env.VITE_LOCAL_LOW='1';
process.env.VITE_API_URL='http://127.0.0.1:8765';
process.env.VITE_DEV_LOGIN='1';
await build({
  root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,envDir:false,base:'./',
  resolve:{alias:[{find:'./core/postfx.js',replacement:fileURLToPath(new URL('../src/core/low.js',import.meta.url))}]},
  build:{outDir:'dist-dev',target:'es2020',chunkSizeWarningLimit:4500}
});
