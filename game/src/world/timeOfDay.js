import * as THREE from 'three';

// Kun/tun tizimi: soat (0..24) bo'yicha osmon ranglari, quyosh/oy, atrof yorug'ligi,
// tuman, ekspozitsiya, bloom va "tun koeffitsienti" (derazalar, neon, chiroqlar uchun).
//
// O'yin vaqti: 1 o'yin soati = 2 real daqiqa (to'liq sutka = 48 daqiqa).
// Debug: ?soat=19.5 (boshlang'ich vaqt), ?soat=19.5&stop (vaqt to'xtaydi), [ va ] tugmalari.

export const GAME_MINUTES_PER_SECOND = 0.5;

// Kalit kadrlar. Shom va tun eng ko'p sozlangan: o'yinning asosiy kayfiyati shu.
//  h       soat
//  zen     osmon tepasi        hor     ufq
//  sun     quyosh kuchi        sunC    quyosh rangi
//  hemi    atrof yorug'ligi (three'da diffuzga 1/π bilan tushadi, shuning uchun ~2)   hemiS / hemiG   osmon / yer rangi
//  exp     ekspozitsiya        fog     tuman rangi    fogD  tuman zichligi
//  bloom   bloom kuchi
const KEYS = [
  { h: 0.0, zen: '#04081a', hor: '#1b1f42', sun: 0, sunC: '#ffffff', hemi: 1.73, hemiS: '#3a4f8f', hemiG: '#1c1626', exp: 1.2, fog: '#151a35', fogD: 0.0046, bloom: 1.0 },
  { h: 4.8, zen: '#04081a', hor: '#1b1f42', sun: 0, sunC: '#ffffff', hemi: 1.73, hemiS: '#3a4f8f', hemiG: '#1c1626', exp: 1.2, fog: '#151a35', fogD: 0.0046, bloom: 1.0 },
  { h: 5.7, zen: '#18234f', hor: '#6a4a72', sun: 0, sunC: '#ff9a6a', hemi: 1.8, hemiS: '#6a6aa0', hemiG: '#2a2030', exp: 1.0, fog: '#4a3a5a', fogD: 0.0038, bloom: 0.8 },
  { h: 6.5, zen: '#3a5585', hor: '#f3a676', sun: 1.2, sunC: '#ffb27a', hemi: 2.16, hemiS: '#9aaad0', hemiG: '#4a3a34', exp: 0.95, fog: '#c99a86', fogD: 0.0025, bloom: 0.5 },
  { h: 8.0, zen: '#3f7cc4', hor: '#cfe0ef', sun: 3.0, sunC: '#fff1dc', hemi: 2.4, hemiS: '#bcd4ff', hemiG: '#6a5a48', exp: 0.85, fog: '#b9cde0', fogD: 0.0013, bloom: 0.25 },
  { h: 16.0, zen: '#3a74bf', hor: '#c9dcec', sun: 3.0, sunC: '#fff0d8', hemi: 2.4, hemiS: '#bcd4ff', hemiG: '#6a5a48', exp: 0.85, fog: '#b9cde0', fogD: 0.0013, bloom: 0.25 },
  { h: 17.3, zen: '#3d5f9e', hor: '#ffb070', sun: 2.5, sunC: '#ffc27e', hemi: 2.52, hemiS: '#a8b8e0', hemiG: '#6a4a38', exp: 0.88, fog: '#e0a880', fogD: 0.0019, bloom: 0.4 },
  { h: 18.3, zen: '#2c3577', hor: '#ff7a45', sun: 1.3, sunC: '#ff8f4f', hemi: 2.4, hemiS: '#8a86c0', hemiG: '#5a3a38', exp: 1.0, fog: '#d0806a', fogD: 0.0025, bloom: 0.65 },
  { h: 19.0, zen: '#1b1f55', hor: '#c0506e', sun: 0.2, sunC: '#ff6a4a', hemi: 2.16, hemiS: '#6a5aa0', hemiG: '#3a2a3a', exp: 1.1, fog: '#6a3a5a', fogD: 0.0034, bloom: 0.85 },
  { h: 19.8, zen: '#0b1232', hor: '#3c2c62', sun: 0, sunC: '#ffffff', hemi: 1.92, hemiS: '#4a4f9a', hemiG: '#221a2c', exp: 1.2, fog: '#231c40', fogD: 0.0042, bloom: 1.0 },
  { h: 24.0, zen: '#04081a', hor: '#1b1f42', sun: 0, sunC: '#ffffff', hemi: 1.73, hemiS: '#3a4f8f', hemiG: '#1c1626', exp: 1.2, fog: '#151a35', fogD: 0.0046, bloom: 1.0 },
];
const COLOR_KEYS = ['zen', 'hor', 'sunC', 'hemiS', 'hemiG', 'fog'];
const NUM_KEYS = ['sun', 'hemi', 'exp', 'fogD', 'bloom'];
// Kalit ranglarni bir marta Color'ga aylantiramiz (sRGB → linear)
for (const k of KEYS) for (const c of COLOR_KEYS) k[c] = new THREE.Color(k[c]);

export function createTimeOfDay() {
  const params = new URLSearchParams(location.search);
  const start = parseFloat(params.get('soat'));
  let hour = Number.isFinite(start) ? ((start % 24) + 24) % 24 : 17.6;
  let running = !params.has('stop');

  const state = {
    hour,
    night: 0, // 0 kunduz .. 1 to'liq tun (derazalar, neon, chiroqlar)
    dusk: 0, // shom kuchi (0..1): quyosh botayotgan payt
    sunDir: new THREE.Vector3(),
    moonDir: new THREE.Vector3(),
    zen: new THREE.Color(),
    hor: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunIntensity: 0,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0,
    fogColor: new THREE.Color(),
    fogDensity: 0,
    exposure: 1,
    bloom: 0.5,
    label: '',
    changedAt: 0, // env-map qayta yaratish uchun
  };

  addEventListener('keydown', (e) => {
    if (e.code === 'BracketRight') setHour(hour + 0.5);
    if (e.code === 'BracketLeft') setHour(hour - 0.5);
  });

  function setHour(h) {
    hour = ((h % 24) + 24) % 24;
    compute();
  }

  function compute() {
    let i = 0;
    while (i < KEYS.length - 2 && hour >= KEYS[i + 1].h) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = THREE.MathUtils.smoothstep(hour, a.h, b.h);

    state.zen.copy(a.zen).lerp(b.zen, t);
    state.hor.copy(a.hor).lerp(b.hor, t);
    state.sunColor.copy(a.sunC).lerp(b.sunC, t);
    state.hemiSky.copy(a.hemiS).lerp(b.hemiS, t);
    state.hemiGround.copy(a.hemiG).lerp(b.hemiG, t);
    state.fogColor.copy(a.fog).lerp(b.fog, t);
    const n = {};
    for (const k of NUM_KEYS) n[k] = a[k] + (b[k] - a[k]) * t;
    state.sunIntensity = n.sun;
    state.hemiIntensity = n.hemi;
    state.exposure = n.exp;
    state.fogDensity = n.fogD;
    state.bloom = n.bloom;

    // Quyosh yo'li: 6:00 sharqda (+X) chiqadi, 18:00 g'arbda (-X) botadi, janubga og'gan
    const ang = ((hour - 6) / 12) * Math.PI;
    const el = Math.sin(ang);
    state.sunDir.set(Math.cos(ang) * 0.86, el, -0.42).normalize();
    // Oy: quyoshga qarama-qarshi, lekin tunda ham yetarlicha baland
    state.moonDir.set(-state.sunDir.x * 0.7, Math.max(0.35, -el), 0.5).normalize();

    state.night = THREE.MathUtils.clamp((0.06 - el) / 0.22, 0, 1);
    state.dusk = Math.max(0, 1 - Math.abs(hour - 18.6) / 1.4) + Math.max(0, 1 - Math.abs(hour - 6.1) / 1.0) * 0.6;
    state.hour = hour;
    state.label = hour < 5 || hour >= 21 ? 'Tun' : hour < 11 ? 'Ertalab' : hour < 17 ? 'Kunduzi' : 'Kechqurun';
  }

  function update(dt) {
    if (running) hour = (hour + (dt * GAME_MINUTES_PER_SECOND) / 60) % 24;
    compute();
  }

  compute();

  return {
    state,
    update,
    setHour,
    setRunning: (v) => (running = v),
    get clock() {
      const h = Math.floor(hour);
      const m = Math.floor((hour - h) * 60);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    },
  };
}
