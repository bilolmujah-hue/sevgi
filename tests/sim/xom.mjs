// Xom modellarni suratga olish (bitta brauzer, bitta sahifa): node tests/sim/xom.mjs natija_papka "nom|query" ...
import { launch } from './lib.mjs';
const [out, ...list] = process.argv.slice(2);
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 480, height: 560 } });
  p.on('pageerror', (e) => console.log('XATO', e.message)); p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(m.text()));
  for (const x of list) {
    const [n, q] = x.split('|');
    await p.goto('http://localhost:5173/sinov/xom.html?' + q);
    await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
    await p.screenshot({ path: `${out}/${n}.png` });
  }
} finally { await b.close(); }
