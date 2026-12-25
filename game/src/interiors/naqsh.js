import { sirt, chok } from '../core/sirt.js';
import * as T from 'three';

// Jamoat joylari (podyezd, lift, supermarket) uchun kodda chizilgan materiallar.
// Sifat darajasiga bog'liq emas: Past, O'rta va Yuqorida bir xil ko'rinadi. O'lchamlar metrda.
let seed = 77;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Terrazzo: rangli tosh bo'laklari va ingichka choklar */
const terrazzo = (asos, bolak, chok) => tex(512, 512, (g, w) => {
  g.fillStyle = asos;
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = bolak[i % bolak.length];
    g.globalAlpha = 0.35 + r() * 0.5;
    const x = r() * w, y = r() * w, s = 1.2 + r() * r() * 7, a = r() * 6;
    g.beginPath();
    for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(a + k * 1.26) * s * (0.6 + r() * 0.5), y + Math.sin(a + k * 1.26) * s * (0.6 + r() * 0.5));
    g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = chok;
  g.lineWidth = 2.5;
  for (const p of [0, 256, 512]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, w); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
});
/** Yog'och reykalar: har reykaning tusi va tolasi boshqacha, orasida soya */
const reyka = (R, G, B, n = 8) => tex(512, 512, (g, w, h) => {
  const s = w / n;
  for (let i = 0; i < n; i++) {
    const k = 0.88 + r() * 0.2, x = i * s;
    const q = g.createLinearGradient(x, 0, x + s, 0);
    const c = (m) => `rgb(${(R * k * m) | 0},${(G * k * m) | 0},${(B * k * m) | 0})`;
    q.addColorStop(0, c(0.42)); q.addColorStop(0.1, c(0.8)); q.addColorStop(0.2, c(1.1)); q.addColorStop(0.8, c(0.98)); q.addColorStop(0.92, c(0.7)); q.addColorStop(1, c(0.35));
    g.fillStyle = q;
    g.fillRect(x, 0, s, h);
    for (let j = 0; j < 26; j++) { g.fillStyle = r() < 0.6 ? 'rgba(45,22,8,.13)' : 'rgba(255,225,180,.1)'; g.fillRect(x + s * (0.14 + r() * 0.72), 0, 0.7 + r() * 1.6, h); }
  }
});
const polat = () => tex(256, 256, (g, w) => {
  g.fillStyle = '#c3c6c9';
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(40,46,54,.08)'; g.fillRect(r() * w, 0, 0.6 + r(), w); }
});
const devor = (rang) => tex(256, 256, (g, w) => {
  g.fillStyle = rang;
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(110,90,64,.045)'; g.fillRect(r() * w, r() * w, 1 + r() * 4, 1 + r() * 2); }
});
/** Narx yorliqlari qatori: javon qirrasi (0.8 m) */
const narx = () => tex(512, 32, (g, w, h) => {
  g.fillStyle = '#1f6b52';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) {
    const x = 12 + i * 102;
    g.fillStyle = i === 3 ? '#ffd84a' : '#fffdf4';
    g.fillRect(x, 3, 70, h - 6);
    g.fillStyle = '#23302c';
    g.fillRect(x + 6, 9, 24 + (i % 3) * 8, 3);
    g.font = 'bold 15px system-ui';
    g.fillText(['8 900', '12 500', '6 400', '4 990', '17 000'][i].slice(0, 6), x + 14, h - 7);
  }
});
/** Mahsulot yorlig'i */
const yorliq = () => tex(128, 128, (g, w) => {
  g.fillStyle = '#fffaf0';
  g.fillRect(0, 0, w, w);
  g.fillStyle = '#2f4f46';
  g.fillRect(0, 0, w, 14); g.fillRect(0, w - 14, w, 14);
  g.fillStyle = '#e2953a';
  g.beginPath(); g.arc(64, 54, 22, 0, 7); g.fill();
  g.fillStyle = '#7da04b';
  g.beginPath(); g.ellipse(78, 34, 14, 6, -0.6, 0, 7); g.fill();
  g.fillStyle = '#39322b';
  g.fillRect(28, 86, 72, 7); g.fillRect(40, 99, 48, 4);
});
/** Podyezd uchun so'zana uslubidagi rasm */
const rasm = () => tex(384, 512, (g, w, h) => {
  g.fillStyle = '#f3e6cc';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#9c2f2a'; g.lineWidth = 10; g.strokeRect(20, 20, w - 40, h - 40);
  const gul = (x, y, s) => {
    for (const [k, c, n] of [[1, '#a8322c', 14], [0.72, '#e4a53c', 12], [0.46, '#28547a', 10], [0.22, '#f3e6cc', 8]]) {
      g.fillStyle = c;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.beginPath(); g.arc(x + Math.cos(a) * s * k * 0.72, y + Math.sin(a) * s * k * 0.72, s * k * 0.3, 0, 7); g.fill(); }
      g.beginPath(); g.arc(x, y, s * k * 0.75, 0, 7); g.fill();
    }
  };
  gul(w / 2, h / 2, 112);
  for (const x of [84, w - 84]) for (const y of [92, h - 92]) gul(x, y, 44);
});

let lib = null;
export function naqshlar() {
  if (lib) return lib;
  const std = (o) => new T.MeshStandardMaterial(o);
  lib = {
    pol: std({ map: terrazzo('#e9e2d4', ['#b99f7c', '#8f8a80', '#d6c3a0', '#6f6a62', '#c98f6a', '#fffaf0'], '#b9a98c'), roughness: 0.24 }),
    polYoriq: std({ map: terrazzo('#f0efe9', ['#c9cdca', '#a9b4ae', '#dedbd0', '#8fa39a', '#ffffff'], '#c3c6bf'), roughness: 0.22 }),
    polToq: std({ map: terrazzo('#4a4b4d', ['#7a7770', '#2f3032', '#a08a64', '#8f8f8c', '#5f6468'], '#2b2c2e'), roughness: 0.3 }),
    hoshiya: std({ color: '#7d5b3e', roughness: 0.28 }),
    reyka: std({ map: reyka(176, 122, 76), roughness: 0.5 }),
    yongoq: std({ map: reyka(124, 78, 48, 5), roughness: 0.42 }),
    polat: std({ map: polat(), metalness: 0.62, roughness: 0.34 }),
    devor: std({ map: devor('#f6efe2'), roughness: 0.92 }),
    devorOq: std({ map: devor('#f8f6f0'), roughness: 0.9 }),
    yashil: std({ color: '#1f6b52', roughness: 0.6 }),
    narx: new T.MeshBasicMaterial({ map: narx() }),
    yorliq: std({ map: yorliq(), roughness: 0.6 }),
    rasm: std({ map: rasm(), roughness: 0.85 }),
    yoruq: new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.75, 1.5) }),
  };
  for (const k of ['pol', 'polYoriq', 'polToq']) sirt(chok(lib[k], 1.2), 'boyoq', { kuch: 0.1, rang: 0.06, gad: 0.9 });
  for (const k of ['reyka', 'yongoq']) sirt(chok(lib[k], 3), 'yogoch', { kuch: 0.4, rang: 0.45, gad: 0.5 });
  sirt(lib.hoshiya, 'yogoch', { kuch: 0.4, rang: 0.6, gad: 0.5 });
  sirt(lib.polat, 'metall', { kuch: 0.3, rang: 0.2, gad: 1.1 });
  for (const k of ['devor', 'devorOq']) sirt(lib[k], 'suvoq', { kuch: 0.32, rang: 0.07, gad: 0.2 });
  sirt(lib.yashil, 'boyoq', { kuch: 0.14, rang: 0.08, gad: 0.6 });
  return lib;
}
