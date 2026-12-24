// Toshkentga mos daraxt turlari. Har biri ez-tree presetiga qo'yiladigan o'zgarishlar
// (shakl), balandlik oralig'i, po'stloq va barg teksturasi.
//
// LOD0 (≤ ~28 m): to'liq daraxt, ~4–7k uchburchak. LOD1: mayda novdalarsiz va barglarning
// uchdan biri (kattalashtirilgan) — ~1–2k uchburchak. Uzoqda impostor.

const LOW = { sections: { 0: 7, 1: 4, 2: 3, 3: 2 }, segments: { 0: 6, 1: 4, 2: 3, 3: 3 } };

export const SPECIES = {
  // Chinor (Platanus orientalis): yolg'iz o'sganda keng, past boshlanadigan yo'g'on shoxlar,
  // gumbazsimon keng toj — ma'lumot tavsifidagi "keng tarqalgan shoxli yolg'iz daraxt".
  chinor: {
    preset: 'Oak Large',
    height: [14, 19],
    trunkRadius: 0.38,
    bark: 'chinor',
    leaves: 'chinor',
    leafTint: '#b9cfb0', // rang namunaning o'zidan (20-leaves)
    leafGrid: 2, // atlas 2x2: to'rt xil shoxcha
    over: {
      type: 'deciduous',
      branch: {
        levels: 3,
        angle: { 1: 64, 2: 46, 3: 38 },
        children: { 0: 6, 1: 4, 2: 2 },
        force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.018 },
        gnarliness: { 0: 0.06, 1: 0.18, 2: 0.12, 3: 0.08 },
        length: { 0: 30, 1: 26, 2: 12, 3: 5 },
        radius: { 0: 2.8, 1: 0.62, 2: 0.6, 3: 1.1 },
        start: { 1: 0.3, 2: 0.15, 3: 0.0 },
        taper: { 0: 0.62, 1: 0.5, 2: 0.65, 3: 0.75 },
        twist: { 0: 0.1, 1: 0.25, 2: 0, 3: 0 },
        ...LOW,
      },
      leaves: { billboard: 'double', angle: 32, count: 6, start: 0.2, size: 6.6, sizeVariance: 0.5, alphaTest: 0.5 },
    },
  },
  // Terak (Populus nigra 'Italica'): ingichka, baland, ustunsimon
  terak: {
    preset: 'Aspen Large',
    height: [18, 25],
    trunkRadius: 0.3,
    bark: 'oddiy',
    leaves: 'terak',
    leafTint: '#94c062',
    over: {
      branch: {
        levels: 3,
        angle: { 1: 20, 2: 22, 3: 28 },
        children: { 0: 11, 1: 3, 2: 2 },
        force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.03 },
        length: { 0: 62, 1: 13, 2: 6, 3: 3 },
        radius: { 0: 1.6, 1: 0.55, 2: 0.6, 3: 1 },
        start: { 1: 0.14, 2: 0.2, 3: 0 },
        ...LOW,
      },
      leaves: { billboard: 'double', angle: 24, count: 4, start: 0.1, size: 4.3, sizeVariance: 0.4, alphaTest: 0.5 },
    },
  },
  // Majnuntol (Salix babylonica): shoxlari pastga osilgan, ariq bo'yida
  tol: {
    preset: 'Ash Medium',
    height: [9, 12],
    trunkRadius: 0.32,
    bark: 'tol',
    leaves: 'tol',
    leafTint: '#acc86e',
    over: {
      branch: {
        levels: 3,
        angle: { 1: 58, 2: 60, 3: 40 },
        children: { 0: 6, 1: 4, 2: 3 },
        force: { direction: { x: 0, y: -1, z: 0 }, strength: 0.05 },
        gnarliness: { 0: 0.08, 1: 0.12, 2: 0.05, 3: 0.02 },
        length: { 0: 26, 1: 20, 2: 18, 3: 10 },
        radius: { 0: 2.2, 1: 0.5, 2: 0.45, 3: 0.8 },
        start: { 1: 0.45, 2: 0.2, 3: 0.1 },
        ...LOW,
      },
      leaves: { billboard: 'double', angle: 10, count: 5, start: 0.05, size: 5.4, sizeVariance: 0.3, alphaTest: 0.45 },
    },
  },
  // Archa: konussimon, doim yashil (park va bulvar)
  archa: {
    preset: 'Pine Large',
    height: [8, 13],
    trunkRadius: 0.26,
    bark: 'archa',
    leaves: 'archa',
    leafTint: '#78a266',
    over: { branch: { ...LOW, children: { 0: 22, 1: 3, 2: 2 } }, leaves: { billboard: 'double', count: 7, size: 5.6, alphaTest: 0.45 } },
  },
  // Akatsiya (oq akatsiya): ochiq, siyrak toj
  akatsiya: {
    preset: 'Ash Large',
    height: [9, 13],
    trunkRadius: 0.28,
    bark: 'oddiy',
    leaves: 'akatsiya',
    leafTint: '#9ec46a',
    over: {
      branch: {
        levels: 3,
        angle: { 1: 48, 2: 44, 3: 36 },
        children: { 0: 6, 1: 4, 2: 2 },
        length: { 0: 40, 1: 20, 2: 10, 3: 5 },
        start: { 1: 0.4, 2: 0.15, 3: 0 },
        ...LOW,
      },
      leaves: { billboard: 'double', angle: 36, count: 6, start: 0.2, size: 4.4, sizeVariance: 0.5, alphaTest: 0.5 },
    },
  },
  // Butalar: past, zich
  buta: {
    preset: 'Bush 1',
    height: [1.1, 1.9],
    trunkRadius: 0,
    bark: 'oddiy',
    leaves: 'buta',
    leafTint: '#92bd66',
    over: { branch: { sections: { 0: 3, 1: 3, 2: 2, 3: 2 }, segments: { 0: 4, 1: 3, 2: 3, 3: 3 }, children: { 0: 6, 1: 3, 2: 2 } }, leaves: { billboard: 'double', count: 6, size: 6.5, alphaTest: 0.5 } },
  },
};

export const VARIANTS_PER_SPECIES = 6;

/** Chuqur birlashtirish (preset JSON + o'zgarishlar) */
export function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' ? deepMerge(base[k], v) : v;
  }
  return out;
}
