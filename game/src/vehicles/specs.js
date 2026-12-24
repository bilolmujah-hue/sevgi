// O'zbek ko'chalaridagi mashinalar: o'lchamlar (m), yon profil parametrlari, o'rindiqlar, rang palitrasi.
// Hamma modellar +Z ga qaragan; nol nuqta: g'ildiraklar orasining markazi, y=0 — yer.
// Haydovchi chap tomonda (+X: +Z ga qaraganda chap qo'l tomoni), yo'lovchi o'ngda (-X).
//
// Modellar protsedural (o'zimiz yasaymiz, litsenziya muammosi yo'q). Haqiqiy .glb modellar
// kelsa, shu yerda `glb` maydoni bilan almashtiriladi.

const WHITE = '#f2f2ee';
const SILVER = '#c9ccd0';
const BLACK = '#1b1d21';
const GREY = '#7b8088';
const BLUE = '#1f3d6b';
const RED = '#7a1c1c';
const GREEN = '#2f5a43';
const BEIGE = '#c8b89a';
const SKY = '#4f86b8';
const CHERRY = '#5a1424';

/**
 * kind: kuzov turi (geometry.js). len/w/h: o'lcham. clear: yerdan kuzov ostigacha.
 * belt: deraza pastki chizig'i balandligi. hood/trunk: kapot/bagaj uzunligi (z).
 * wheelZ: [old o'q z, orqa o'q z], r: g'ildirak radiusi, track: g'ildiraklar orasidagi kenglik.
 * seats: [haydovchi, yo'lovchi] — mashina fazosida {x, y (o'rindiq balandligi pol ustidan), z}
 * floor: pol balandligi (personaj shu yerda turadi deb hisoblanadi)
 * mass (kg), power: dvigatel kuchi (N, har yetakchi g'ildirakka), vmax (m/s), drive: 'F'|'R'
 */
export const SPECS = {
  spark: {
    label: 'Spark', kind: 'hatch', len: 3.64, w: 1.6, h: 1.52, clear: 0.3, belt: 0.98, hood: 0.72, trunk: 0.22,
    wheelZ: [1.18, -1.2], r: 0.29, track: 1.38, floor: 0.38, seats: [{ x: 0.36, y: 0.28, z: -0.05 }, { x: -0.36, y: 0.28, z: -0.05 }],
    mass: 950, power: 1700, vmax: 38, drive: 'F', colors: [[WHITE, 0.3], [SILVER, 0.15], [SKY, 0.15], [RED, 0.12], ['#e8c547', 0.08], [BLACK, 0.1], [GREEN, 0.1]],
  },
  nexia: {
    label: 'Nexia', kind: 'sedanBoxy', len: 4.48, w: 1.66, h: 1.39, clear: 0.3, belt: 0.9, hood: 1.15, trunk: 0.95,
    wheelZ: [1.32, -1.2], r: 0.3, track: 1.42, floor: 0.36, seats: [{ x: 0.37, y: 0.26, z: -0.05 }, { x: -0.37, y: 0.26, z: -0.05 }],
    mass: 1050, power: 1900, vmax: 42, drive: 'F', colors: [[WHITE, 0.4], [SILVER, 0.14], [BLACK, 0.12], [CHERRY, 0.12], [BLUE, 0.1], [GREEN, 0.12]],
  },
  cobalt: {
    label: 'Cobalt', kind: 'sedan', len: 4.48, w: 1.73, h: 1.51, clear: 0.32, belt: 0.98, hood: 1.05, trunk: 0.95,
    wheelZ: [1.32, -1.29], r: 0.31, track: 1.48, floor: 0.38, seats: [{ x: 0.38, y: 0.27, z: -0.08 }, { x: -0.38, y: 0.27, z: -0.08 }],
    mass: 1150, power: 2000, vmax: 44, drive: 'F', colors: [[WHITE, 0.5], [SILVER, 0.16], [BLACK, 0.12], [GREY, 0.1], [BEIGE, 0.06], [BLUE, 0.06]],
  },
  gentra: {
    label: 'Gentra', kind: 'sedan', len: 4.52, w: 1.73, h: 1.45, clear: 0.31, belt: 0.95, hood: 1.08, trunk: 0.9,
    wheelZ: [1.35, -1.26], r: 0.31, track: 1.48, floor: 0.37, seats: [{ x: 0.38, y: 0.27, z: -0.08 }, { x: -0.38, y: 0.27, z: -0.08 }],
    mass: 1200, power: 2100, vmax: 46, drive: 'F', colors: [[WHITE, 0.45], [BLACK, 0.18], [SILVER, 0.14], [GREY, 0.1], [CHERRY, 0.07], [BLUE, 0.06]],
  },
  malibu: {
    label: 'Malibu', kind: 'sedanSleek', len: 4.92, w: 1.85, h: 1.46, clear: 0.3, belt: 0.95, hood: 1.25, trunk: 1.0,
    wheelZ: [1.45, -1.4], r: 0.33, track: 1.58, floor: 0.37, seats: [{ x: 0.4, y: 0.27, z: -0.12 }, { x: -0.4, y: 0.27, z: -0.12 }],
    mass: 1450, power: 2700, vmax: 52, drive: 'F', colors: [[BLACK, 0.4], [WHITE, 0.3], [GREY, 0.14], [SILVER, 0.1], [CHERRY, 0.06]],
  },
  damas: {
    label: 'Damas', kind: 'van', len: 3.49, w: 1.4, h: 1.92, clear: 0.28, belt: 1.12, hood: 0.18, trunk: 0.0,
    wheelZ: [1.02, -0.98], r: 0.27, track: 1.22, floor: 0.42, seats: [{ x: 0.32, y: 0.32, z: 0.62 }, { x: -0.32, y: 0.32, z: 0.62 }],
    mass: 900, power: 1500, vmax: 32, drive: 'R', colors: [[WHITE, 0.62], [SILVER, 0.14], [SKY, 0.1], [BEIGE, 0.08], [GREEN, 0.06]],
  },
  taxi: {
    label: 'Taksi', kind: 'sedan', taxi: true, len: 4.48, w: 1.73, h: 1.51, clear: 0.32, belt: 0.98, hood: 1.05, trunk: 0.95,
    wheelZ: [1.32, -1.29], r: 0.31, track: 1.48, floor: 0.38, seats: [{ x: 0.38, y: 0.27, z: -0.08 }, { x: -0.38, y: 0.27, z: -0.08 }],
    mass: 1150, power: 2000, vmax: 44, drive: 'F', colors: [['#f5b800', 1]],
  },
  bus: {
    label: 'Avtobus', kind: 'bus', len: 10.6, w: 2.45, h: 3.0, clear: 0.34, belt: 1.25, hood: 0, trunk: 0,
    wheelZ: [3.55, -2.6], r: 0.48, track: 2.05, floor: 0.6, seats: [{ x: 0.75, y: 0.42, z: 4.3 }, { x: -0.6, y: 0.42, z: 2.6 }],
    mass: 9000, power: 9000, vmax: 22, drive: 'R', colors: [['#0f9a4c', 1]],
  },
  truck: {
    label: 'Yuk mashinasi', kind: 'truck', len: 6.6, w: 2.1, h: 3.05, clear: 0.36, belt: 1.55, hood: 0, trunk: 0,
    wheelZ: [2.35, -1.6], r: 0.42, track: 1.7, floor: 0.95, seats: [{ x: 0.5, y: 0.4, z: 2.45 }, { x: -0.5, y: 0.4, z: 2.45 }],
    mass: 4500, power: 6000, vmax: 26, drive: 'R', colors: [[WHITE, 0.5], [BLUE, 0.25], [GREY, 0.15], [RED, 0.1]],
  },
  // A5 (53-61): uch yangi mashina. O'lchamlar yuklangan modeldan olinadi (models.js)
  sport: {
    label: 'Sport sedan', kind: 'sedanSleek', len: 4.97, w: 1.94, h: 1.5, clear: 0.24, belt: 0.95, hood: 1.4, trunk: 0.9,
    wheelZ: [1.59, -1.46], r: 0.38, track: 1.68, floor: 0.32, seats: [{ x: 0.37, y: 0.3, z: -0.06 }, { x: -0.37, y: 0.3, z: -0.06 }],
    mass: 1900, power: 4600, vmax: 66, drive: 'R', colors: [['#0a18a8', 0.7], [BLACK, 0.15], [WHITE, 0.15]],
  },
  hashamat: {
    label: 'Hashamatli sedan', kind: 'sedanSleek', len: 5.25, w: 1.98, h: 1.55, clear: 0.24, belt: 0.98, hood: 1.4, trunk: 0.9,
    wheelZ: [1.69, -1.52], r: 0.38, track: 1.72, floor: 0.32, seats: [{ x: 0.37, y: 0.3, z: -0.06 }, { x: -0.37, y: 0.3, z: -0.06 }],
    mass: 2100, power: 3900, vmax: 60, drive: 'R', colors: [['#0b0b0d', 0.75], ['#10151f', 0.15], ['#17110f', 0.1]],
  },
  elektr: {
    label: 'Elektr fastbek', kind: 'sedanSleek', len: 4.8, w: 1.92, h: 1.5, clear: 0.22, belt: 0.95, hood: 1.2, trunk: 0.7,
    wheelZ: [1.5, -1.49], r: 0.38, track: 1.66, floor: 0.3, seats: [{ x: 0.37, y: 0.3, z: -0.06 }, { x: -0.37, y: 0.3, z: -0.06 }],
    mass: 2050, power: 4200, vmax: 55, drive: 'R', colors: [[WHITE, 0.6], [GREY, 0.2], [BLUE, 0.1], [BLACK, 0.1]],
  },
};

export const MODEL_IDS = Object.keys(SPECS);

/** Yo'l harakatidagi taqsimot (Toshkent ko'chalari: Cobalt, Nexia, Damas, Spark ko'p) */
export const TRAFFIC_MIX = [
  ['cobalt', 0.2], ['nexia', 0.18], ['gentra', 0.16], ['taxi', 0.14], ['elektr', 0.13], ['sport', 0.09], ['hashamat', 0.1],
];
/** Yo'l chetida turgan mashinalar */
export const PARKED_MIX = [['cobalt', 0.25], ['nexia', 0.22], ['gentra', 0.21], ['elektr', 0.12], ['sport', 0.07], ['hashamat', 0.08], ['taxi', 0.05]];

export function pickWeighted(list, r) {
  let acc = 0;
  for (const [v, w] of list) {
    acc += w;
    if (r <= acc) return v;
  }
  return list[list.length - 1][0];
}

/** Model va tasodif soni bo'yicha rang */
export function pickColor(model, r) {
  return pickWeighted(SPECS[model].colors, r);
}
