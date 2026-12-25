import { audio, noiseBuffer } from './index.js';

// Shahar fon shovqini: transport g'uvillashi (past chastotali shovqin), uzoqdagi signal, kunduzi
// qushlar. Ichkarida (interyerda) devor "filtri": past chastota o'tkazgich + balandlik 25% gacha —
// ko'cha shovqini pasayadi. Uyda derazali xonada (balkonda) biroz eshitiladi.

export function createAmbience() {
  let nodes = null;
  let horns = 0;
  let birdsT = 0;
  let inside = 0; // 0 — ko'cha, 1 — ichkari (silliq o'tadi)
  let night = 0;
  let open = 0; // balkon/ochiq deraza: 0..1

  function build(ctx) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const rumble = ctx.createGain();
    rumble.gain.value = 0.22;
    const wall = ctx.createBiquadFilter(); // ichkarida devor/oyna orqali
    wall.type = 'lowpass';
    wall.frequency.value = 8000;
    const out = ctx.createGain();
    out.gain.value = 0;
    src.connect(lp).connect(rumble).connect(wall);
    wall.connect(out);
    out.connect(audio.bus('ambient'));
    src.start();
    // shamol va barglar: sekin to'lqinlanadi
    const sh = ctx.createBufferSource();
    sh.buffer = noiseBuffer();
    sh.loop = true;
    sh.playbackRate.value = 0.7;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.6;
    const shamol = ctx.createGain();
    shamol.gain.value = 0.02;
    sh.connect(bp).connect(shamol).connect(wall);
    sh.start();
    nodes = { ctx, wall, out, rumble, bp, shamol };
  }
  audio.onReady(build);

  function chirp(ctx, at, vol) {
    const o = ctx.createOscillator();
    const e = ctx.createGain();
    o.frequency.setValueAtTime(3000 + Math.random() * 1500, at);
    o.frequency.exponentialRampToValueAtTime(2000 + Math.random() * 600, at + 0.08);
    e.gain.setValueAtTime(0, at);
    e.gain.linearRampToValueAtTime(vol, at + 0.015);
    e.gain.exponentialRampToValueAtTime(0.0005, at + 0.1);
    o.connect(e).connect(nodes.wall);
    o.start(at);
    o.stop(at + 0.12);
  }

  function horn(ctx, at, vol) {
    for (const f of [392, 494]) {
      const o = ctx.createOscillator();
      const e = ctx.createGain();
      o.type = 'square';
      o.frequency.value = f;
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(vol, at + 0.03);
      e.gain.setValueAtTime(vol, at + 0.35);
      e.gain.linearRampToValueAtTime(0, at + 0.45);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      o.connect(lp).connect(e).connect(nodes.wall);
      o.start(at);
      o.stop(at + 0.5);
    }
  }

  /** Yonidan o'tayotgan mashina: chapdan o'ngga (yoki teskari), yaqinlashganda ochiqroq */
  function mashina(ctx, at) {
    const dur = 3.2 + Math.random() * 2.4, yon = Math.random() < 0.5 ? -1 : 1, k = 0.05 + Math.random() * 0.07;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    s.buffer = noiseBuffer();
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(260, at);
    f.frequency.exponentialRampToValueAtTime(1500, at + dur * 0.48);
    f.frequency.exponentialRampToValueAtTime(220, at + dur);
    g.gain.setValueAtTime(0.0004, at);
    g.gain.exponentialRampToValueAtTime(k, at + dur * 0.48);
    g.gain.exponentialRampToValueAtTime(0.0004, at + dur);
    const m = ctx.createOscillator(), mg = ctx.createGain(); // dvigatel, Dopler bilan
    m.type = 'triangle';
    m.frequency.setValueAtTime(92, at);
    m.frequency.setValueAtTime(92, at + dur * 0.4);
    m.frequency.linearRampToValueAtTime(76, at + dur * 0.62);
    mg.gain.value = 0.35;
    s.connect(f).connect(g);
    m.connect(mg).connect(g);
    if (p) {
      p.pan.setValueAtTime(-0.8 * yon, at);
      p.pan.linearRampToValueAtTime(0.8 * yon, at + dur);
      g.connect(p).connect(nodes.wall);
    } else g.connect(nodes.wall);
    for (const n of [s, m]) { n.start(at); n.stop(at + dur + 0.05); }
  }
  /** Tungi chigirtka: tez titroq */
  function chigirtka(ctx, at) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = 3900 + Math.random() * 500;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, at);
    for (let i = 0; i < 9; i++) { g.gain.linearRampToValueAtTime(0.011, at + i * 0.055 + 0.012); g.gain.linearRampToValueAtTime(0, at + i * 0.055 + 0.04); }
    o.connect(g).connect(nodes.wall);
    o.start(at);
    o.stop(at + 0.55);
  }
  let mashT = 2;
  let chigT = 1;
  let vaqt = 0;

  return {
    /** isInside: interyerdami; openAir: 0..1 (balkonda 1); n: tun (0..1) */
    update(dt, { isInside, openAir = 0, n = 0 }) {
      inside += ((isInside ? 1 : 0) - inside) * Math.min(1, dt * 2.5);
      open += (openAir - open) * Math.min(1, dt * 3);
      night = n;
      if (!nodes) return;
      const { ctx, wall, out, rumble } = nodes;
      const muffled = inside * (1 - open * 0.8);
      wall.frequency.value = 8000 * (1 - muffled) + 320 * muffled; // devor: faqat past g'uvillash
      out.gain.value = (1 - muffled * 0.75) * 0.55;
      rumble.gain.value = 0.22 * (1 - night * 0.45);
      vaqt += dt;
      const esish = 0.5 + 0.5 * Math.sin(vaqt * 0.23 + Math.sin(vaqt * 0.11) * 2.2);
      nodes.shamol.gain.value = 0.015 + 0.05 * esish * esish;
      nodes.bp.frequency.value = 380 + 420 * esish;
      if ((mashT -= dt) < 0) {
        mashT = 2.5 + Math.random() * 5 * (1 + night * 1.6);
        mashina(ctx, ctx.currentTime + 0.05);
      }
      if (night > 0.5 && (chigT -= dt) < 0) {
        chigT = 0.8 + Math.random() * 2.2;
        chigirtka(ctx, ctx.currentTime + 0.05);
      }
      // uzoqdagi signal (tunda kamroq)
      if ((horns -= dt) < 0) {
        horns = 6 + Math.random() * 14 * (1 + night);
        horn(ctx, ctx.currentTime + 0.05, 0.02 + Math.random() * 0.025);
      }
      // kunduzi qushlar
      if (night < 0.5 && (birdsT -= dt) < 0) {
        birdsT = 2 + Math.random() * 5;
        const at = ctx.currentTime + 0.05;
        for (let i = 0; i < 2 + ((Math.random() * 3) | 0); i++) chirp(ctx, at + i * 0.13, 0.025 * (1 - night));
      }
    },
  };
}
