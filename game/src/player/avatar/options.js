import schema from './schema.json';

// Avatar variantlari: palitralar va nomlar (o'zbekcha). Indekslar schema.json chegaralariga mos.
// Server faqat indekslarni tekshiradi; ranglar va nomlar klientda.

export const SCHEMA = schema;

/** Juftlik fotorealistik model bilan (rocketbox.js). Yoqilganda oynalarda faqat unda ishlaydigan tanlovlar chiqadi:
 *  obraz (kiyim), mo'ylov, teri tusi. main.js model yuklangach yoqadi */
export const juftlik = { on: false };
export const OBRAZ = {
  m: [[1, "Ko'k sviter, qora jinsi"], [2, 'Zaytun kurtka, kapyushon, kargo'], [3, 'Charm kurtka, jinsi']],
  f: [[1, 'Pushti sviter, burma yubka'], [2, 'Jinsi kurtka, kapyushon, kargo'], [3, 'Olcha rang bomber, keng jinsi']],
};
export const MOYLOV = [[1, "Mo'ylovli"], [0, "Mo'ylovsiz"]];

export const SKIN = ['#f6dcc6', '#efcfb0', '#e6bd98', '#d9a77e', '#c99266', '#b57d52', '#9c6a44', '#835536', '#6a4229', '#4f301d'];

export const HAIR_COLOR = ['#0e0b0a', '#2a1a12', '#3e2618', '#5a3a22', '#7a5230', '#a0703e', '#c69a5a', '#dcc08a', '#8a2e1c', '#b04a2a', '#6b6b6b', '#d6d6d6'];

export const CLOTH = [
  '#f2f2ee', '#1c1d22', '#3a3f4a', '#7b828c', '#1f3d6b', '#3d6fb0', '#2f5a43', '#5f8a4a',
  '#7a1c1c', '#c0392b', '#e07a2e', '#e8c547', '#8a3a7a', '#d98aa8', '#6b4a32', '#c8b89a',
];

export const SHOES = ['#f4f4f0', '#141414', '#5a3a22', '#8a6a4a', '#2b3445', '#c0392b', '#3d6fb0', '#e8c547', '#6b6b6b', '#2f5a43', '#d98aa8', '#c8b89a'];

// ---------------------------------------------------------------- qiymat → model qismi (moslash jadvali)
// Saqlangan eski avatarlar ishlayveradi: indekslar o'zgarmagan, har biri yangi qismga ulanadi.
// Bir jinsda yo'q turmak (masalan yigitda "Dum") eng yaqiniga tushadi. null = qism yo'q.
export const HAIR_ITEMS = {
  m: [null, 'soch_kirpi', 'soch_qisqa', 'soch_taroq', 'soch_jingalak', 'soch_yon', 'soch_toqli', 'soch_toqli', 'soch_toqli', 'soch_toqli', 'soch_toqli', 'soch_tik'],
  f: [null, 'soch_yon', 'soch_yon', 'soch_yon', 'soch_buyra', 'soch_kare', 'soch_uzun', 'soch_dum', 'soch_tugun', 'soch_tolqin', 'soch_orim', 'soch_yon'],
};
export const BEARD_ITEMS = [null, 'soqol_qirtish', 'soqol_moylov', 'soqol_echki', 'soqol_toliq', 'soqol_kalta'];
export const GLASSES_ITEMS = [null, 'koz_dumaloq', 'koz_tort', 'koz_quyosh'];
export const OUTER_ITEMS = [null, 'kurtka', 'palto'];
export const TOP_ITEMS = { m: ['futbolka', 'sviter', 'koylak_yoqali', 'polo'], f: ['futbolka', 'sviter', 'bluzka', 'bluzka'] };
export const BOTTOM_ITEMS = {
  m: { shim: ['jinsi', 'shim_klassik'] },
  f: { shim: ['jinsi', 'shim_klassik'], yubka: ['yubka_midi', 'yubka_uzun'], koylak: ['koylak_atlas', 'koylak_yengil'] },
};
export const SHOE_ITEMS = { m: ['krossovka', 'tufli', 'tufli'], f: ['krossovka', 'etik', 'balet'] };

/** Tanlov ro'yxatlari: [qiymat, nom] — faqat shu jinsda haqiqatan farq qiladigan variantlar */
export const HAIR_CHOICES = {
  m: [[0, 'Kal'], [1, 'Silliq kalta'], [2, 'Qisqa'], [3, 'Yon taroq'], [4, 'Jingalak'], [5, 'Kokilli'], [6, "To'lqinli"], [11, 'Tik']],
  f: [[1, 'Kalta'], [5, 'Kare'], [4, 'Jingalak'], [6, "Uzun to'g'ri"], [9, 'Uzun qatlamli'], [7, 'Dum'], [8, 'Tugun'], [10, 'Yon turmak']],
};
export const TOP_CHOICES = {
  m: [[0, 'Futbolka'], [1, 'Sviter'], [2, "Yoqali ko'ylak"], [3, 'Polo']],
  f: [[0, 'Futbolka'], [1, 'Sviter'], [2, 'Bluzka']],
};
export const BOTTOM_CHOICES = {
  shim: [[0, 'Jinsi'], [1, 'Klassik shim']],
  yubka: [[0, 'Tizzagacha yubka'], [1, 'Uzun yubka']],
  koylak: [[0, "Atlas ko'ylak"], [1, "Yengil ko'ylak"]],
};
export const SHOE_CHOICES = { m: [[0, 'Krossovka'], [1, 'Tufli']], f: [[0, 'Krossovka'], [1, 'Etikcha'], [2, 'Baletka']] };
export const BOTTOM_TYPES = [['shim', 'Shim'], ['yubka', 'Yubka'], ['koylak', "Ko'ylak"]];

/** Avatar qiymatlari → qaysi qismlar va qaysi rangda. Kiyimlar bir-birini kesmaydigan qilib tanlanadi. */
export function resolveLook(a) {
  const g = a.gender === 'm' ? 'm' : 'f';
  const list = []; // {id, color | map}
  const types = BOTTOM_ITEMS[g];
  let type = types[a.bottomType] ? a.bottomType : 'shim';
  let bStyle = a.bottomStyle;
  const outer = OUTER_ITEMS[a.outer];
  if (outer === 'kurtka' && type === 'koylak') [type, bStyle] = ['yubka', 0]; // kurtka ostidan ko'ylakning etagi
  const under = outer === 'palto' && type !== 'shim'; // yopiq palto yubka/ko'ylakni to'liq yopadi
  const bottom = types[type][bStyle] || types[type][0];
  if (!under) list.push({ id: bottom, color: CLOTH[a.bottom], atlas: bottom === 'koylak_atlas' });
  if (outer) list.push({ id: outer, color: CLOTH[a.outerColor], inner: CLOTH[a.top] });
  else if (type !== 'koylak') list.push({ id: TOP_ITEMS[g][a.topStyle] || TOP_ITEMS[g][0], color: CLOTH[a.top] });
  list.push({ id: SHOE_ITEMS[g][a.shoeStyle] || SHOE_ITEMS[g][0], color: SHOES[a.shoes] });
  const hair = HAIR_ITEMS[g][a.hairStyle];
  if (hair && !a.romol) list.push({ id: hair, color: HAIR_COLOR[a.hairColor] });
  if (g === 'm' && BEARD_ITEMS[a.beard]) list.push({ id: BEARD_ITEMS[a.beard], color: HAIR_COLOR[a.hairColor] });
  if (GLASSES_ITEMS[a.glasses]) list.push({ id: GLASSES_ITEMS[a.glasses], color: null });
  if (a.doppi) list.push({ id: 'doppi', color: '#ffffff' });
  else if (a.romol) list.push({ id: 'romol', color: ROMOL_COLORS[a.romol] === 'atlas' ? '#c0392b' : ROMOL_COLORS[a.romol], atlas: ROMOL_COLORS[a.romol] === 'atlas' });
  return { gender: g, list };
}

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
    topStyle: 0,
    bottomStyle: 0,
    shoeStyle: 0,
    obraz: 1,
    moylov: 1,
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
  else if (out.bottomType !== 'shim') out.bottomType = 'shim';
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
