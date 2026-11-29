import { saveQuality } from './quality.js';

// Avtomatik moslashuv: Yuqori/Ultra'da FPS 55 dan past bo'lsa avval qimmat effektlar (DOF, keyin AO)
// o'chiriladi (shed). FPS past bo'lsa ekran o'lchamini (pixelRatio) pasaytiradi,
// eng pastiga yetsa ham sekin bo'lsa, keyingi ochilishda grafika rejimini bir pog'ona tushiradi.
// FPS yaxshi bo'lsa, o'lchamni asta qaytaradi.

const LOW_FPS = 28;
const HIGH_FPS = 52;
const WINDOW = 4; // soniya
const MIN_SCALE = 0.7;
const ORDER = ['low', 'medium', 'high', 'ultra'];

export function createAdaptiveQuality({ quality, applyScale, onTierDrop, shed = null }) {
  const SHED_FPS = (quality.rank ?? 0) >= 2 ? 55 : 0;
  let scale = 1;
  let frames = 0;
  let acc = 0;
  let lowStreak = 0;
  let highStreak = 0;
  let warmup = 3; // birinchi soniyalarda shader kompilyatsiyasi FPS'ni buzadi
  let dropped = false;
  const disabled = new URLSearchParams(location.search).has('q'); // qo'lda tanlangan bo'lsa tegmaymiz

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

    if (fps < SHED_FPS && shed?.()) {
      lowStreak = highStreak = 0;
      return;
    }
    if (fps < LOW_FPS) {
      highStreak = 0;
      lowStreak++;
      if (scale > MIN_SCALE) {
        scale = Math.max(MIN_SCALE, +(scale - 0.15).toFixed(2));
        applyScale(scale);
      } else if (lowStreak >= 2 && !dropped) {
        const i = ORDER.indexOf(quality.id);
        if (i > 0) {
          dropped = true;
          saveQuality(ORDER[i - 1]);
          onTierDrop?.(ORDER[i - 1]);
        }
      }
    } else if (fps > HIGH_FPS) {
      lowStreak = 0;
      highStreak++;
      if (highStreak >= 2 && scale < 1) {
        scale = Math.min(1, +(scale + 0.1).toFixed(2));
        applyScale(scale);
        highStreak = 0;
      }
    } else {
      lowStreak = highStreak = 0;
    }
  }

  return { update, get scale() { return scale; } };
}
