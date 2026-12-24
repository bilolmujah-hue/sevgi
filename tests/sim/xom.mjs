// Xom modellarni suratga olish: node tests/sim/xom.mjs natija_papka "nom|query" ...
import { launch } from './lib.mjs';
const [out, ...list] = process.argv.slice(2);
const b = await launch();
await Promise.all([0, 1, 2, 3].map(async (k) => {
  const p = await b.newPage({ viewport: { width: 480, height: 560 } });
  p.on('pageerror', (e) => console.log('XATO', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  for (let i = k; i < list.length; i += 4) {
    const [n, q] = list[i].split('|');
    await p.goto('http://localhost:5173/sinov/xom.html?' + q);
    await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
    await p.screenshot({ path: `${out}/${n}.png` });
  }
}));
await b.close();
