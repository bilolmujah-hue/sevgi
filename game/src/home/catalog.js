// Uy mebeli katalogi (klient: ko'rinish, o'lcham, o'tirish joylari). Narx va qulaylik — serverda
// (game_home.FURNITURE); kalitlar bir xil. Modellar: Poly Haven (CC0), public/models/home/*.glb.
//
// Koordinatalar mebelning lokal fazosida: +Z — old tomoni (glTF odati), y — poldan.
// seats: { lx, lz, h (o'tirish balandligi), lie?, side? } — divanda yotish yonboshlab bo'ladi.

/** Divan o'rindiqlari: 2 kishi o'tiradi; biri yotsa (boshi chap uchida) ikkinchisi o'ng chetda o'tiradi */
function sofaSeats(len, h = 0.45) {
  const sx = len * 0.26;
  return [
    { key: 'l', lx: -sx, lz: 0.08, h },
    { key: 'r', lx: sx, lz: 0.08, h },
    // yotish: ildiz oyoq tomonda (o'ng), boshi chapga; yaw = mebel burilishi + 90°
    { key: 'lie', lx: len / 2 - 0.62, lz: 0.06, h, lie: true, side: true, blocks: ['l'], standLx: 0, standLz: 0.75 },
  ];
}

export const KINDS = {
  sofa_big: { label: 'Divan (katta)', model: 'sofa_03', foot: [2.7, 0.9], seats: sofaSeats(2.73, 0.46), sofa: true, pillows: true },
  sofa: { label: 'Divan (ixcham)', model: 'sofa_02', foot: [1.8, 0.8], seats: sofaSeats(1.81, 0.44), sofa: true },
  armchair: { label: 'Kreslo', model: 'ArmChair_01', foot: [0.8, 0.75], seats: [{ key: 's', lx: 0, lz: 0.1, h: 0.44 }] },
  coffee_round: { label: 'Jurnal stoli', model: 'coffee_table_round_01', scale: 0.85, foot: [1.1, 1.1], top: 0.42, round: true },
  coffee_modern: { label: 'Jurnal stoli', model: 'modern_coffee_table_01', foot: [0.6, 1.2], top: 0.39 },
  rug_red: { label: 'Gilam', rug: 'red', size: [2.6, 1.8], flat: true },
  rug_blue: { label: 'Gilam', rug: 'blue', size: [2.4, 1.7], flat: true },
  rug_beige: { label: 'Gilam', rug: 'beige', size: [2.2, 1.6], flat: true },
  plant: { label: 'Gul', model: 'potted_plant_04', scale: 3.2, foot: [0.5, 0.5] },
  painting_registon: { label: 'Rasm', painting: 'registon', wall: true, y: 1.55 },
  painting_chorvoq: { label: 'Rasm', painting: 'chorvoq', wall: true, y: 1.55 },
  painting_lola: { label: 'Rasm', painting: 'lola', wall: true, y: 1.55 },
  lamp: { label: 'Torsher', lamp: true, foot: [0.4, 0.4] },
  tv: { label: 'Televizor', tv: true, foot: [1.4, 0.2], onStand: 0.68 },
  tv_stand: { label: 'TV tumbasi', model: 'modern_wooden_cabinet', scale: 0.8, foot: [1.95, 0.42], top: 0.55 },
  boombox: { label: 'Musiqa markazi', model: 'boombox', stand: 'painted_wooden_nightstand', foot: [0.5, 0.5], music: true },
};

/** Bezash katalogi bo'limlari (topshiriqdagi tartib) */
export const SECTIONS = [
  ['divan', '🛋 Divan va kreslo'],
  ['stol', '🪵 Stol'],
  ['gilam', '🧶 Gilam'],
  ['gul', '🪴 Gul'],
  ['rasm', '🖼 Rasm'],
  ['chiroq', '💡 Chiroq'],
  ['tv', '📺 TV va musiqa'],
];

export const MODEL_FILES = [
  'sofa_02', 'sofa_03', 'ArmChair_01', 'coffee_table_round_01', 'modern_coffee_table_01', 'round_wooden_table_01',
  'dining_chair_02', 'potted_plant_04', 'fancy_picture_frame_01', 'standing_picture_frame_01', 'boombox', 'ornate_mirror_01',
  'vintage_electric_kettle', 'painted_wooden_nightstand', 'throw_pillows_01', 'modern_wooden_cabinet', 'pot_enamel_01',
  'ceramic_vase_01', 'wall_clock',
];

export const yawOf = (r) => ((r || 0) % 8) * (Math.PI / 4);

/** Boshlang'ich mebel (server game_home.STARTER_ITEMS bilan bir xil) — server bilan aloqa yo'q bo'lsa ham uy jihozlangan */
export const STARTER = [
  { id: 1, kind: 'sofa_big', x: 13.0, z: -3.9, r: 0 },
  { id: 2, kind: 'armchair', x: 16.4, z: -2.6, r: 6 },
  { id: 3, kind: 'coffee_round', x: 13.0, z: -1.9, r: 0 },
  { id: 4, kind: 'rug_red', x: 13.0, z: -2.2, r: 0 },
  { id: 5, kind: 'tv_stand', x: 13.0, z: 1.66, r: 4 },
  { id: 6, kind: 'tv', x: 13.0, z: 1.68, r: 4 },
  { id: 7, kind: 'boombox', x: 10.0, z: 1.55, r: 4 },
  { id: 8, kind: 'plant', x: 17.2, z: 1.2, r: 0 },
  { id: 9, kind: 'lamp', x: 9.8, z: -4.2, r: 0 },
  { id: 10, kind: 'painting_registon', x: 13.0, z: -4.93, r: 0 },
];
