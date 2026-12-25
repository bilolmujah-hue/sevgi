import * as THREE from 'three';
import { createRng } from './rng.js';

// Shahar teksturalari: hammasi canvas'da yaratiladi (yuklab olinadigan fayl yo'q).
// Fasad teksturasi 8×8 "oyna"dan iborat; UV oyna birligida beriladi, RepeatWrapping bilan takrorlanadi.

export const FACADE_GRID = 8;

let maxAniso = 4;
export function setMaxAnisotropy(a) {
  maxAniso = Math.min(8, a);
}

function canvasTex(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  return t;
}

function noise(g, w, h, base, amp, rng, speck = 0) {
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const n = (rng.next() - 0.5) * amp + (rng.next() < speck ? 35 : 0);
    d[i * 4] = base[0] + n;
    d[i * 4 + 1] = base[1] + n;
    d[i * 4 + 2] = base[2] + n;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- yer

export function makeGroundTextures() {
  const rng = createRng(11);
  const asphalt = canvasTex(512, 512, (g, w, h) => {
    noise(g, w, h, [58, 60, 66], 20, rng, 0.004);
    // yamoqlar va dog'lar
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${rng.pick([30, 40, 70])},${rng.pick([30, 40, 70])},${rng.pick([34, 44, 76])},${rng.range(0.08, 0.22)})`;
      g.beginPath();
      g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(15, 70), rng.range(8, 35), rng.range(0, 3), 0, 7);
      g.fill();
    }
    // yoriqlar
    g.strokeStyle = 'rgba(18,18,22,0.55)';
    g.lineWidth = 1.1;
    for (let i = 0; i < 10; i++) {
      g.beginPath();
      let x = rng.range(0, w);
      let y = rng.range(0, h);
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += rng.range(-28, 28)), (y += rng.range(-28, 28)));
      g.stroke();
    }
  });

  // Ho'llik: oq = quruq (g'adir-budur), qora = ko'lmak (silliq, aks beradi). roughnessMap yashil kanalni o'qiydi.
  const asphaltRough = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      // ko'lmaklar 0.75: material roughness bilan ko'paytiriladi (kunduzi ~1 → bilinmaydi, tunda ~0.45 → yaltiraydi)
      for (let i = 0; i < 9; i++) {
        const x = rng.range(0, w);
        const y = rng.range(0, h);
        const r = rng.range(14, 46);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(190,190,190,0.95)');
        gr.addColorStop(0.7, 'rgba(215,215,215,0.6)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(x, y, r * rng.range(1, 2.2), r, rng.range(0, 3), 0, 7);
        g.fill();
      }
    },
    { srgb: false },
  );

  const sidewalk = canvasTex(256, 256, (g, w, h) => {
    noise(g, w, h, [150, 146, 140], 14, rng);
    g.strokeStyle = 'rgba(105,100,95,0.35)';
    g.lineWidth = 1.5;
    for (let i = 0; i <= 4; i++) {
      g.beginPath();
      g.moveTo(i * 64, 0);
      g.lineTo(i * 64, h);
      g.moveTo(0, i * 64);
      g.lineTo(w, i * 64);
      g.stroke();
    }
  });

  const grass = canvasTex(256, 256, (g, w, h) => {
    noise(g, w, h, [70, 92, 48], 30, rng);
    for (let i = 0; i < 1200; i++) {
      g.fillStyle = `rgba(${rng.range(40, 100)},${rng.range(80, 125)},${rng.range(30, 60)},0.55)`;
      g.fillRect(rng.range(0, w), rng.range(0, h), 1, rng.range(2, 5));
    }
  });

  const roof = canvasTex(128, 128, (g, w, h) => noise(g, w, h, [84, 84, 88], 26, rng));

  return { asphalt, asphaltRough, sidewalk, grass, roof };
}

// ---------------------------------------------------------------- fasadlar

export const FACADES = {
  // Shisha devor (Toshkent Siti minoralari): mullionlar, oraliq panellar
  glass: { wall: '#c8d4de', win: ['#75889a', '#5b6f82', '#46586a'], frame: '#8a96a0', mull: 2, winW: 0.92, winH: 0.78, lit: 0.42, litColors: ['#d6ecff', '#fff3dc', '#cfe0ff'] },
  // Oq tosh mehmonxona: chuqur to'rtburchak derazalar
  stone: { wall: '#e8e0d2', win: ['#7d8ea0', '#38485a', '#1a222c'], frame: '#f6f2ea', mull: 3, winW: 0.52, winH: 0.6, lit: 0.55, litColors: ['#ffd9a0', '#ffe8c4'] },
  // Ofis: lenta derazalar
  office: { wall: '#b9c0c6', win: ['#64788a', '#4a5d70', '#364656'], frame: '#9aa2a8', mull: 1, winW: 0.98, winH: 0.55, lit: 0.38, litColors: ['#e6f2ff', '#d8ecff'] },
  // 9 qavatli panel uy (balkonli)
  panel: { wall: '#f7f7f2', win: ['#8fa6bd', '#3c4d60', '#1d2734'], frame: '#f4f2ec', mull: 3, winW: 0.5, winH: 0.5, lit: 0.5, litColors: ['#ffd89a', '#ffeccc', '#ffc890', '#b9dbff'], balcony: true },
  // G'isht (kafe kvartali)
  brick: { wall: '#b98a64', win: ['#7a8c9c', '#34424e', '#1a2028'], frame: '#efe6d8', mull: 3, winW: 0.5, winH: 0.56, lit: 0.55, litColors: ['#ffcf8a', '#ffe0b0'], brick: true },
};

/** Fasad uslubi uchun {map, emissiveMap} */
export function makeFacadeTextures(kind, seed = 1) {
  const f = FACADES[kind];
  const rng = createRng(seed * 97 + kind.length);
  const S = 512;
  const cell = S / FACADE_GRID;
  const lit = [];
  for (let i = 0; i < FACADE_GRID * FACADE_GRID; i++) lit.push(rng.chance(f.lit) ? rng.pick(f.litColors) : null);
  const rngCopy = createRng(seed * 31 + 7);

  const map = canvasTex(S, S, (g) => {
    const c = new THREE.Color(f.wall);
    noise(g, S, S, [c.r * 255, c.g * 255, c.b * 255].map((v) => Math.round(v)), 14, rngCopy);
    if (f.brick) {
      g.fillStyle = 'rgba(90,55,35,0.28)';
      for (let y = 0; y < S; y += 6) for (let x = ((y / 6) % 2) * 7; x < S; x += 14) g.fillRect(x, y, 1, 5);
    }
    for (let r = 0; r < FACADE_GRID; r++) {
      for (let col = 0; col < FACADE_GRID; col++) {
        const x = col * cell;
        const y = r * cell;
        const ww = cell * f.winW;
        const wh = cell * f.winH;
        const wx = x + (cell - ww) / 2;
        const wy = y + cell * 0.18;
        if (f.balcony && col % 3 === 1) {
          g.fillStyle = '#cfc8b8';
          g.fillRect(x + 4, y + cell * 0.12, cell - 8, cell * 0.84);
          g.fillStyle = 'rgba(0,0,0,0.2)';
          g.fillRect(x + 4, y + cell * 0.94, cell - 8, 3);
        }
        const gr = g.createLinearGradient(0, wy, 0, wy + wh);
        gr.addColorStop(0, f.win[0]);
        gr.addColorStop(0.5, f.win[1]);
        gr.addColorStop(1, f.win[2]);
        g.fillStyle = gr;
        g.fillRect(wx, wy, ww, wh);
        // parda / ichki jihoz
        if (rngCopy.chance(0.3)) {
          g.fillStyle = `rgba(${rngCopy.int(170, 235)},${rngCopy.int(160, 215)},${rngCopy.int(140, 200)},0.45)`;
          g.fillRect(wx + 2, wy + 2, ww * rngCopy.range(0.2, 0.45), wh - 4);
        }
        g.strokeStyle = f.frame;
        g.lineWidth = f.mull;
        g.strokeRect(wx, wy, ww, wh);
        if (f.winW < 0.9) {
          g.beginPath();
          g.moveTo(wx + ww / 2, wy);
          g.lineTo(wx + ww / 2, wy + wh);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(wx - 2, wy + wh, ww + 4, 3);
      }
    }
  });

  const emissiveMap = canvasTex(S, S, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    for (let r = 0; r < FACADE_GRID; r++) {
      for (let col = 0; col < FACADE_GRID; col++) {
        const l = lit[r * FACADE_GRID + col];
        if (!l) continue;
        const ww = cell * f.winW;
        const wh = cell * f.winH;
        const wx = col * cell + (cell - ww) / 2;
        const wy = r * cell + cell * 0.18;
        const gr = g.createLinearGradient(0, wy, 0, wy + wh);
        gr.addColorStop(0, l);
        gr.addColorStop(1, new THREE.Color(l).multiplyScalar(0.55).getStyle());
        g.fillStyle = gr;
        g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  });

  return { map, emissiveMap };
}

/** Do'kon vitrinasi (podium birinchi qavati): katta oynalar, ichkarida iliq yorug'lik */
export function makeShopfrontTextures() {
  const rng = createRng(5);
  const W = 512;
  const H = 256; // 4 vitrina × 2 qator (har biri 1 qavat)
  const lit = [];
  for (let i = 0; i < 8; i++) lit.push(rng.pick(['#ffcf8f', '#ffe4c0', '#fff1e0', '#ffd0a8', '#e8f0ff']));
  const draw = (emissive) => (g) => {
    g.fillStyle = emissive ? '#000' : '#2a2a30';
    g.fillRect(0, 0, W, H);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const x = c * 128;
        const y = r * 128;
        if (emissive) {
          const gr = g.createLinearGradient(0, y + 20, 0, y + 120);
          gr.addColorStop(0, lit[r * 4 + c]);
          gr.addColorStop(1, new THREE.Color(lit[r * 4 + c]).multiplyScalar(0.35).getStyle());
          g.fillStyle = gr;
          g.fillRect(x + 8, y + 22, 112, 100);
        } else {
          const gr = g.createLinearGradient(0, y + 20, 0, y + 120);
          gr.addColorStop(0, '#6c7a88');
          gr.addColorStop(1, '#1c222a');
          g.fillStyle = gr;
          g.fillRect(x + 8, y + 22, 112, 100);
          g.strokeStyle = '#b8bcc0';
          g.lineWidth = 3;
          g.strokeRect(x + 8, y + 22, 112, 100);
          g.beginPath();
          g.moveTo(x + 64, y + 22);
          g.lineTo(x + 64, y + 122);
          g.stroke();
          g.fillStyle = '#d8d2c8';
          g.fillRect(x, y, 128, 18); // peshtoq osti
        }
      }
    }
  };
  return { map: canvasTex(W, H, draw(false)), emissiveMap: canvasTex(W, H, draw(true)) };
}

// ---------------------------------------------------------------- yorug'lik dog'lari

/** Radial gradient: chiroq ostidagi yorug'lik dog'i, fara nuri, gallar */
export function makeGlowTexture() {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.15)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { repeat: false },
  );
}
