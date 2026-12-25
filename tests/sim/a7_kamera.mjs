// A7 kamera sinovi: uy, zinapoya va ko'chada yurganda kamera sakrashi va devorga kirishi o'lchanadi.
// sakrash = kameraning bir kadrdagi siljishi, o'yinchi siljishi ayrilgan (m); 60 FPS ga keltirilgan tezlik (m/s)
import { launch, mkPage, waitFor, setAvatar, AV_M, GAME } from './lib.mjs';
await setAvatar(42, AV_M);
const b = await launch(); const v = setTimeout(() => { console.log('100 s chegara'); b.close(); }, 100000);
try {
  const P = await mkPage(b, { mobile: false, w: 960, h: 540 });
  await P.goto(`${GAME}?q=low&dev=42&stop&soat=13`);
  await waitFor(P, () => window.__sevgi?.homeLife?.home && __sevgi.interiors.inside === 'home', 60000);
  await P.waitForFunction(() => window.__shaharIsidi, null, { timeout: 40000 }).catch(() => {});
  await P.waitForTimeout(1500);
  const yur = async (nom, joy, aylan, ms = 3500, orqa = 0) => {
    await P.evaluate(([j, orqa]) => { const s = __sevgi; if (s.interiors.inside) s.interiors.teleportLocal(j); else { s.player.teleport(j); s.player.setYaw(j.yaw); } s.followCam.setBehind(j.yaw + orqa, 0.16); }, [joy, orqa]);
    await P.waitForTimeout(900);
    await P.keyboard.down('KeyW');
    const r = await P.evaluate(([aylan, ms]) => new Promise((ok) => {
      const s = __sevgi, c = s.world.camera, dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
      let pc = null, pp = null, t0 = performance.now(), pt = t0, n = 0, maks = 0, yig = 0, sak = 0, dev = 0, eski = 0, silk = 0, yo = 0, uz = 0; const joylar = []; let tin = 0; const uzun = [[0, 0, s.renderer.info.programs.length, s.renderer.info.memory.textures, s.renderer.info.memory.geometries]];
      const el = document.querySelector('canvas');
      const f = () => {
        const t = performance.now(), dt = Math.max(0.004, (t - pt) / 1000); pt = t;
        if (aylan) s.followCam.aylantir?.(aylan * dt);
        const cp = c.position.clone(), p = s.player.state.position.clone();
        if (dt >= 0.05) { uz++; uzun.push([Math.round(dt * 1000), Math.round(t - t0), s.renderer.info.programs.length, s.renderer.info.memory.textures, s.renderer.info.memory.geometries]); tin = 2; } else tin--;
        if (pc && dt < 0.05 && tin <= 0) {
          const d = cp.clone().sub(pc).sub(p.clone().sub(pp)), tez = d.length() / dt;
          n++; maks = Math.max(maks, tez); yig += tez; if (tez > 9) { sak++; joylar.push([Math.round(t - t0), +tez.toFixed(0), +cp.distanceTo(p).toFixed(2), +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +(p.distanceTo(pp) / dt).toFixed(0)]); } silk += Math.abs(tez - eski); eski = tez;
          yo += Math.hypot(p.x - pp.x, p.z - pp.z);
          if (dirs.some(([x, y, z]) => { const h = s.physics.raycast(cp, { x, y, z }, 0.11, s.player.collider); return h !== null; })) dev++;
        }
        pc = cp; pp = p;
        t - t0 < ms ? requestAnimationFrame(f) : ok({ kadr: n, sekin: uz, 'maks m/s': +maks.toFixed(1), 'orta m/s': +(yig / n).toFixed(2), silkinish: +(silk / n).toFixed(2), sakrash: sak, 'devorga yaqin': dev, yol: +yo.toFixed(1), joylar: JSON.stringify(joylar), uzun: uzun.length > 1 ? JSON.stringify(uzun) : '' });
      };
      requestAnimationFrame(f);
    }), [aylan, ms]);
    await P.keyboard.up('KeyW');
    console.log(nom.padEnd(20), JSON.stringify(r));
  };
  const S = Math.PI;
  await yur('uy: yo\'lak', { x: 9.4, y: 12, z: -7.4, yaw: S / 2 }, 0);
  await yur('uy: aylanib', { x: 9.4, y: 12, z: -7.4, yaw: S / 2 }, 0.9);
  await yur('uy: devor yonida', { x: 13, y: 12, z: -2.6, yaw: 0 }, -1.1);
  await yur('uy: mehmonxona', { x: 11.4, y: 12, z: -2.6, yaw: S / 2 }, 1.4);
  await yur('zina', { x: 0, y: 12, z: -2, yaw: S }, 0.7, 4000);
  await yur('zinadan tushish', { x: 3.4, y: 12, z: -3, yaw: S }, 0, 4000);
  await P.evaluate(() => __sevgi.interiors.exit()); await P.waitForTimeout(1200);
  await yur('ko\'cha: devor yoni', { x: 100, y: 0.2, z: -15.4, yaw: S / 2 }, 0.7, 4000);
  await yur('ko\'cha: bordyur', { x: 100, y: 0.2, z: -13.6, yaw: 0 }, 0, 3000);
  console.log('xato', JSON.stringify(P.errors.slice(0, 4)));
} finally { clearTimeout(v); await b.close(); }
