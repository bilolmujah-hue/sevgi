// Ovoz tizimi: Web Audio API, hamma tovushlar protsedural (sintez) — tashqi audio fayl va
// litsenziya muammosi yo'q. Brauzer ovozni faqat foydalanuvchi ekranga tekkandan keyin yoqadi:
// shuning uchun birinchi bosishda kontekst ochiladi.
//
// Kanallar: master → { sfx (signal, dvigatel, qadam), ambient (shahar, qushlar, yomg'ir) }

const STORAGE = 'sevgi.audio';
let ctx = null;
let master = null;
const buses = {};
const settings = { master: 0.8, sfx: 0.9, ambient: 0.7 };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem(STORAGE) || '{}'));
} catch {}
const readyCbs = [];

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = settings.master;
  master.connect(ctx.destination);
  for (const k of ['sfx', 'ambient']) {
    buses[k] = ctx.createGain();
    buses[k].gain.value = settings[k];
    buses[k].connect(master);
  }
  for (const cb of readyCbs.splice(0)) cb(ctx);
}

const unlock = () => {
  init();
  if (ctx?.state === 'suspended') ctx.resume();
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume();
});

export const audio = {
  get ctx() { return ctx; },
  bus: (name) => buses[name],
  /** Kontekst tayyor bo'lganda (birinchi bosishdan keyin) chaqiriladi */
  onReady(cb) {
    if (ctx) cb(ctx);
    else readyCbs.push(cb);
  },
  settings,
  setVolume(name, v) {
    settings[name] = v;
    if (name === 'master' && master) master.gain.value = v;
    else if (buses[name]) buses[name].gain.value = v;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(settings));
    } catch {}
  },
};

/** Oq shovqin buferi (shamol, yomg'ir, shina chiyillashi uchun) */
let noiseBuf = null;
export function noiseBuffer() {
  if (!ctx) return null;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** Mashina signali (ikki tonli, bosib turilganda chalinadi). Qaytaradi: stop() */
export function horn(volume = 0.35) {
  if (!ctx) return () => {};
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setTargetAtTime(volume, ctx.currentTime, 0.01);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900;
  bp.Q.value = 0.8;
  bp.connect(g);
  g.connect(buses.sfx);
  const oscs = [415, 494].map((f) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f;
    o.connect(bp);
    o.start();
    return o;
  });
  return () => {
    const t = ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.03);
    oscs.forEach((o) => o.stop(t + 0.2));
  };
}

/** Dvigatel ovozi: arra to'lqin + past chastota filtri, aylanishga qarab balandligi o'zgaradi */
export function createEngineSound() {
  let nodes = null;
  function build() {
    if (nodes || !ctx) return;
    const g = ctx.createGain();
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(buses.sfx);
    // shina chiyillashi (drift)
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer();
    n.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 2200;
    nf.Q.value = 3;
    const ng = ctx.createGain();
    ng.gain.value = 0;
    n.connect(nf).connect(ng).connect(buses.sfx);
    o1.start();
    o2.start();
    n.start();
    nodes = { g, lp, o1, o2, ng };
  }
  return {
    /** rpm: 0..1, load: gaz (0..1), skid: drift (0..1), on: dvigatel ishlayaptimi */
    update(rpm, load, skid, on) {
      if (!ctx) return;
      build();
      const t = ctx.currentTime;
      const f = 38 + rpm * 120;
      nodes.o1.frequency.setTargetAtTime(f, t, 0.05);
      nodes.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      nodes.lp.frequency.setTargetAtTime(300 + rpm * 900 + load * 500, t, 0.08);
      nodes.g.gain.setTargetAtTime(on ? 0.05 + load * 0.06 + rpm * 0.04 : 0, t, 0.1);
      nodes.ng.gain.setTargetAtTime(on ? skid * 0.12 : 0, t, 0.05);
    },
    stop() {
      if (!nodes) return;
      nodes.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      nodes.ng.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
