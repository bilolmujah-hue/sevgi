// Toshkent Siti tuman rejasi: ko'chalar tarmog'i va kvartallar.
//
//   Asosiy bulvar: z = 0 bo'ylab (sharq → g'arb), 24 m keng, o'rtada chinorli ajratgich.
//   Quyosh g'arbda (-X) botadi: bulvar bo'ylab g'arbga qaraganda shom ko'chaning oxirida.
//   Qolgan ko'chalar 14 m (har tomonda 2 tasma). Trotuar kvartal ichida, 0.15 m baland.

export const CURB_H = 0.15;
export const SIDEWALK_W = 5;
export const LANE_W = 3.5;

export const LINES = [-170, -85, 0, 85, 170];
export const MAIN_ROAD_W = 24; // z = 0 bulvar
export const ROAD_W = 14;
export const MEDIAN_W = 3; // bulvar o'rtasidagi ajratgich
export const EXTENT = 250; // shahar chegarasi (±), undan tashqarida skyline
export const PLAY_BOUND = 236; // o'yinchi shu chiziqdan chiqolmaydi

/** z yo'nalishidagi ko'cha kengligi (X o'qi bo'ylab cho'zilgan ko'chalar) */
export const roadWidthZ = (z) => (z === 0 ? MAIN_ROAD_W : ROAD_W);
export const roadWidthX = () => ROAD_W;

/**
 * Kvartallar: har biri {x0,x1,z0,z1,cx,cz,w,d,type,name}.
 * Ichki 4×4 + tashqi halqa (±170 dan ±250 gacha).
 */
export function buildBlocks() {
  const xs = [-EXTENT, ...LINES, EXTENT];
  const zs = [-EXTENT, ...LINES, EXTENT];
  const blocks = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const xa = xs[i];
      const xb = xs[i + 1];
      const za = zs[j];
      const zb = zs[j + 1];
      const x0 = xa === -EXTENT ? xa : xa + roadWidthX() / 2;
      const x1 = xb === EXTENT ? xb : xb - roadWidthX() / 2;
      const z0 = za === -EXTENT ? za : za + roadWidthZ(za) / 2;
      const z1 = zb === EXTENT ? zb : zb - roadWidthZ(zb) / 2;
      const outer = i === 0 || j === 0 || i === xs.length - 2 || j === zs.length - 2;
      blocks.push({
        i,
        j,
        x0,
        x1,
        z0,
        z1,
        cx: (x0 + x1) / 2,
        cz: (z0 + z1) / 2,
        w: x1 - x0,
        d: z1 - z0,
        outer,
        type: outer ? 'outer' : 'mixed',
        name: '',
      });
    }
  }

  // Bulvar bo'yidagi asosiy kvartallar (qo'lda belgilangan, kompozitsiya uchun)
  const at = (cx, cz) => blocks.find((b) => b.x0 < cx && b.x1 > cx && b.z0 < cz && b.z1 > cz);
  const assign = (cx, cz, type, name = '') => {
    const b = at(cx, cz);
    if (b) Object.assign(b, { type, name });
  };
  // Shimol tomoni (z > 0)
  assign(-128, 40, 'hotel', 'Grand Tashkent');
  assign(-42, 40, 'twinTowers', 'Tashkent City');
  assign(42, 40, 'mall', "Navro'z savdo markazi");
  assign(128, 40, 'towers');
  // Janub tomoni (z < 0)
  assign(-128, -40, 'cafes');
  assign(-42, -40, 'park', 'Tashkent City Park');
  assign(42, -40, 'plaza', 'Oqshom');
  assign(128, -40, 'residential');
  // Ikkinchi qator
  assign(-128, 128, 'towers');
  assign(-42, 128, 'residential');
  assign(42, 128, 'towers');
  assign(128, 128, 'residential');
  assign(-128, -128, 'residential');
  assign(-42, -128, 'towers');
  assign(42, -128, 'cafes');
  assign(128, -128, 'towers');

  return blocks;
}

/** O'yinchi boshlanadigan joy: bulvarning janubiy trotuari, g'arbga (quyosh botishiga) qarab */
export const SPAWN = { x: 70, y: CURB_H, z: -15, yaw: -Math.PI / 2 };
