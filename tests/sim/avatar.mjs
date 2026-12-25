// Avatarlarni ketma-ket suratga olish (bitta brauzer, bitta sahifa): node avatar.mjs papka kadrlar.json
import { launch } from './lib.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const [out, file] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('XATO', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/404|GPU stall|ReadPixels/.test(m.text()) && console.log(m.type(), m.text().slice(0, 300)));
  await p.goto('http://localhost:5173/sinov/avatar.html');
  await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  for (const s of JSON.parse(readFileSync(file))) {
    const url = await p.evaluate((x) => (x.act ? window.duo(x) : window.shot(x)), s);
    writeFileSync(`${out}/${s.name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(JSON.stringify(await p.evaluate(() => ({ calls: window.info().calls, tris: window.info().triangles }))));
} finally { await b.close(); }
