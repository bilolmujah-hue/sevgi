import * as THREE from 'three';
import { box, groundQuad } from './geometry.js';
import { LINES, EXTENT, PLAY_BOUND, MAIN_ROAD_W, ROAD_W, MEDIAN_W, LANE_W, CURB_H, roadWidthZ, roadWidthX } from './layout.js';

// Ko'chalar: asfalt, yo'l chiziqlari, piyodalar o'tish joylari (zebra), bulvar ajratgichi,
// shahar chegarasidagi ko'rinmas devorlar.

export function buildRoads({ buckets, physics, props, grassRegions = [] }) {
  // Asfalt: bitta katta tekislik (kvartal plitalari uning ustida turadi)
  const size = EXTENT * 2 + 40;
  buckets.add('asphalt', groundQuad(0, 0, 0, size, size, 7), 0, 0);
  physics.addGround(size + 100);

  const mark = (x, z, w, d, key = 'marking') => buckets.add(key, groundQuad(x, 0.012, z, w, d, 1), x, z);
  const isIntersection = (v, lines, half) => lines.some((l) => Math.abs(v - l) < half);

  // ---- X o'qi bo'ylab ko'chalar (z = const)
  for (const z of LINES) {
    const w = roadWidthZ(z);
    for (let x = -EXTENT; x < EXTENT; x += 6) {
      const cx = x + 1.5;
      if (isIntersection(cx, LINES, roadWidthX() / 2 + 6)) continue;
      if (z === 0) {
        // bulvar: tasmalar orasidagi uzuq chiziqlar (har yo'nalishda 3 tasma)
        for (const s of [-1, 1]) for (const k of [1, 2]) mark(cx, s * (MEDIAN_W / 2 + LANE_W * k), 3, 0.15);
      } else {
        mark(cx, z + LANE_W, 3, 0.15);
        mark(cx, z - LANE_W, 3, 0.15);
      }
    }
    if (z !== 0) {
      // markaziy qo'sh sariq chiziq
      for (let i = 0; i < LINES.length + 1; i++) {
        const xa = i === 0 ? -EXTENT : LINES[i - 1] + roadWidthX() / 2 + 4;
        const xb = i === LINES.length ? EXTENT : LINES[i] - roadWidthX() / 2 - 4;
        if (xb <= xa) continue;
        for (const s of [-0.12, 0.12]) mark((xa + xb) / 2, z + s, xb - xa, 0.1, 'markingYellow');
      }
    }
  }

  // ---- Z o'qi bo'ylab ko'chalar (x = const)
  for (const x of LINES) {
    for (let z = -EXTENT; z < EXTENT; z += 6) {
      const cz = z + 1.5;
      if (LINES.some((l) => Math.abs(cz - l) < roadWidthZ(l) / 2 + 6)) continue;
      mark(x + LANE_W, cz, 0.15, 3);
      mark(x - LANE_W, cz, 0.15, 3);
    }
    for (let i = 0; i < LINES.length + 1; i++) {
      const za = i === 0 ? -EXTENT : LINES[i - 1] + roadWidthZ(LINES[i - 1]) / 2 + 4;
      const zb = i === LINES.length ? EXTENT : LINES[i] - roadWidthZ(LINES[i]) / 2 - 4;
      if (zb <= za) continue;
      for (const s of [-0.12, 0.12]) mark(x + s, (za + zb) / 2, 0.1, zb - za, 'markingYellow');
    }
  }

  // ---- Chorrahalar: zebra va to'xtash chiziqlari
  for (const x of LINES) {
    for (const z of LINES) {
      const wz = roadWidthZ(z);
      const wx = roadWidthX();
      // zebra: chorrahaning to'rt tomonida
      for (let s = -wz / 2 + 0.6; s < wz / 2 - 0.4; s += 1.1) {
        mark(x - wx / 2 - 2.2, z + s, 3, 0.55);
        mark(x + wx / 2 + 2.2, z + s, 3, 0.55);
      }
      for (let s = -wx / 2 + 0.6; s < wx / 2 - 0.4; s += 1.1) {
        mark(x + s, z - wz / 2 - 2.2, 0.55, 3);
        mark(x + s, z + wz / 2 + 2.2, 0.55, 3);
      }
      // To'xtash chiziqlari. O'ng tomonlama harakat: sharqqa ketayotganlar janubiy (-z)
      // tasmalarda, shimolga ketayotganlar g'arbiy (-x) tasmalarda.
      const half = z === 0 ? MEDIAN_W / 2 + 5.25 : LANE_W;
      const span = z === 0 ? 10.5 : LANE_W * 2 - 0.4;
      mark(x - wx / 2 - 4.3, z - half, 0.4, span);
      mark(x + wx / 2 + 4.3, z + half, 0.4, span);
      mark(x - LANE_W, z - wz / 2 - 4.3, LANE_W * 2 - 0.4, 0.4);
      mark(x + LANE_W, z + wz / 2 + 4.3, LANE_W * 2 - 0.4, 0.4);
    }
  }

  // ---- Bulvar o'rtasidagi ajratgich: o't, chinorlar, ikki boshli chiroqlar
  for (let i = 0; i < LINES.length + 1; i++) {
    const xa = i === 0 ? -EXTENT : LINES[i - 1] + roadWidthX() / 2 + 5;
    const xb = i === LINES.length ? EXTENT : LINES[i] - roadWidthX() / 2 - 5;
    const len = xb - xa;
    const cx = (xa + xb) / 2;
    buckets.add('curb', box(cx, 0, 0, len, CURB_H, MEDIAN_W, 2), cx, 0);
    // ajratgich uchlarida beton to'siqlar (haqiqiy model, props.js)
    for (const sx of [-1, 1]) props.barrier(cx + sx * (len / 2 - 1.2), 0, 0, CURB_H);
    buckets.add('grass', box(cx, CURB_H, 0, len - 0.4, 0.02, MEDIAN_W - 0.4, 6), cx, 0);
    grassRegions.push({ x0: xa + 0.3, x1: xb - 0.3, z0: -MEDIAN_W / 2 + 0.3, z1: MEDIAN_W / 2 - 0.3, y: CURB_H + 0.02 });
    physics.addBox({ x: cx, y: CURB_H / 2, z: 0 }, { x: len / 2, y: CURB_H / 2, z: MEDIAN_W / 2 });
    for (let x = xa + 6; x < xb - 4; x += 14) {
      props.tree(x, 0, 0.9, CURB_H, 'chinor');
      if (x + 7 < xb - 4) props.tree(x + 7, 0, 1, CURB_H, 'buta');
    }
    for (let x = xa + 13; x < xb - 6; x += 28) props.lamp(x, 0.6, 0, CURB_H, true);
  }

  // ---- Chegara: ko'rinmas devorlar
  for (const [x, z, hx, hz] of [
    [PLAY_BOUND, 0, 1, EXTENT],
    [-PLAY_BOUND, 0, 1, EXTENT],
    [0, PLAY_BOUND, EXTENT, 1],
    [0, -PLAY_BOUND, EXTENT, 1],
  ])
    physics.addBox({ x, y: 10, z }, { x: hx, y: 10, z: hz });

  return { MAIN_ROAD_W, ROAD_W };
}

/** Yo'l materiallari: asfalt (ho'llik roughnessMap orqali), chiziqlar */
export function makeRoadMaterials(tex) {
  const asphalt = new THREE.MeshStandardMaterial({
    map: tex.asphalt,
    roughnessMap: tex.asphaltRough,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 1.0,
  });
  tex.asphalt.repeat.set(1, 1);
  const marking = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
  const markingYellow = new THREE.MeshStandardMaterial({ color: '#e0b030', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
  return { asphalt, marking, markingYellow };
}
