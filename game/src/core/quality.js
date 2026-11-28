// Grafika rejimi: Past / O'rta / Yuqori. Qurilma kuchiga qarab avtomatik tanlanadi,
// foydalanuvchi sozlamalardan (yoki ?q=low|medium|high) o'zgartira oladi.

const STORAGE_KEY = 'sevgi.quality';

export const QUALITY = {
  low: {
    id: 'low',
    label: 'Past',
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 0,
    postprocessing: false,
    antialias: false,
  },
  medium: {
    id: 'medium',
    label: "O'rta",
    maxPixelRatio: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    postprocessing: true,
    antialias: false,
  },
  high: {
    id: 'high',
    label: 'Yuqori',
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    postprocessing: true,
    antialias: true,
  },
};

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

  if (!isMobile) return { tier: 'high', gpu };

  // Zaif mobil GPU'lar: Mali-4xx/T6xx/G5x, Adreno 3xx-5xx, PowerVR
  const weak = /Mali-(4|T6|T7|G31|G51|G52)|Adreno \(TM\) [345]\d\d|PowerVR|SGX/i.test(gpu);
  // Kuchli: Apple GPU, Adreno 7xx, Mali-G7x/G7xx, Immortalis
  const strong = /Apple|Adreno \(TM\) 7\d\d|Mali-G7\d|Mali-G7\d\d|Immortalis/i.test(gpu);

  if (weak || mem <= 3 || cores <= 4) return { tier: 'low', gpu };
  if (strong && mem >= 6) return { tier: 'high', gpu };
  return { tier: 'medium', gpu };
}

export function resolveQuality() {
  const param = new URLSearchParams(location.search).get('q');
  const detected = detectQuality();
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {}
  const tier = QUALITY[param] ? param : QUALITY[saved] ? saved : detected.tier;
  return { ...QUALITY[tier], gpu: detected.gpu, auto: !QUALITY[param] && !QUALITY[saved] };
}

export function saveQuality(tier) {
  try {
    if (QUALITY[tier]) localStorage.setItem(STORAGE_KEY, tier);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}
