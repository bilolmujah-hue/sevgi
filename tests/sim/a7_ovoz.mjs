// A7 ovoz sinovi: qadamlar, eshik, lift. Ovoz yozib olinadi, har bo'lak uchun balandlik (RMS, cho'qqi) va og'irlik chastotasi chiqadi.
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const b = await launch(); const v = setTimeout(() => { console.log('100 s chegara'); b.close(); }, 100000);
try {
  const P = await mkPage(b, { mobile: false, w: 960, h: 540 });
  await P.addInitScript(() => {
    const o = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (d, ...a) {
      if (d === this.context.destination && !window.__yoz) {
        const s = this.context.createScriptProcessor(4096, 1, 1); window.__yoz = []; window.__sr = this.context.sampleRate;
        s.onaudioprocess = (e) => window.__on && window.__yoz.push(e.inputBuffer.getChannelData(0).slice());
        o.call(this, s); o.call(s, this.context.destination);
      }
      return o.call(this, d, ...a);
    };
  });
  await P.goto(`${GAME}?q=low&dev=42&stop&soat=13`);
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForTimeout(2500);
  await P.mouse.click(480, 300);
  await P.waitForTimeout(500);
  await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 40000 }).catch(() => console.log('shahar isimadi'));
  const olch = async (nom, ish) => {
    const q0 = await P.evaluate(() => { window.__yoz.length = 0; window.__on = 1; return __sevgi.tovushHolati().qadam; });
    const t0 = Date.now(); await ish(); const sek = (Date.now() - t0) / 1000;
    const r = await P.evaluate(() => {
      window.__on = 0; const y = window.__yoz, N = y.length * 4096, a = new Float32Array(N); y.forEach((d, i) => a.set(d, i * 4096));
      let e = 0, p = 0, dif = 0; for (let i = 1; i < N; i++) { e += a[i] * a[i]; p = Math.max(p, Math.abs(a[i])); dif += (a[i] - a[i - 1]) ** 2; }
      return { rms: +(Math.sqrt(e / N)).toFixed(4), choqqi: +p.toFixed(3), hz: Math.round((Math.sqrt(dif / Math.max(e, 1e-12)) * __sr) / 6.283), ...__sevgi.tovushHolati() };
    });
    console.log(nom.padEnd(16), JSON.stringify({ ...r, qadam: r.qadam - q0, 'qadam/s': +((r.qadam - q0) / sek).toFixed(2) }));
  };
  const yur = (joy, ms, shift) => async () => {
    await P.evaluate((j) => { const s = __sevgi; s.interiors.inside ? s.interiors.teleportLocal(j) : (s.player.teleport(j), s.player.setYaw(j.yaw), s.followCam.setBehind(j.yaw, 0.12)); }, joy);
    if (shift) await P.keyboard.down('Shift');
    await P.keyboard.down('KeyW'); await P.waitForTimeout(ms);
    if (process.env.DEBUG) console.log('  tezlik', await P.evaluate(() => { const s = __sevgi, p = s.player.state, o = s.interiors.origin || { x: 0, y: 0, z: 0 }; return [p.speed.toFixed(2), (p.position.x - o.x).toFixed(2), (p.position.y - o.y).toFixed(2), (p.position.z - o.z).toFixed(2), 'band ' + s.interiors.busy, 'otirgan ' + s.interiors.seated].join(' '); }));
    await P.keyboard.up('KeyW');
    if (shift) await P.keyboard.up('Shift');
  };
  await olch('tinch (uy)', () => P.waitForTimeout(1500));
  // gilamsiz, 2.5 m bo'sh yo'l: nur bilan topiladi
  const joy = await P.evaluate(() => {
    const s = __sevgi, o = s.interiors.origin, g = s.interiors.uy.furniture.list.filter((i) => i.kind.startsWith('rug'));
    for (let x = 9; x < 19; x += 0.4) for (let z = -9; z < 3; z += 0.4) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const dx = Math.sin(yaw), dz = Math.cos(yaw), px = -dz, pz = dx;
      const bosh = [-0.35, 0, 0.35].every((e) => [0.35, 0.9].every((h) => s.physics.raycast({ x: o.x + x + px * e, y: 12 + h, z: o.z + z + pz * e }, { x: dx, y: 0, z: dz }, 3, s.player.collider) === null)) && s.physics.raycast({ x: o.x + x, y: 14, z: o.z + z }, { x: 0, y: -1, z: 0 }, 3, s.player.collider) > 1.9;
      const gil = [0, 1, 2, 3].some((k) => Math.abs(x + dx * k - 8.6) < 1.8 && Math.abs(z + dz * k + 8.9) < 1.3 || g.some((i) => Math.hypot(x + dx * k - i.x, z + dz * k - i.z) < 2.4));
      if (bosh && !gil) return { x, y: 12, z, yaw };
    }
    return null;
  });
  console.log('parket joyi', JSON.stringify(joy));
  if (joy) { await olch('parket', yur(joy, 1300)); await olch('parket 2', yur(joy, 1300)); }
  await olch('gilam', yur({ x: 11.4, y: 12, z: -2.5, yaw: Math.PI / 2 }, 900));
  await olch('hammom', yur({ x: 7.5, y: 12, z: -0.7, yaw: 0 }, 900));
  await olch('zina', yur({ x: 0, y: 12, z: -2, yaw: Math.PI }, 1500)); await olch('zina 2', yur({ x: 0, y: 12, z: -2, yaw: Math.PI }, 1500));
  await P.evaluate(() => __sevgi.interiors.teleportLocal({ x: 7.5, y: 12, z: -3.6, yaw: Math.PI })); await P.waitForTimeout(1200);
  await olch('eshik (yotoq)', async () => { await P.evaluate(() => { const h = __sevgi.interiors.ctxOf('home').home; h.apply({ doors: { bed: h.state.doors.bed ? 0 : 1 } }); }); await P.waitForTimeout(2600); if (process.env.DEBUG) console.log('  eshik', await P.evaluate(() => { const i = __sevgi.interiors, d = i.uy.state.doors; return JSON.stringify([d, __sevgi.player.state.position.y, i.uy.ay]); })); });
  await olch('muzlatgich', async () => { await P.evaluate(() => { __sevgi.interiors.teleportLocal({ x: 17, y: 12, z: -9.3, yaw: Math.PI }); __sevgi.interiors.ctxOf('home').home.apply({ fridge: true }); }); await P.waitForTimeout(700); await P.evaluate(() => __sevgi.interiors.ctxOf('home').home.apply({ fridge: false })); await P.waitForTimeout(700); });
  await olch('lift', async () => { await P.evaluate(() => { __sevgi.interiors.teleportLocal({ x: 0, y: 12, z: -9.2, yaw: Math.PI }); }); await P.waitForTimeout(600); await P.evaluate(() => { const n = Date.now(); __sevgi.interiors.lift.receive({ now: n, trip: { start: 5, to: 4, at: n, ms: 3500, open: true } }); }); await P.waitForTimeout(5000); });
  await P.evaluate(() => __sevgi.interiors.exit()); await P.waitForTimeout(1500);
  await olch('kocha (tinch)', () => P.waitForTimeout(4000));
  await olch('yolak', yur({ x: 100, y: 0.2, z: -13.6, yaw: Math.PI / 2 }, 1700));
  await olch('yolak yugurish', yur({ x: 100, y: 0.2, z: -13.6, yaw: Math.PI / 2 }, 1700, 1));
  await P.evaluate(() => __sevgi.interiors.enterAt('market', { x: 0, y: 0, z: -3, yaw: Math.PI })); await P.waitForTimeout(1500);
  await P.waitForTimeout(5000);
  await olch('market', yur({ x: 0, y: 0, z: -3, yaw: Math.PI }, 1500));
  console.log('xato', JSON.stringify(P.errors.slice(0, 4)));
} finally { clearTimeout(v); await b.close(); }
