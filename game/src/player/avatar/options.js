import schema from './schema.json';

// Avatar variantlari: palitralar va nomlar (o'zbekcha). Indekslar schema.json chegaralariga mos.
// Server faqat indekslarni tekshiradi; ranglar va nomlar klientda.

export const SCHEMA = schema;

export const SKIN = ['#f6dcc6', '#efcfb0', '#e6bd98', '#d9a77e', '#c99266', '#b57d52', '#9c6a44', '#835536', '#6a4229', '#4f301d'];

export const HAIR_COLOR = ['#0e0b0a', '#2a1a12', '#3e2618', '#5a3a22', '#7a5230', '#a0703e', '#c69a5a', '#dcc08a', '#8a2e1c', '#b04a2a', '#6b6b6b', '#d6d6d6'];

export const CLOTH = [
  '#f2f2ee', '#1c1d22', '#3a3f4a', '#7b828c', '#1f3d6b', '#3d6fb0', '#2f5a43', '#5f8a4a',
  '#7a1c1c', '#c0392b', '#e07a2e', '#e8c547', '#8a3a7a', '#d98aa8', '#6b4a32', '#c8b89a',
];

export const SHOES = ['#f4f4f0', '#141414', '#5a3a22', '#8a6a4a', '#2b3445', '#c0392b', '#3d6fb0', '#e8c547', '#6b6b6b', '#2f5a43', '#d98aa8', '#c8b89a'];

export const HAIR_STYLES = [
  'Kal', 'Kirpi', 'Qisqa', 'Yon taroq', 'Jingalak', 'Kare',
  "Uzun to'g'ri", 'Dum', 'Tugun', 'Ikki tugun', "O'rim", 'Tik',
];

export const BEARDS = ["Yo'q", 'Qirtishlangan', "Mo'ylov", 'Echki soqol', "To'liq soqol", "Mo'ylov + soqol"];
export const GLASSES = ["Yo'q", 'Dumaloq', "To'rtburchak", "Qora (quyosh)"];
export const WATCHES = ["Yo'q", 'Kumush', 'Oltin', 'Qora sport'];
export const BAGS = ["Yo'q", 'Yelka sumkasi', 'Ryukzak', "Qo'l sumkasi"];
export const ROMOL = ["Yo'q", 'Oq', 'Ko\'k', 'Qizil', 'Yashil', 'Atlas naqshli', 'Qora'];
export const ROMOL_COLORS = [null, '#f2f0ea', '#3d6fb0', '#b0303a', '#2f6a4a', 'atlas', '#1a1a1e'];

/** Dastlabki (o'rtacha) avatar */
export function defaultAvatar(gender = 'f') {
  return {
    gender,
    skin: 2,
    hairStyle: gender === 'm' ? 2 : 6,
    hairColor: 1,
    faceWidth: 0,
    faceLength: 0,
    height: 0,
    shoulders: 0,
    weight: 0,
    beard: 0,
    top: gender === 'm' ? 4 : 13,
    bottomType: 'shim',
    bottom: 1,
    shoes: 0,
    glasses: 0,
    watch: 0,
    bag: 0,
    doppi: 0,
    romol: 0,
    outer: 0,
    outerColor: 1,
  };
}

/** Klientda ham server qoidalarini qo'llaymiz (xato yuborib o'tirmaslik uchun) */
export function normalizeAvatar(a) {
  const out = { ...a };
  for (const [k, spec] of Object.entries(SCHEMA.fields)) {
    if (out[k] === undefined && 'default' in spec) out[k] = spec.default; // keyin qo'shilgan maydon
    if (spec.type === 'int') out[k] = Math.max(spec.min, Math.min(spec.max, Math.round(Number(out[k]) || 0)));
    else if (!spec.values.includes(out[k])) out[k] = spec.values[0];
  }
  if (out.gender !== 'm') out.beard = 0;
  if (out.doppi && out.romol) out.romol = 0;
  delete out.v;
  return out;
}

/** Kanonik kalit (serverdagi imzo bilan bir xil tartib) */
export function avatarKey(a) {
  const n = normalizeAvatar(a);
  return Object.keys(SCHEMA.fields)
    .map((k) => n[k])
    .join('|');
}
