// Grafika rejimi: Past / O'rta / Yuqori. Qurilma kuchiga qarab avtomatik tanlanadi,
// foydalanuvchi sozlamalardan (yoki ?q=low|medium|high) o'zgartira oladi.

const STORAGE_KEY = 'sevgi.quality';

export const QUALITY = {
  low: {
    id: 'low',
    treeLod: [12, 30], // daraxt LOD0 / LOD1 masofasi (m), undan uzoqda impostor
    label: 'Past',
    maxPixelRatio: 1,
    // Ko'cha hayoti (telefondagi haqiqiy FPS'ga qarab sozlanadi)
    cars: 14,
    pedsNear: 4, // animatsiyali (skinned) piyodalar
    pedsFar: 60, // arzon siluetlar
    shadows: false,
    shadowMapSize: 0,
    postprocessing: false,
    antialias: false,
    rank: 0,
  },
  medium: {
    id: 'medium',
    treeLod: [16, 40], // daraxt LOD0 / LOD1 masofasi (m), undan uzoqda impostor
    label: "O'rta",
    maxPixelRatio: 1.25,
    cars: 26,
    pedsNear: 6,
    pedsFar: 130,
    shadows: true,
    shadowMapSize: 1024,
    postprocessing: true,
    antialias: false,
    rank: 1,
  },
  high: {
    id: 'high',
    treeLod: [22, 50], // daraxt LOD0 / LOD1 masofasi (m), undan uzoqda impostor
    label: 'Yuqori',
    maxPixelRatio: 1.5,
    cars: 40,
    pedsNear: 12,
    pedsFar: 180,
    shadows: true,
    shadowMapSize: 2048,
    postprocessing: true,
    antialias: true,
    rank: 2,
  },
  // Kompyuter (masalan Ryzen 7 + RTX 3050): to'liq ruxsat, katta soya xaritasi, ko'proq hayot
  ultra: {
    id: 'ultra',
    treeLod: [32, 70], // daraxt LOD0 / LOD1 masofasi (m), undan uzoqda impostor
    label: 'Ultra',
    maxPixelRatio: 2,
    cars: 56,
    pedsNear: 18,
    pedsFar: 240,
    shadows: true,
    shadowMapSize: 4096,
    postprocessing: true,
    antialias: true,
    rank: 3,
  },
};
// 4K: chiqish doim 3840×2160 (ekran kichik bo'lsa ham kadr shu o'lchamda chiziladi). Kuchli videokarta uchun.
QUALITY.k4 = { ...QUALITY.ultra, id: 'k4', label: '4K' };

/** Protsessor ichidagi (o'rnatilgan) grafika: noutbukda brauzer ko'pincha shuni tanlaydi */
export const integratsiya = (gpu) => /Radeon\(TM\)( Vega)?( \d+)? ?Graphics|Radeon Graphics|Intel|Iris|UHD/i.test(gpu) && !/Arc\(TM\) [AB]\d/i.test(gpu);

/** Yuqori yoki undan kuchli rejimmi */
export const atLeastHigh = (q) => (q.rank ?? 0) >= 2;

export const isMobile =
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && window.matchMedia('(pointer: coarse)').matches);

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return String(name || '');
  } catch {
    return '';
  }
}

/** Qurilmaga qarab taxminiy rejim (heuristika, keyin FPS bo'yicha moslanadi) */
export function detectQuality() {
  const gpu = gpuName();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4; // Chrome'da bor, Safari'da yo'q

  if (!isMobile) {
    // Diskret/kuchli GPU: Ultra. Integratsiyalashgan grafika: Yuqori
    const ultra = /RTX|GTX 1[6-9]|RX ?[5-9]\d{3}|Radeon Pro|Apple M[1-9]/i.test(gpu);
    return { tier: ultra ? 'ultra' : 'high', gpu };
  }

  // Zaif mobil GPU'lar: Mali-4xx/T6xx/G5x, Adreno 3xx-5xx, PowerVR
  const weak = /Mali-(4|T6|T7|G31|G51|G52)|Adreno \(TM\) [345]\d\d|PowerVR|SGX/i.test(gpu);
  // Kuchli: Apple GPU, Adreno 7xx, Mali-G7x/G7xx, Immortalis
  const strong = /Apple|Adreno \(TM\) 7\d\d|Mali-G7\d|Mali-G7\d\d|Immortalis/i.test(gpu);

  if (weak || mem <= 3 || cores <= 4) return { tier: 'low', gpu };
  if (strong && mem >= 6) return { tier: 'high', gpu };
  return { tier: 'medium', gpu };
}

export function resolveQuality() {
  const param = import.meta.env.VITE_LOCAL_LOW ? 'low' : new URLSearchParams(location.search).get('q');
  const detected = detectQuality();
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {}
  const tier = QUALITY[param] ? param : QUALITY[saved] ? saved : detected.tier;
  const q = { ...QUALITY[tier], gpu: detected.gpu, auto: !QUALITY[param] && !QUALITY[saved], integr: !isMobile && integratsiya(detected.gpu) };
  // Kompyuterda Past rejimda ham ko'chada quyosh soyasi bor (telefonda yo'q)
  if (tier === 'low' && !isMobile) Object.assign(q, { shadows: true, shadowMapSize: 1024 });
  // O'rnatilgan grafika: Yuqori ko'rinish saqlanadi, og'ir joylari yengilroq (ko'cha 45 FPS dan tushmasin)
  if (tier === 'high' && q.integr) Object.assign(q, { shadowMapSize: 1536, nearShadow: 1024, cars: 28, pedsNear: 8, pedsFar: 130, treeLod: [16, 40] });
  // Sozlash/sinov uchun: ?cars=20&pedsNear=6&pedsFar=80
  const params = new URLSearchParams(location.search);
  for (const k of ['cars', 'pedsNear', 'pedsFar']) {
    const v = parseInt(params.get(k), 10);
    if (Number.isFinite(v) && v >= 0) q[k] = Math.min(v, 200);
  }
  return q;
}

export function saveQuality(tier) {
  try {
    if (QUALITY[tier]) localStorage.setItem(STORAGE_KEY, tier);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}
