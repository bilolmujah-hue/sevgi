import { LINES, EXTENT, MEDIAN_W, LANE_W, MAIN_ROAD_W, roadWidthZ, roadWidthX } from '../city/layout.js';

const MAIN_ROAD_HALF = MAIN_ROAD_W / 2;

// Yo'l tasmalari va svetofor fazalari.
//
// O'ng tomonlama harakat (O'zbekistondagidek):
//   X o'qi bo'ylab: sharqqa (+x) ketayotganlar janubiy (-z) tasmalarda.
//   Z o'qi bo'ylab: shimolga (+z) ketayotganlar g'arbiy (-x) tasmalarda.
// Tasma: { axis: 'x'|'z', dir: ±1, c: ko'ndalang koordinata, line, speed, stops: [to'xtash nuqtalari] }

export const WRAP = EXTENT + 30; // shu chiziqdan o'tgan mashina narigi uchiga ko'chadi (binolar ortida)
export const STOP_BACK = 4.6; // chorraha chetidan to'xtash chizig'igacha

// Ichki ko'chalarda o'ng chekka tasma — to'xtab turgan mashinalar uchun (Toshkentdagidek),
// harakat ichki tasmada. Bulvarda (z=0) 3 tasma, eng chekkasida avtobus bekatlari.
export function buildLanes() {
  const lanes = [];
  for (const z of LINES) {
    const n = z === 0 ? 3 : 2;
    const off0 = z === 0 ? MEDIAN_W / 2 + LANE_W / 2 : LANE_W / 2;
    for (let k = 0; k < n; k++) {
      const off = off0 + k * LANE_W;
      const speed = z === 0 ? 13.5 - k * 1.2 : 11.5 - k;
      const flags = { parking: z !== 0 && k === 1, bus: z === 0 && k === 2 };
      lanes.push(makeLane('x', 1, z - off, z, speed, flags));
      lanes.push(makeLane('x', -1, z + off, z, speed, flags));
    }
  }
  for (const x of LINES) {
    for (let k = 0; k < 2; k++) {
      const off = LANE_W / 2 + k * LANE_W;
      const flags = { parking: k === 1, bus: false };
      lanes.push(makeLane('z', 1, x - off, x, 11.5 - k, flags));
      lanes.push(makeLane('z', -1, x + off, x, 11.5 - k, flags));
    }
  }
  return lanes;
}

/** Avtobus bekatlari: bulvar bo'yida, kvartallar o'rtasida (chorrahadan uzoqda).
 *  x: bekat markazi; side: -1 janubiy (sharqqa ketadiganlar), +1 shimoliy (g'arbga) */
export const BUS_STOPS = [-127, -42, 42, 127].flatMap((x) => [
  { x: x + 6, side: -1, dir: 1 },
  { x: x - 6, side: 1, dir: -1 },
]);
export const BUS_STOP_Z = MAIN_ROAD_HALF + 1.7; // trotuarda, bordyurdan 1.7 m

function makeLane(axis, dir, c, line, speed, flags = {}) {
  // Shu tasma kesib o'tadigan chorrahalar va ularning to'xtash chiziqlari
  const stops = LINES.map((cross) => {
    const crossW = axis === 'x' ? roadWidthX(cross) : roadWidthZ(cross);
    return { at: cross - dir * (crossW / 2 + STOP_BACK), cross, intersection: axis === 'x' ? key(cross, line) : key(line, cross) };
  });
  const lane = { axis, dir, c, line, speed, stops, cars: [], parking: !!flags.parking, bus: !!flags.bus, busStops: [] };
  if (lane.bus) lane.busStops = BUS_STOPS.filter((b) => b.dir === dir).map((b) => b.x).sort((a, b) => (a - b) * dir);
  return lane;
}

export const key = (x, z) => `${x},${z}`;

// ---------------------------------------------------------------- svetoforlar

// Sikl (soniya): X yo'nalishi yashil → sariq → hammasi qizil → Z yashil → sariq → hammasi qizil
const GREEN = 13;
const YELLOW = 3;
const ALL_RED = 1.5;
export const CYCLE = (GREEN + YELLOW + ALL_RED) * 2;

/** Chorraha uchun faza siljishi: bulvar bo'ylab "yashil to'lqin" */
const offsetFor = (x, z) => ((x / 85) * 4.5 + (z / 85) * 2 + 100 * CYCLE) % CYCLE;

/** 'G' | 'Y' | 'R' — axis yo'nalishidagi harakat uchun */
export function signal(x, z, axis, t) {
  const p = (t + offsetFor(x, z)) % CYCLE;
  const half = GREEN + YELLOW + ALL_RED;
  const local = axis === 'x' ? p : (p + half) % CYCLE;
  if (local < GREEN) return 'G';
  if (local < GREEN + YELLOW) return 'Y';
  return 'R';
}
