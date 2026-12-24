// CPU profili: jonli o'yinda 5 s, eng ko'p vaqt olgan funksiyalar
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await setAvatar(42, { ...AV_M, bag: 0 });
const browser = await launch();
try {
  const A = await mkPage(browser, { mobile: false, w: +(process.env.W || 1920), h: +(process.env.H || 1080) });
  await A.goto(`${GAME}?dev=42&q=${process.env.Q || 'high'}&soat=${process.argv[2] || 15}&stop${process.env.UY ? '' : '&street'}${process.env.URLQ || ''}`);
  await waitFor(A, () => window.__sevgi?.world && window.__sevgiStats && !document.querySelector('#loading:not(.hidden):not([hidden])')?.offsetParent, 60000);
  await wait(6000);
  const c = await A.context().newCDPSession(A);
  await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start');
  await wait(5000);
  const { profile: p } = await c.send('Profiler.stop');
  console.log('fps', await A.evaluate(() => window.__sevgiStats.fps));
  const by = new Map(p.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of p.nodes) for (const k of n.children || []) par.set(k, n.id);
  const self = new Map(), tot = new Map(); let sum = 0;
  const nom = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`;
  p.samples.forEach((id, i) => { const d = p.timeDeltas[i] / 1000; sum += d; self.set(nom(by.get(id)), (self.get(nom(by.get(id))) || 0) + d); const seen = new Set(); for (let k = id; k; k = par.get(k)) { const q = nom(by.get(k)); if (!seen.has(q)) { seen.add(q); tot.set(q, (tot.get(q) || 0) + d); } } });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / sum * 100).toFixed(1).padStart(5)}%  ${k}`).join('\n');
  console.log('O\'ZI\n' + top(self, 22) + '\nJAMI\n' + top(tot, 34));
  console.log('xatolar', A.errors.length, [...new Set(A.errors)].slice(0, 3).join('\n').slice(0, 500));
} finally { await browser.close(); }
