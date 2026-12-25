import { normalizeAvatar, avatarKey } from './options.js';

// Seed bilan tasodifiy avatar. Bir xil seed → bir xil odam (multiplayer va NPC uchun muhim).

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * genders: mavjud modellar (['f'] yoki ['m','f']).
 * Realistik taqsimot: aksessuarlar kamroq, ekstremal gavda kamroq.
 */
export function randomAvatar(seed, genders = ['m', 'f']) {
  const r = rng(seed);
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const bell = () => Math.round(((r() + r() + r()) / 3 - 0.5) * 20); // -10..10, o'rtaga yaqin
  const gender = genders[Math.floor(r() * genders.length)];
  const m = gender === 'm';
  const a = {
    gender,
    skin: int(0, 7),
    hairStyle: m ? [0, 1, 2, 2, 3, 3, 4, 11, 6][int(0, 8)] : [4, 5, 6, 6, 7, 7, 8, 9, 10, 2][int(0, 9)],
    hairColor: r() < 0.08 ? int(6, 11) : int(0, 5),
    faceWidth: bell(),
    faceLength: bell(),
    height: bell(),
    shoulders: bell(),
    weight: bell(),
    beard: m && r() < 0.45 ? int(1, 5) : 0,
    top: int(0, 15),
    bottomType: m ? 'shim' : ['shim', 'shim', 'yubka', 'yubka', 'koylak'][int(0, 4)],
    bottom: int(0, 15),
    shoes: int(0, 11),
    glasses: r() < 0.22 ? int(1, 3) : 0,
    watch: r() < 0.3 ? int(1, 3) : 0,
    bag: r() < 0.28 ? int(1, 3) : 0,
    doppi: m && r() < 0.12 ? 1 : 0,
    romol: !m && r() < 0.16 ? int(1, 6) : 0,
    topStyle: int(0, m ? 3 : 2),
    bottomStyle: int(0, 1),
    shoeStyle: int(0, m ? 1 : 2),
    outer: r() < 0.25 ? int(1, 2) : 0,
    outerColor: [1, 2, 3, 4, 6, 8, 14, 15][int(0, 7)],
    obraz: int(1, 3),
  };
  return normalizeAvatar(a);
}

/**
 * Bir-biridan farq qiladigan n ta avatar (kalitlari takrorlanmaydi va `exclude` dagilardan farq qiladi).
 */
export function uniqueAvatars(n, baseSeed, genders, exclude = []) {
  const seen = new Set(exclude.map(avatarKey));
  const out = [];
  let seed = baseSeed;
  while (out.length < n) {
    const a = randomAvatar(seed++, genders);
    const k = avatarKey(a);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
}
