import * as THREE from 'three';
import { createRng } from './rng.js';
import { box, groundQuad, facadeBox, facadeCylinder, tint } from './geometry.js';
import { NEON } from './signs.js';
import { CURB_H, SIDEWALK_W } from './layout.js';

// Kvartallarni quradi: trotuar plitasi, binolar, podiumlar (do'konlar), vivesklar,
// ko'cha chiroqlari, daraxtlar, skameykalar va fizik to'siqlar.

const SHOP_FLOOR = 4.2;
// Trotuar daraxtlari: har kvartalda bitta tur (ko'cha bo'ylab bir xil, kvartallar orasida har xil)
const STREET_TREES = ['chinor', 'akatsiya', 'terak', 'chinor'];
const PODIUM_H = SHOP_FLOOR * 2;
const SHOP_OPTS = { bayW: 4.5, floorH: SHOP_FLOOR, gridU: 4, gridV: 2 };

export function buildBlocks(blocks, ctx) {
  const { buckets, physics, props, signs, leds } = ctx;
  const rng = createRng(2024);

  // ------------------------------------------------------------ yordamchilar

  const collider = (x, y0, z, w, h, d) => physics.addBox({ x, y: y0 + h / 2, z }, { x: w / 2, y: h / 2, z: d / 2 });

  /** Bino: fasad + tom + to'siq. Qaytaradi: tom balandligi */
  function building(x, z, w, d, h, style, { y0 = CURB_H, floorH = 3.5, crown = null, beacon = false } = {}) {
    const ox = rng.int(0, 7);
    const oy = rng.int(0, 7);
    const variant=Math.abs(Math.floor(x/47)+Math.floor(z/21))%3;
    buckets.add(style==='panel'?['panel','panelSky','panelPearl'][variant]:style, facadeBox(x, y0, z, w, h, d, { floorH, ox, oy }), x, z);
    buckets.add('roof', box(x, y0 + h, z, w + 0.5, 0.6, d + 0.5, 6), x, z);
    architecture(x, z, w, d, h, y0, style, floorH, ox, oy);
    // tomdagi texnik qutilar
    for (let i = 0; i < 2; i++) {
      const bw = rng.range(2, Math.min(7, w * 0.4));
      const bd = rng.range(2, Math.min(7, d * 0.4));
      buckets.add('trim', box(x + rng.range(-w / 4, w / 4), y0 + h + 0.6, z + rng.range(-d / 4, d / 4), bw, rng.range(1.2, 3.5), bd), x, z);
    }
    collider(x, y0, z, w, h, d);
    if (crown) crownStrip(x, z, w, d, y0 + h + 0.6, crown);
    if (beacon) props.beacon(x, y0 + h + 4.5, z);
    return y0 + h;
  }

  /**
   * Arxitektura detallari (hammasi 'trim'/'awning' chelaklariga birlashadi, draw call qo'shilmaydi):
   * tom chetida parapet, fasad tepasida karniz, qavatlararo belbog' (tosh/g'isht), panel uylarda balkonlar.
   */
  function architecture(x, z, w, d, h, y0, style, floorH, ox, oy) {
    const top = y0 + h + 0.6;
    const glass = style.startsWith('glass');
    // parapet: 0.25 m qalin, shisha minoralarda past (0.5), boshqalarda 0.95
    const ph = glass ? 0.5 : 0.95;
    const t = 0.25;
    for (const g of [
      box(x, top, z + d / 2 + 0.25 - t / 2, w + 0.5, ph, t),
      box(x, top, z - d / 2 - 0.25 + t / 2, w + 0.5, ph, t),
      box(x + w / 2 + 0.25 - t / 2, top, z, t, ph, d + 0.5 - 2 * t),
      box(x - w / 2 - 0.25 + t / 2, top, z, t, ph, d + 0.5 - 2 * t),
    ])
      buckets.add('trim', g, x, z);
    if (glass) return;
    // karniz: fasad tepasida chiqib turgan profil (ikki pog'ona)
    buckets.add('trim', box(x, y0 + h - 0.45, z, w + 0.7, 0.3, d + 0.7), x, z);
    buckets.add('trim', box(x, y0 + h - 0.15, z, w + 0.9, 0.15, d + 0.9), x, z);
    // birinchi qavat ustidagi belbog'
    if (style === 'stone' || style === 'brick') buckets.add('trim', box(x, y0 + floorH - 0.12, z, w + 0.24, 0.22, d + 0.24), x, z);
    // panel uy balkonlari: fasad teksturasidagi har 3-ustunga mos (col % 3 == 1)
    if (style === 'panel') {
      const bayW = 3.2;
      const floors = Math.floor(h / floorH);
      const sides = [
        [x - w / 2, z + d / 2, 1, 0, 0, 1, w],
        [x + w / 2, z - d / 2, -1, 0, 0, -1, w],
      ];
      for (const [sx, sz, dx, dz, nx, nz, len] of sides) {
        const bays = Math.floor(len / bayW);
        // tepa friz, tarnov quvurlari, deraza yonidagi konditsionerlar
        buckets.add('ornament', box(sx + (dx * len) / 2 + nx * 0.05, y0 + h - 1.25, sz + nz * 0.05, len, 0.62, 0.1, 0.62), x, z);
        for (let k = 0; k <= bays; k += 6) buckets.add('trim', box(sx + dx * Math.min(k * bayW + 0.12, len - 0.12) + nx * 0.1, y0, sz + nz * 0.1, 0.11, h - 0.5, 0.11), x, z);
        for (let k = 0; k < bays; k++) {
          if (((k + ox) % 8) % 3 === 1) continue;
          for (let f = 0; f < floors; f++) {
            if (!rng.chance(0.13)) continue;
            const [ax, ay, az] = [sx + dx * (k + 0.5) * bayW + dx * 0.9, y0 + f * floorH + 0.28, sz + nz * 0.2];
            buckets.add('konditsioner', box(ax, ay, az, 0.78, 0.52, 0.3), x, z);
            buckets.add('konditsioner', tint(new THREE.CircleGeometry(0.2, 14).rotateY(nz > 0 ? 0 : Math.PI).translate(ax - 0.12, ay + 0.26, az + nz * 0.156), 0.06, 0.065, 0.07), x, z);
          }
        }
        const tur = Math.abs(Math.floor(x / 47) + Math.floor(z / 21)) % 3; // 0 krem suvoq (51), 1 g'isht, 2 zamonaviy
        const rangli = (a, y, c, wA, hh, wC, rgb) => buckets.add('konditsioner', tint(box(sx + dx * a + nx * c, y, sz + dz * a + nz * c, nz ? wA : wC, hh, nz ? wC : wA), ...rgb), x, z);
        const OQ = [0.8, 0.77, 0.7], QORA = [0.028, 0.032, 0.036], YOGOCH = [0.36, 0.2, 0.1], KREM = [0.78, 0.64, 0.45];
        const loggiya = (k) => ((k + ox) % 8) % 3 === 1;
        // qavat belbog'lari, ustunlar va yog'och panellar: har turning o'z ritmi
        if (tur === 1) for (let f = 1; f < floors; f++) rangli(len / 2, y0 + f * floorH - 0.09, 0.05, len, 0.16, 0.12, OQ);
        for (let k = 0; k < bays; k++) {
          const o = (k + 0.5) * bayW;
          if (!loggiya(k)) {
            // deraza hoshiyasi: tokcha va tepa peshtoq bo'rtib turadi
            const ww = bayW * (tur === 2 ? 0.66 : 0.5);
            for (let f = 0; f < floors; f++) {
              const past = y0 + (f + 0.82 - (tur === 2 ? 0.62 : tur === 1 ? 0.58 : 0.5)) * floorH, tepa = y0 + (f + 0.82) * floorH;
              rangli(o, past - 0.09, 0.09, ww + 0.22, 0.08, 0.2, tur === 2 ? QORA : OQ);
              if (tur === 1) rangli(o, tepa, 0.05, ww + 0.3, 0.17, 0.12, OQ);
              if (tur === 0) for (const e of [-1, 1]) rangli(o + e * (ww / 2 + 0.07), past, 0.03, 0.11, tepa - past, 0.07, OQ);
              if (tur === 2 && (k + f) % 2 === 0) for (let u = 0; u < 4; u++) rangli(o + ww / 2 + 0.1 + u * 0.11, past, 0.05, 0.07, tepa - past, 0.09, YOGOCH);
            }
          }
          if (tur === 1 && loggiya(k)) for (const e of [-1, 1]) rangli(o + e * bayW * 0.5, y0, 0.08, 0.34, h - 0.5, 0.2, OQ);
        }
        for (let k = 0; k < bays; k++) {
          if (!loggiya(k)) continue;
          const o = (k + 0.5) * bayW, cx = sx + dx * o, cz = sz + dz * o;
          for (let f = 1; f < floors; f++) {
            if (((f + oy) % 8) % 4 === 3) continue; // ba'zi qavatlarda balkon yo'q (xilma-xillik)
            const fy = y0 + f * floorH;
            const bw = bayW * 0.94;
            const bd = [1.35, 1.2, 1.5][tur];
            const yon = tur === 2 && f % 2 ? 0.3 : 0; // zamonaviy uyda balkonlar navbat bilan siljiydi
            const B = (key, a, y, c, wA, hh, wC, uv) => buckets.add(key, box(cx + dx * a + nx * c, y, cz + dz * a + nz * c, nz ? wA : wC, hh, nz ? wC : wA, uv), x, z);
            const R = (a, y, c, wA, hh, wC, rgb) => rangli(o + yon + a, y, c, wA, hh, wC, rgb);
            // ichkari devor soyasi va balkon eshigi: chuqurlik ko'rinadi
            R(0.62, fy + 0.06, 0.025, 0.86, 2.2, 0.03, tur === 0 ? OQ : QORA);
            R(0.62, fy + 0.5, 0.045, 0.66, 1.62, 0.02, [0.1, 0.15, 0.19]);
            const slab = tur === 0 ? KREM : tur === 1 ? OQ : QORA;
            R(0, fy - 0.1, bd / 2, bw, 0.18, bd, slab);
            if (!(f + 1 < floors) || ((f + 1 + oy) % 8) % 4 === 3) R(0, fy + floorH - 0.16, bd / 2, bw, 0.14, bd, slab); // tepasi yopiq
            if (tur === 0) {
              B('ornament', 0, fy + 0.18, bd - 0.05, bw - 0.24, 0.72, 0.07, 0.72);
              R(0, fy + 0.9, bd - 0.05, bw, 0.1, 0.17, OQ);
              R(0, fy + 0.08, bd - 0.05, bw, 0.1, 0.14, OQ);
              for (const e of [-1, 1]) R(e * (bw / 2 - 0.07), fy + 0.08, bd / 2, 0.14, floorH - 0.18, bd, KREM);
            } else {
              B('shelterGlass', yon, fy + 0.12, bd - 0.04, bw - 0.1, 0.86, 0.03);
              R(0, fy + 0.98, bd - 0.04, bw, 0.05, 0.07, QORA);
              const n = tur === 1 ? 6 : 3;
              for (let u = 0; u <= n; u++) R(-bw / 2 + 0.04 + ((bw - 0.08) * u) / n, fy + 0.08, bd - 0.04, 0.035, 0.92, 0.045, QORA);
              if (tur === 1) for (let u = 0; u < 3; u++) R(0, fy + 0.3 + u * 0.22, bd + 0.0, bw - 0.1, 0.022, 0.03, QORA); // naqshli panjara
              for (const e of [-1, 1]) for (let u = 0; u < 3; u++) R(e * (bw / 2 - 0.03), fy + 0.3 + u * 0.32, bd / 2, 0.03, 0.03, bd, QORA);
              if (tur === 2) for (let u = 0; u < 6; u++) R(-bw / 2 + 0.06 + u * 0.1, fy + 0.08, bd - 0.12, 0.055, floorH - 0.2, 0.07, YOGOCH); // reykali to'siq
            }
            const q = rng.range(0, 1);
            if (q < 0.4) {
              B('konditsioner', -0.95 + yon, fy + 1.85, 0.2, 0.8, 0.55, 0.3);
              buckets.add('konditsioner', tint(new THREE.CircleGeometry(0.2, 14).rotateY(nz > 0 ? 0 : Math.PI).translate(cx + dx * (yon - 1.05), fy + 2.12, cz + nz * 0.356), 0.06, 0.065, 0.07), x, z);
            } else if (q < 0.75) for (let u = 0; u < 3; u++) { // guldonlar
              const a = -0.8 + u * 0.55, r = rng.range(0.17, 0.25), yashil = rng.range(0.18, 0.26);
              const [gx, gz] = [cx + dx * (a + yon) + nx * (bd - 0.05), cz + dz * (a + yon) + nz * (bd - 0.05)];
              buckets.add('konditsioner', tint(box(gx, fy + 1.02, gz, 0.4, 0.16, 0.2), 0.42, 0.16, 0.08), x, z);
              for (let g = 0; g < 4; g++) buckets.add('konditsioner', tint(new THREE.IcosahedronGeometry(r * 0.62, 0).rotateY(g + u).translate(gx + Math.sin(g * 1.7) * 0.15, fy + 1.24 + (g % 2) * 0.08, gz + Math.cos(g * 2.3) * 0.07), 0.09, yashil, 0.05), x, z);
              for (let g = 0; g < 4; g++) buckets.add('konditsioner', tint(new THREE.OctahedronGeometry(0.055).translate(gx - 0.15 + g * 0.1, fy + 1.36 + (g % 2) * 0.06, gz + nz * 0.1), ...[[0.75, 0.1, 0.12], [0.85, 0.42, 0.08], [0.8, 0.3, 0.5]][(k + f) % 3]), x, z);
            }
          }
        }
      }
      ctx.uylar.push({ x, z, w, d, y0, h, nz: 1, tur: Math.abs(Math.floor(x / 47) + Math.floor(z / 21)) % 3 });
    }
  }

  function roundTower(x, z, r, h, style, { y0 = CURB_H, crown = null } = {}) {
    buckets.add(style, facadeCylinder(x, y0, z, r, h, { ox: rng.int(0, 7), oy: rng.int(0, 7) }), x, z);
    const cap = box(x, y0 + h, z, r * 1.6, 0.6, r * 1.6, 6);
    buckets.add('roof', cap, x, z);
    physics.addCylinder({ x, y: y0 + h / 2, z }, r, h / 2);
    if (crown) {
      // aylana toj chirog'i: 16 ta qisqa bo'lak
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const g = box(x + Math.cos(a) * r, y0 + h - 0.6, z + Math.sin(a) * r, 0.35, 0.5, (2 * Math.PI * r) / 16 + 0.1);
        g.translate(-x - Math.cos(a) * r, 0, -z - Math.sin(a) * r);
        g.rotateY(-a);
        g.translate(x + Math.cos(a) * r, 0, z + Math.sin(a) * r);
        buckets.add('lightStrip', tint(g, ...crown), x, z);
      }
    }
    props.beacon(x, y0 + h + 3, z);
    return y0 + h;
  }

  /** Tom chetidagi yorug' chiziq (tunda minora siluetini chizadi) */
  function crownStrip(x, z, w, d, y, color) {
    const t = 0.3;
    for (const g of [
      box(x, y, z + d / 2, w + 0.6, t, t),
      box(x, y, z - d / 2, w + 0.6, t, t),
      box(x + w / 2, y, z, t, t, d + 0.6),
      box(x - w / 2, y, z, t, t, d + 0.6),
    ])
      buckets.add('lightStrip', tint(g, ...color), x, z);
  }

  /** Vitrinalar yorug'i: har oyna markazi, devordan 0.4 m oldinda (holYer.js) */
  function vitrinaYorug(x, z, w, d) {
    const B = SHOP_OPTS.bayW;
    for (const s of [1, -1]) {
      for (let a = B / 2; a < w; a += B) ctx.vitrinalar.push([x - s * (w / 2 - a), CURB_H + 1.9, z + s * (d / 2 + 0.4)]);
      for (let a = B / 2; a < d; a += B) ctx.vitrinalar.push([x + s * (w / 2 + 0.4), CURB_H + 1.9, z + s * (d / 2 - a)]);
    }
  }

  /** Podium: do'kon vitrinali 2 qavatli asos (to'liq yoki qisman) */
  function podium(x, z, w, d, h = PODIUM_H) {
    buckets.add('shop', facadeBox(x, CURB_H, z, w, h, d, { ...SHOP_OPTS, ox: rng.int(0, 3) }), x, z);
    vitrinaYorug(x, z, w, d);
    buckets.add('roof', box(x, CURB_H + h, z, w + 0.4, 0.5, d + 0.4, 6), x, z);
    collider(x, CURB_H, z, w, h, d);
    return CURB_H + h + 0.5;
  }

  /** Peshtoq (soyabon) va uning ustidagi vivesk. face: {nx,nz}, cx/cz: devor markazi */
  function shopSign(key, px, pz, nx, nz, color, { y = CURB_H + SHOP_FLOOR + 0.9, h = 1.1, awning = true, reflect = true, flicker = false } = {}) {
    if (awning) {
      const len = 7;
      const aw = Math.abs(nx) > 0.5 ? box(px + nx * 0.8, CURB_H + SHOP_FLOOR - 0.35, pz, 1.6, 0.18, len) : box(px, CURB_H + SHOP_FLOOR - 0.35, pz + nz * 0.8, len, 0.18, 1.6);
      buckets.add('awning', aw, px, pz);
    }
    signs.add(key, px, y, pz, nx, nz, h, color, { reflect, flicker });
  }

  /** Kvartal tomonlari: {nx,nz, x/z chegarasi, uzunlik}. Faqat ko'chaga qaragan tomonlar */
  function faces(b, inset) {
    return [
      { nx: 0, nz: 1, x: b.cx, z: b.z1 - inset, len: b.w - inset * 2, along: 'x' },
      { nx: 0, nz: -1, x: b.cx, z: b.z0 + inset, len: b.w - inset * 2, along: 'x' },
      { nx: 1, nz: 0, x: b.x1 - inset, z: b.cz, len: b.d - inset * 2, along: 'z' },
      { nx: -1, nz: 0, x: b.x0 + inset, z: b.cz, len: b.d - inset * 2, along: 'z' },
    ];
  }

  /** Haqiqiy kirish eshigi (ichkarisi bor binolar uchungina): ramka, shisha tabaqa, yorug'lik */
  function entrance(id, label, x, z, nx, nz, w = 1.8) {
    ctx.doors.push({ id, label, x: x + nx * 0.6, z: z + nz * 0.6, nx, nz, faceX: x, faceZ: z });
    const alongX = nz !== 0;
    const fx = x + nx * 0.06;
    const fz = z + nz * 0.06;
    buckets.add('awning', box(fx, CURB_H, fz, alongX ? w + 0.3 : 0.14, 2.65, alongX ? 0.14 : w + 0.3), x, z);
    buckets.add('shelterGlass', box(fx + nx * 0.06, CURB_H, fz + nz * 0.06, alongX ? w : 0.04, 2.4, alongX ? 0.04 : w), x, z);
    buckets.add('doorLight', box(fx + nx * 0.25, CURB_H + 2.7, fz + nz * 0.25, alongX ? w * 0.7 : 0.4, 0.06, alongX ? 0.4 : w * 0.7), x, z);
    if (id === 'home') { // podyezd peshtoqi: granit ustunlar, yog'och hoshiya, devor chiroqlari, gul tuvaklari
      const K = (a, y, c, wA, hh, wC, rgb) => buckets.add('konditsioner', tint(box(x + (alongX ? a : nx * c), y, z + (alongX ? nz * c : a), alongX ? wA : wC, hh, alongX ? wC : wA), ...rgb), x, z);
      for (const s of [-1, 1]) {
        K(s * (w / 2 + 0.52), CURB_H, 0.2, 0.5, 2.95, 0.36, [0.3, 0.2, 0.17]);
        K(s * (w / 2 + 0.52), CURB_H, 0.24, 0.58, 0.3, 0.44, [0.2, 0.13, 0.11]);
        K(s * (w / 2 + 0.52), CURB_H + 1.75, 0.42, 0.13, 0.42, 0.08, [0.03, 0.03, 0.035]);
        buckets.add('doorLight', box(x + (alongX ? s * (w / 2 + 0.52) : nx * 0.48), CURB_H + 1.8, z + (alongX ? nz * 0.48 : s * (w / 2 + 0.52)), 0.09, 0.32, 0.09), x, z);
        K(s * (w / 2 + 1.15), CURB_H, 0.42, 0.52, 0.5, 0.52, [0.68, 0.62, 0.52]);
        for (let g = 0; g < 9; g++) buckets.add('konditsioner', tint(new THREE.IcosahedronGeometry(0.17, 0).rotateY(g).translate(x + (alongX ? s * (w / 2 + 1.15) : nx * 0.42) + Math.sin(g * 2.4) * 0.17, CURB_H + 0.62 + (g % 3) * 0.14, z + (alongX ? nz * 0.42 : s * (w / 2 + 1.15)) + Math.cos(g * 2.4) * 0.17), 0.08, 0.2 + (g % 3) * 0.04, 0.05), x, z);
      }
      for (let u = 0; u < 9; u++) K(-w / 2 - 0.1 + (u * (w + 0.2)) / 8, CURB_H + 2.62, 0.16, 0.12, 0.34, 0.1, [0.36, 0.2, 0.1]);
    }
    // soyabon (kozirek): beton plita + ikki yon tirgak
    const cw = w + 1.6;
    const cd = 1.5;
    buckets.add('trim', box(fx + nx * (cd / 2), CURB_H + 2.95, fz + nz * (cd / 2), alongX ? cw : cd, 0.16, alongX ? cd : cw), x, z);
    buckets.add('awning', box(fx + nx * (cd / 2), CURB_H + 3.11, fz + nz * (cd / 2), alongX ? cw - 0.1 : cd - 0.1, 0.04, alongX ? cd - 0.1 : cw - 0.1), x, z);
    for (const s of [-1, 1]) {
      const ox = alongX ? s * (cw / 2 - 0.1) : 0;
      const oz = alongX ? 0 : s * (cw / 2 - 0.1);
      buckets.add('awning', box(fx + nx * (cd - 0.1) + ox, CURB_H, fz + nz * (cd - 0.1) + oz, 0.07, 2.95, 0.07), x, z);
    }
  }

  /** Bulvarga qaragan tomon (bulvar z=0) */
  const frontFace = (b) => (b.cz > 0 ? faces(b, SIDEWALK_W)[1] : faces(b, SIDEWALK_W)[0]);
  const pointOnFace = (f, t) => (f.along === 'x' ? [f.x + t * f.len * 0.5, f.z] : [f.x, f.z + t * f.len * 0.5]);

  // Kvartal plitasi: trotuar (0.15 m), chetida bordyur
  function slab(b, material = 'sidewalk') {
    buckets.add(material, box(b.cx, 0, b.cz, b.w, CURB_H, b.d, 4), b.cx, b.cz);
    collider(b.cx, 0, b.cz, b.w, CURB_H, b.d);
  }

  // Trotuar bo'ylab chiroqlar, daraxtlar, urnalar
  function streetEdge(b, { trees = true, benches = false } = {}) {
    for (const f of faces(b, 0)) {
      const n = Math.max(1, Math.floor(f.len / 22));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * 2 - 1;
        const [x, z] = pointOnFace(f, t * 0.92);
        const yaw = Math.atan2(f.nx, f.nz);
        props.lamp(x - f.nx * 0.8, z - f.nz * 0.8, yaw);
        // Bulvarga qaragan trotuarda daraxt yo'q: o'rtadagi ajratgichda chinorlar bor,
        // trotuardagilar esa vivesklarni to'sib qo'yardi
        const boulevard = f.along === 'x' && Math.abs(Math.abs(f.z) - 12) < 0.5;
        if (trees && !boulevard && i < n - 1) {
          const [tx, tz] = pointOnFace(f, ((i + 1) / n) * 2 - 1);
          const px = tx - f.nx * 2.3;
          const pz = tz - f.nz * 2.3;
          props.tree(px, pz, 0.85, CURB_H, STREET_TREES[(b.i * 3 + b.j) % STREET_TREES.length]);
          // daraxt tagida tuproq va temir panjara chetligi
          buckets.add('soil', groundQuad(px, CURB_H + 0.012, pz, 1.5, 1.5, 1.5), px, pz);
          props.grate(px, pz);
        }
        // bordyur bo'ylab buta to'siq: fonarlar orasida, o'tish joylari ochiq (26)
        if (i < n - 1) {
          const [hx, hz] = pointOnFace(f, ((i + 1) / n) * 2 - 1);
          const oraliq = Math.floor((f.len / n - 7) / 2 / 1.6);
          for (const s of [-1, 1]) {
            const t = s * (1.7 + oraliq * 0.8);
            props.hedge(hx - f.nx * 0.75 + (f.along === 'x' ? t : 0), hz - f.nz * 0.75 + (f.along === 'z' ? t : 0), f.along === 'x' ? 0 : Math.PI / 2, oraliq);
          }
        }
        if (rng.chance(0.35)) props.bin(x - f.nx * 0.8 + (f.along === 'x' ? 1.2 : 0), z - f.nz * 0.8 + (f.along === 'z' ? 1.2 : 0), CURB_H, f.along === 'x' ? 0 : Math.PI / 2);
        if (benches && i % 2 === 0) {
          const [bx, bz] = pointOnFace(f, t * 0.92 + 0.08);
          props.bench(bx - f.nx * 2.2, bz - f.nz * 2.2, yaw + Math.PI);
          // skameyka yonida gul qutisi
          const [qx, qz] = pointOnFace(f, t * 0.92 + 0.08 + 2.4 / f.len);
          props.planter(qx - f.nx * 2.2, qz - f.nz * 2.2, f.along === 'x' ? 0 : Math.PI / 2);
        }
        // bulvar trotuarida daraxt o'rniga gul qutilari (vivesklarni to'smaydi)
        if (boulevard && i < n - 1 && i % 2 === 1) {
          const [tx, tz] = pointOnFace(f, ((i + 1) / n) * 2 - 1);
          props.planter(tx - f.nx * 2.3, tz - f.nz * 2.3, 0);
        }
      }
    }
  }

  const SHOP_KEYS = ['somsa', 'osh', 'shirin', 'dorixona', 'bahor', 'kitob', 'kofe', 'valyuta', 'open', 'bar', 'lazzat', 'choyxona'];
  const COLORS = Object.values(NEON);
  const randomShopSigns = (f, count) => {
    for (let i = 0; i < count; i++) {
      const t = ((i + 0.5) / count) * 2 - 1;
      const [x, z] = pointOnFace(f, t * 0.85);
      shopSign(rng.pick(SHOP_KEYS), x, z, f.nx, f.nz, rng.pick(COLORS), { flicker: rng.chance(0.12) });
    }
  };
  const glassStyle = () => rng.pick(['glassBlue', 'glassTeal', 'glassBlue', 'office']);

  // ------------------------------------------------------------ kvartal turlari

  const TYPES = {
    hotel(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const top = podium(b.cx, b.cz, iw, id);
      const f = frontFace(b);
      const tz = f.z - f.nz * 12;
      const roof = building(b.cx, tz, iw * 0.72, 17, 92, 'stone', { y0: top, floorH: 3.4, crown: [3, 2.2, 1.2], beacon: true });
      signs.add('grand', b.cx, roof - 4.2, tz + f.nz * 8.6, f.nx, f.nz, 5.5, NEON.gold, { intensity: 1.2 });
      signs.add('hotel', b.cx, top + 3, f.z + f.nz * 0.1, f.nx, f.nz, 2.0, NEON.white);
      shopSign('lazzat', b.cx - iw * 0.3, f.z, f.nx, f.nz, NEON.pink);
      shopSign('kofe', b.cx + iw * 0.3, f.z, f.nx, f.nz, NEON.gold);
      const side = faces(b, SIDEWALK_W)[3];
      shopSign('valyuta', side.x, side.z, side.nx, side.nz, NEON.green, { awning: false });
      streetEdge(b, { benches: true });
    },

    twinTowers(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const top = podium(b.cx, b.cz, iw, id);
      const f = frontFace(b);
      roundTower(b.cx - 15, b.cz + 4, 12, 132, 'glassTeal', { y0: top, crown: [0.4, 2.6, 3.2] });
      building(b.cx + 15, b.cz + 6, 22, 22, 116, 'glassBlue', { y0: top, floorH: 3.8, crown: [0.4, 2.6, 3.2], beacon: true });
      signs.add('city', b.cx, CURB_H + PODIUM_H + 1.6, f.z + f.nz * 0.1, f.nx, f.nz, 1.8, NEON.white, { reflect: true });
      shopSign('choyxona', b.cx - iw * 0.32, f.z, f.nx, f.nz, NEON.green);
      shopSign('sport', b.cx + iw * 0.32, f.z, f.nx, f.nz, NEON.cyan);
      const side = faces(b, SIDEWALK_W)[2];
      signs.add('bar', side.x, CURB_H + 6.5, side.z + 10, side.nx, side.nz, 1.2, NEON.purple, { vertical: true });
      streetEdge(b, { benches: true });
    },

    mall(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const f = frontFace(b);
      const plaza = 8; // old tomonda maydoncha
      const mz = b.cz - f.nz * (plaza / 2);
      const h = 26;
      building(b.cx, mz, iw, id - plaza, h, 'glassGold', { floorH: 4.3 });
      const faceZ = mz + f.nz * ((id - plaza) / 2);
      // birinchi qavat: vitrinalar qatori (bo'sh qora oyna emas)
      buckets.add('shop', facadeBox(b.cx, CURB_H, mz, iw + 0.08, SHOP_FLOOR, id - plaza + 0.08, { ...SHOP_OPTS, ox: 1 }), b.cx, mz);
      vitrinaYorug(b.cx, mz, iw, id - plaza);
      // LED ekran (animatsiyali shader, alohida mesh)
      leds.push({ x: b.cx, y: CURB_H + 13.5, z: faceZ + f.nz * 0.12, w: 30, h: 10, nx: f.nx, nz: f.nz });
      signs.add('navroz', b.cx, CURB_H + h - 3.2, faceZ + f.nz * 0.1, f.nx, f.nz, 4.0, NEON.gold, { intensity: 1.15 });
      signs.add('savdo', b.cx, CURB_H + 6.6, faceZ + f.nz * 0.1, f.nx, f.nz, 1.5, NEON.white, { reflect: true });
      // kirish soyaboni
      buckets.add('awning', box(b.cx, CURB_H + 4.4, faceZ + f.nz * 2.5, 16, 0.3, 5), b.cx, faceZ);
      entrance('mall', "\"Navro'z\" savdo markazi", b.cx, faceZ, f.nx, f.nz, 3.6);
      const side = faces(b, SIDEWALK_W)[3];
      signs.add('yulduz', side.x, CURB_H + 10, side.z, side.nx, side.nz, 1.6, NEON.red, { vertical: true, flicker: true });
      for (let i = 0; i < 4; i++) props.bench(b.cx - 18 + i * 12, faceZ + f.nz * 6.5, Math.atan2(f.nx, f.nz));
      streetEdge(b);
    },

    plaza(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const f = frontFace(b);
      const backZ = b.cz - f.nz * (id / 2 - 14);
      const top = podium(b.cx, backZ, iw, 26, PODIUM_H);
      building(b.cx, backZ, 24, 22, 96, 'glassBlue', { y0: top, floorH: 3.8, crown: [3.2, 0.6, 1.8], beacon: true });
      // Old tomonda: "Oqshom" restorani va "NEON" klubi pavilonlari
      const pz = f.z - f.nz * 7;
      const restX = b.cx - 18;
      const clubX = b.cx + 18;
      // kafe (A5 24): g'isht fasad, yoysimon oynalar, ichida stollar — haqiqiy geometriya (binolar.js)
      const kz = pz + f.nz * 6;
      ctx.kafeJoy.push({ x: restX, z: kz, nx: f.nx, nz: f.nz });
      collider(restX, CURB_H, pz, 18, 5.3, 12);
      ctx.doors.push({ id: 'cafe', label: '"Oqshom" kafesi', x: restX, z: kz + f.nz * 1.1, nx: f.nx, nz: f.nz, faceX: restX, faceZ: kz });
      signs.add('oqshom', restX, CURB_H + 6.05, kz + f.nz * 0.1, f.nx, f.nz, 1.15, NEON.gold, { reflect: false, intensity: 1.0 });
      for (const s of [-1, 1]) {
        for (const e of [8.42, 2.12]) props.wallLamp(restX + s * e, CURB_H + 3.0, kz + f.nz * (e > 5 ? 0.27 : 0.18), Math.atan2(f.nx, f.nz));
        for (const e of [8.42, 2.75]) props.planter(restX + s * e, kz + f.nz * 0.72, 0);
        for (const e of [4, 6.6]) ctx.vitrinalar.push([restX + s * e, CURB_H + 2, kz + f.nz * 0.4]);
      }
      building(clubX, pz, 16, 12, 8, 'brick', { floorH: 4 });
      signs.add('neon', clubX, CURB_H + 5.6, pz + f.nz * 6.1, f.nx, f.nz, 2.2, NEON.pink, { reflect: true, flicker: true, intensity: 1.3 });
      signs.add('bar', clubX + 7.4, CURB_H + 4.5, pz + f.nz * 6.1, f.nx, f.nz, 0.9, NEON.cyan, { reflect: true });
      // Maydon o'rtasida favvora
      fountain(b.cx, pz + f.nz * 2, 4);
      for (const s of [-1, 1]) ctx.flowerBeds.push({ x: b.cx + s * 11, z: pz + f.nz * 2, r: 1.6, y: CURB_H });
      for (const s of [-1, 1]) props.bench(b.cx + s * 7, pz + f.nz * 2, s * Math.PI / 2);
      streetEdge(b, { benches: true });
    },

    park(b) {
      buckets.add('grass', box(b.cx, 0, b.cz, b.w - SIDEWALK_W * 2, CURB_H + 0.02, b.d - SIDEWALK_W * 2, 6), b.cx, b.cz);
      // trotuar halqasi
      for (const f of faces(b, SIDEWALK_W / 2)) {
        const w = f.along === 'x' ? b.w : SIDEWALK_W;
        const d = f.along === 'x' ? SIDEWALK_W : b.d;
        buckets.add('sidewalk', box(f.x, 0, f.z, w, CURB_H, d, 4), f.x, f.z);
      }
      collider(b.cx, 0, b.cz, b.w, CURB_H, b.d);
      // xoch yo'laklar
      buckets.add('path', groundQuad(b.cx, CURB_H + 0.03, b.cz, 4, b.d - SIDEWALK_W * 2, 4), b.cx, b.cz);
      buckets.add('path', groundQuad(b.cx, CURB_H + 0.035, b.cz, b.w - SIDEWALK_W * 2, 4, 4), b.cx, b.cz);
      fountain(b.cx, b.cz, 6);
      // Ochiq maysazorda yolg'iz katta chinor (keng shoxli, gumbazsimon toj) — parkning "qahramoni"
      const heroX = b.cx + b.w * 0.25;
      const heroZ = b.cz - b.d * 0.25;
      props.tree(heroX, heroZ, 1.15, CURB_H, 'chinor');
      // Maysazor (o't o'sadi) va favvora atrofida gulzorlar
      ctx.grassRegions.push({
        x0: b.x0 + SIDEWALK_W, x1: b.x1 - SIDEWALK_W, z0: b.z0 + SIDEWALK_W, z1: b.z1 - SIDEWALK_W, y: CURB_H + 0.02,
        // xoch yo'laklar va favvora atrofida o't o'smaydi
        holes: [
          { x0: b.cx - 2.3, x1: b.cx + 2.3, z0: b.z0, z1: b.z1 },
          { x0: b.x0, x1: b.x1, z0: b.cz - 2.3, z1: b.cz + 2.3 },
          { x: b.cx, z: b.cz, r: 7.5 },
        ],
      });
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + Math.PI / 8;
        ctx.flowerBeds.push({ x: b.cx + Math.cos(a) * 13.5, z: b.cz + Math.sin(a) * 13.5, r: 1.3, y: CURB_H + 0.02 });
      }
      // Favvora atrofida majnuntollar
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        props.tree(b.cx + Math.cos(a) * 9.5, b.cz + Math.sin(a) * 9.5, 1, CURB_H, 'tol');
      }
      // Aralash bog' (yo'laklardan va yolg'iz chinordan uzoqroq)
      const MIX = ['chinor', 'chinor', 'akatsiya', 'akatsiya', 'archa', 'archa', 'terak', 'tol'];
      for (let i = 0; i < 34; i++) {
        const x = b.cx + rng.range(-b.w / 2 + 9, b.w / 2 - 9);
        const z = b.cz + rng.range(-b.d / 2 + 9, b.d / 2 - 9);
        if (Math.abs(x - b.cx) < 4.5 || Math.abs(z - b.cz) < 4.5 || Math.hypot(x - b.cx, z - b.cz) < 12) continue;
        if (Math.hypot(x - heroX, z - heroZ) < 14) continue;
        props.tree(x, z, rng.range(0.85, 1.1), CURB_H, rng.pick(MIX));
      }
      // Yo'laklar bo'ylab butalar
      for (let k = 8; k < b.d / 2 - 8; k += 3.2) {
        for (const s of [-1, 1]) {
          props.tree(b.cx + 3.4, b.cz + s * k, 1, CURB_H, 'buta');
          props.tree(b.cx + s * k, b.cz - 3.4, 1, CURB_H, 'buta');
        }
      }
      for (const s of [-1, 1]) {
        for (const k of [12, 22]) {
          props.bench(b.cx + 3.2, b.cz + s * k, -Math.PI / 2);
          props.bench(b.cx + s * k, b.cz + 3.2, Math.PI);
          props.lamp(b.cx - 2.8, b.cz + s * (k + 5), Math.PI / 2);
          props.lamp(b.cx + s * (k + 5), b.cz - 2.8, 0);
        }
      }
      const f = frontFace(b);
      signs.add('park', b.cx + 9, CURB_H + 2.2, f.z - f.nz * 0.4, f.nx, f.nz, 1.4, NEON.green, { reflect: true });
      buckets.add('trim', box(b.cx + 9, CURB_H, f.z - f.nz * 0.7, 9, 1.4, 0.5), b.cx, f.z); // past devorcha
      streetEdge(b, { trees: false, benches: true });
    },

    cafes(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      // Ko'chaga qaragan 4 tomonda past binolar qatori, o'rtasi hovli
      for (const f of faces(b, SIDEWALK_W)) {
        const depth = 13;
        const n = f.along === 'x' ? 4 : 3;
        const segLen = (f.along === 'x' ? iw : id - depth * 2) / n;
        for (let i = 0; i < n; i++) {
          const t = -1 + (2 * (i + 0.5)) / n;
          const off = (t * (f.along === 'x' ? iw : id - depth * 2)) / 2;
          const x = f.along === 'x' ? b.cx + off : f.x - f.nx * (depth / 2);
          const z = f.along === 'x' ? f.z - f.nz * (depth / 2) : b.cz + off;
          const w = f.along === 'x' ? segLen - 0.4 : depth;
          const d = f.along === 'x' ? depth : segLen - 0.4;
          podium(x, z, w, d, SHOP_FLOOR);
          building(x, z, w, d, rng.range(6, 14), rng.pick(['brick', 'stone', 'panel']), { y0: CURB_H + SHOP_FLOOR + 0.5, floorH: 3.3 });
          const [sx, sz] = f.along === 'x' ? [x, f.z] : [f.x, z];
          shopSign(rng.pick(SHOP_KEYS), sx, sz, f.nx, f.nz, rng.pick(COLORS), { flicker: rng.chance(0.15) });
          if (rng.chance(0.3)) signs.add(rng.pick(['bar', 'kofe', 'open', 'sevgi']), sx + (f.along === 'x' ? w / 2 - 0.3 : 0), CURB_H + 7.5, sz + (f.along === 'z' ? d / 2 - 0.3 : 0), f.nx, f.nz, 1.0, rng.pick(COLORS), { vertical: true });
        }
      }
      streetEdge(b, { benches: true });
    },

    residential(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const rows = 2;
      for (let r = 0; r < rows; r++) {
        const z = b.z0 + SIDEWALK_W + 8 + r * (id - 16);
        podium(b.cx, z, iw - 6, 12, SHOP_FLOOR);
        building(b.cx, z, iw - 6, 12, 27, 'panel', { y0: CURB_H + SHOP_FLOOR + 0.5, floorH: 3 });
        const nz = r === 0 ? -1 : 1;
        if (r === 1 && Math.abs(b.cz) < 60 && !ctx.doors.some((d) => d.id === 'home')) {
          entrance('market', 'Supermarket', b.cx - 6, z + 6 * nz, 0, nz, 2.1);
          shopSign('market', b.cx - 6, z + 6 * nz, 0, nz, NEON.green);
          shopSign('uy18', b.cx+6, z+6*nz,0,nz,NEON.gold,{h:.88});
          entrance('home', 'Turar-joy binosi (podyezd)', b.cx + 6, z + 6 * nz, 0, nz, 1.4);
        }
        if(rng.chance(.7)){
          const key=rng.pick(SHOP_KEYS),sx=b.cx+rng.range(-15,15),color=rng.pick(COLORS);
          if(!ctx.doors.some(d=>d.id==='market'&&Math.abs(d.faceZ-z-nz*6)<.1&&Math.abs(d.faceX-sx)<20))shopSign(key,sx,z+nz*6,0,nz,color);
        }
      }
      for (let i = 0; i < 8; i++) props.tree(b.cx + rng.range(-iw / 2 + 4, iw / 2 - 4), b.cz + rng.range(-6, 6), 0.9, CURB_H, i % 3 ? 'terak' : 'akatsiya');
      for (let i = 0; i < 3; i++) props.bench(b.cx - 12 + i * 12, b.cz, 0);
      streetEdge(b, { trees: true });
    },

    towers(b) {
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      const top = podium(b.cx, b.cz, iw, id);
      const n = rng.int(2, 3);
      for (let i = 0; i < n; i++) {
        const tx = b.cx + (n === 2 ? (i ? 14 : -14) : (i - 1) * 19);
        const tz = b.cz + rng.range(-8, 8);
        const w = rng.range(14, 20);
        const h = rng.range(55, 105);
        if (rng.chance(0.25)) roundTower(tx, tz, w / 2, h, glassStyle(), { y0: top, crown: rng.chance(0.5) ? [2.6, 2.6, 3] : null });
        else building(tx, tz, w, rng.range(14, 20), h, glassStyle(), { y0: top, floorH: 3.7, crown: rng.chance(0.5) ? [rng.pick([0.4, 3]), rng.pick([2.4, 1]), 3] : null, beacon: h > 70 });
      }
      for (const f of faces(b, SIDEWALK_W)) randomShopSigns(f, rng.int(1, 2));
      if (Math.abs(b.cz) < 60 && !ctx.doors.some((d) => d.id === 'office')) {
        const f = frontFace(b);
        entrance('office', 'Ofis (Sevgi Group)', b.cx, f.z, f.nx, f.nz, 2.4);
      }
      streetEdge(b);
    },

    outer(b) {
      const n = rng.int(1, 3);
      const iw = b.w - SIDEWALK_W * 2;
      const id = b.d - SIDEWALK_W * 2;
      for (let i = 0; i < n; i++) {
        const w = Math.min(iw / n - 2, rng.range(16, 30));
        const x = b.cx - iw / 2 + (iw / n) * (i + 0.5);
        const z = b.cz + rng.range(-id / 4, id / 4);
        building(x, z, w, Math.min(id - 4, rng.range(16, 30)), rng.range(25, 85), rng.pick(['office', 'glassBlue', 'panel', 'stone']), { floorH: 3.5 });
      }
    },
  };

  function fountain(x, z, r) {
    buckets.add('trim', box(x, CURB_H, z, r * 2 + 0.6, 0.6, r * 2 + 0.6), x, z);
    buckets.add('water', box(x, CURB_H + 0.55, z, r * 2 - 0.4, 0.06, r * 2 - 0.4), x, z);
    buckets.add('trim', box(x, CURB_H, z, 0.7, 2.2, 0.7), x, z);
    collider(x, CURB_H, z, r * 2 + 0.6, 0.6, r * 2 + 0.6);
  }

  for (const b of blocks) {
    if (b.type !== 'park') slab(b);
    const fn = TYPES[b.type] || TYPES.towers;
    fn(b);
    // tashqi kvartallarda ham ichkariga qaragan ko'cha chiroqlari
    if (b.type === 'outer') {
      for (const f of faces(b, 0)) {
        if (Math.abs(f.x) > 240 || Math.abs(f.z) > 240) continue;
        const n = Math.max(1, Math.floor(f.len / 24));
        for (let i = 0; i < n; i++) {
          const [x, z] = pointOnFace(f, (((i + 0.5) / n) * 2 - 1) * 0.9);
          props.lamp(x - f.nx * 0.8, z - f.nz * 0.8, Math.atan2(f.nx, f.nz));
        }
      }
    }
  }
}

