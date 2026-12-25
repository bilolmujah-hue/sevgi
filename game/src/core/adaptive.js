import { saveQuality } from './quality.js';

// Avtomatik moslashuv. Maqsad: kompyuterda 48+ FPS, telefonda 32+.
// Sekin bo'lsa pog'onama-pog'ona: DOF → o'lcham 0.85 → AO → 0.75 → 0.65 (telefon: faqat o'lcham).
// Tezlik bo'sh qolsa o'lcham bir pog'ona qaytadi; qaytarish yana sekinlashtirsa, boshqa urinilmaydi.
// Topilgan pog'ona eslab qolinadi: keyingi safar o'yin darhol ravon boshlanadi.

const WINDOW = 2.5; // soniya
const ORDER = ['low', 'medium', 'high', 'ultra'];
const KEY = 'sevgi.moslik';

export function createAdaptiveQuality({ quality, mobile = false, applyScale, onTierDrop, shed = null }) {
  const past = mobile ? 32 : 48;
  const POG = mobile ? [1, 0.85, 0.75, 0.65] : [1, 'shed', 0.85, 'shed', 0.75, 0.65];
  const kalit = `${quality.id}|${quality.gpu}`;
  // ?q= bilan sinovda va 4K rejimida (o'lcham va'da qilingan) tegmaymiz
  const disabled = new URLSearchParams(location.search).has('q') || quality.id === 'k4';
  let i = 0;
  let scale = 1;
  let frames = 0;
  let acc = 0;
  let warmup = 4; // birinchi soniyalarda shader kompilyatsiyasi FPS'ni buzadi
  let yomon = 0;
  let yaxshi = 0;
  let qaytdi = false; // hozirgina yuqoriga urindik
  let qulf = false;
  let dropped = false;

  function qoy(n) {
    for (; i < n; ) if (POG[++i] === 'shed') shed?.();
    i = n;
    const s = POG.slice(0, i + 1).filter((v) => v !== 'shed').pop();
    if (s !== scale) applyScale((scale = s));
  }
  function eslab() {
    try { localStorage.setItem(KEY, JSON.stringify({ kalit, i })); } catch {}
  }
  if (!disabled) {
    let bosh = quality.integr && (quality.rank ?? 0) >= 2 ? 4 : 0; // o'rnatilgan grafika: 0.75 dan boshlaydi, tezlik yetsa o'zi ko'taradi
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s?.kalit === kalit && POG[s.i] !== undefined) bosh = s.i;
    } catch {}
    if (bosh) qoy(bosh);
  }

  function update(dt) {
    if (disabled) return;
    if (warmup > 0) {
      warmup -= dt;
      return;
    }
    frames++;
    acc += dt;
    if (acc < WINDOW) return;
    const fps = frames / acc;
    frames = 0;
    acc = 0;
    if (fps < past) {
      yaxshi = 0;
      if (++yomon < 2) return; // bir martalik tutilish hisobga olinmaydi
      yomon = 0;
      if (qaytdi) qulf = true;
      qaytdi = false;
      if (i < POG.length - 1) {
        qoy(i + 1);
        eslab();
      } else if (fps < 26 && !dropped) {
        const k = ORDER.indexOf(quality.id);
        if (k > 0) {
          dropped = true;
          saveQuality(ORDER[k - 1]);
          onTierDrop?.(ORDER[k - 1]);
        }
      }
    } else {
      yomon = 0;
      yaxshi = fps > past + 9 ? yaxshi + 1 : 0;
      if (yaxshi >= 4) qaytdi = false;
      if (yaxshi >= 6 && !qulf && i > 0 && POG[i] !== 'shed') {
        let n = i - 1;
        while (n > 0 && POG[n] === 'shed') n--;
        qoy(n);
        qaytdi = true;
        yaxshi = 0;
        eslab();
      }
    }
  }

  /** Fonda shahar tayyorlanayotganda yoki sahna almashganda: shu soniyalar hisobga olinmaydi */
  function kut(s = 4) {
    warmup = Math.max(warmup, s);
    frames = acc = yomon = 0;
  }

  return { update, kut, get scale() { return scale; } };
}
