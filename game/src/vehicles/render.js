import * as THREE from 'three';
import { SPECS, MODEL_IDS } from './specs.js';
import { partsFor, wheelGeometries } from './geometry.js';
import { carModels, atlasCell, loadCarAtlas, carBodyMaterial, carLightMaterial, mashinaKelganda } from './models.js';

// Hamma mashinalar (yo'l harakati, to'xtab turganlar, o'yinchi va sherik mashinalari) bitta
// chizish tizimida: kuzov, oyna, chiroqlar — har biri bitta BatchedMesh (har xil modellar bitta
// draw call'da), g'ildiraklar — InstancedMesh. Mashinalar soniga bog'liq bo'lmagan ~6 draw call.

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

const LOD_M = 26; // shu masofadan uzoqda yengil geometriya
const sedanCell = atlasCell('sedan');

/** Protsedural (indekssiz) geometriyani yangi kuzovlar bilan bir batchga moslash */
function eski(p, u, v) {
  const idx = (g) => g && g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  const qosh = (g, x) => {
    if (!g) return;
    const n = g.attributes.position.count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([x, v], i * 2);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aUv2', new THREE.BufferAttribute(uv.slice(), 2));
    g.setAttribute('aYon', new THREE.BufferAttribute(new Float32Array(n), 1));
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  };
  if (!p.body.attributes.uv) {
    qosh(p.body, u);
    for (const g of [p.front, p.rear, p.sign]) qosh(g, u + 108 / 4080); // "xrom" namunasi: tekis yorug'
    for (const g of [p.body, p.glass, p.front, p.rear, p.sign]) idx(g);
  }
  return p;
}

export function createCarRenderer(scene, { maxCars, glowTex, shadows = true, quality = {} }) {
  // Yangi modellar (A5) yoki protsedural geometriya (yuk mashinasi, Damas): atributlari bir xil qilinadi
  const [oqU, oqV] = atlasCell('taksi').map((v, i) => v + (i ? (1360 - 234) / 2720 : 306 / 4080)); // atlasdagi "bo'yoq" namunasi
  const parts = Object.fromEntries(MODEL_IDS.map((m) => [m, carModels.get(m) || eski(partsFor(m), oqU, oqV)]));
  const all = (p, k) => (Array.isArray(p[k]) ? p[k] : p[k] ? [p[k]] : []);
  const uniq = (k) => [...new Set(MODEL_IDS.flatMap((m) => all(parts[m], k)))];
  const cnt = (k, f) => uniq(k).reduce((a, g) => a + f(g), 0);
  const vcount = (k) => cnt(k, (g) => g.attributes.position.count);
  const icount = (k) => cnt(k, (g) => g.index.count);
  const lk = ['front', 'rear', 'sign'];

  const atlas = loadCarAtlas(quality);
  const bodyMat = carBodyMaterial(atlas, quality);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0b1114', metalness: 0.4, roughness: 0.04, transparent: true, opacity: 0.42, envMapIntensity: 1.5, depthWrite: false });
  // chiroq yorug'i kuzovdagi haqiqiy chiroq ustiga qo'shiladi: o'chiq bo'lsa hech narsa ko'rinmaydi
  const lightMat = carLightMaterial(atlas);

  const mkBatch = (verts, idx, mat, n) => {
    const b = new THREE.BatchedMesh(n, verts + 16, idx + 16, mat);
    b.frustumCulled = false;
    b.perObjectFrustumCulled = true;
    scene.add(b);
    return b;
  };
  const body = mkBatch(vcount('body'), icount('body'), bodyMat, maxCars);
  body.castShadow = shadows;
  body.receiveShadow = true;
  const glass = mkBatch(vcount('glass'), icount('glass'), glassMat, maxCars);
  glass.renderOrder = 2;
  const lights = mkBatch(lk.reduce((a, k) => a + vcount(k), 0), lk.reduce((a, k) => a + icount(k), 0), lightMat, maxCars * 3);

  const geoIds = {};
  const seen = new Map();
  const put = (mesh, g) => {
    if (!seen.has(g)) seen.set(g, { mesh, id: mesh.addGeometry(g) });
    return seen.get(g).id;
  };
  mashinaKelganda(() => {
    for (const [g, { mesh, id }] of seen) mesh.setGeometryAt(id, g);
  });
  for (const m of MODEL_IDS) {
    const p = parts[m];
    geoIds[m] = {
      body: all(p, 'body').map((g) => put(body, g)),
      glass: all(p, 'glass').map((g) => put(glass, g)),
      front: put(lights, p.front),
      rear: put(lights, p.rear),
      sign: p.sign ? put(lights, p.sign) : -1,
    };
  }

  const wg = wheelGeometries();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.92 });
  // disk: namunadagi g'ildirak yuzi (atlas), har mashinaniki o'z katagidan
  const rimMat = new THREE.MeshStandardMaterial({ map: atlas, metalness: 0.35, roughness: 0.42 });
  rimMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aKatak;\nvoid main() {').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv += aKatak;');
  };
  const mkInst = (geo, mat) => {
    const m = new THREE.InstancedMesh(geo, mat, maxCars * 4);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    return m;
  };
  const tires = mkInst(wg.tire, tireMat);
  const rims = mkInst(wg.rim, rimMat);
  const aKatak = new THREE.InstancedBufferAttribute(new Float32Array(maxCars * 8), 2).setUsage(THREE.DynamicDrawUsage);
  wg.rim.setAttribute('aKatak', aKatak);

  // Tungi fara nuri yerda (additive kvadrat): instansiyalangan
  const beamGeo = new THREE.PlaneGeometry(2.6, 9);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0.05, 6.8);
  const beamMat = new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(1, 0.9, 0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const beams = new THREE.InstancedMesh(beamGeo, beamMat, maxCars);
  beams.count = 0;
  beams.frustumCulled = false;
  beams.renderOrder = 1;
  scene.add(beams);

  const cars = new Set();
  let night = 0;

  /** Yangi mashina. Qaytaradi: handle (pozitsiya, g'ildirak, chiroq holati shu yerda saqlanadi) */
  function add(model, color) {
    const ids = geoIds[model];
    const h = {
      model,
      spec: SPECS[model],
      color: new THREE.Color(color),
      position: new THREE.Vector3(0, -100, 0),
      quaternion: new THREE.Quaternion(),
      spin: 0, // g'ildirak aylanishi (rad)
      steer: 0, // old g'ildirak burilishi (rad)
      susp: [0, 0, 0, 0], // har g'ildirakning yuqoriga siljishi (m)
      headlights: null, // null = avtomatik (tunda yonadi), true/false = qo'lda
      braking: false,
      visible: true,
      lod: 0,
      iBody: body.addInstance(ids.body[0]),
      iGlass: glass.addInstance(ids.glass[0]),
      iFront: lights.addInstance(ids.front),
      iRear: lights.addInstance(ids.rear),
      iSign: ids.sign >= 0 ? lights.addInstance(ids.sign) : -1,
    };
    body.setColorAt(h.iBody, h.color);
    cars.add(h);
    return h;
  }

  function remove(h) {
    if (!cars.has(h)) return;
    cars.delete(h);
    body.deleteInstance(h.iBody);
    glass.deleteInstance(h.iGlass);
    lights.deleteInstance(h.iFront);
    lights.deleteInstance(h.iRear);
    if (h.iSign >= 0) lights.deleteInstance(h.iSign);
  }

  function setColor(h, color) {
    h.color.set(color);
    body.setColorAt(h.iBody, h.color);
  }

  function setVisible(h, v) {
    if (h.visible === v) return;
    h.visible = v;
    body.setVisibleAt(h.iBody, v);
    glass.setVisibleAt(h.iGlass, v);
    lights.setVisibleAt(h.iFront, v);
    lights.setVisibleAt(h.iRear, v);
    if (h.iSign >= 0) lights.setVisibleAt(h.iSign, v);
  }

  /** Har kadr: hamma mashinalar matritsalari, g'ildiraklar va chiroqlar */
  function update(nightLevel, cam) {
    night = nightLevel;
    let w = 0;
    let nb = 0;
    for (const h of cars) {
      if (!h.visible) continue;
      _m.compose(h.position, h.quaternion, _s.set(1, 1, 1));
      body.setMatrixAt(h.iBody, _m);
      glass.setMatrixAt(h.iGlass, _m);
      lights.setMatrixAt(h.iFront, _m);
      lights.setMatrixAt(h.iRear, _m);
      if (h.iSign >= 0) lights.setMatrixAt(h.iSign, _m);
      const ids = geoIds[h.model];
      const yangi = carModels.get(h.model);
      if (ids.body[1] !== undefined && cam) {
        const d = cam.distanceTo(h.position);
        const lod = d > (h.lod ? LOD_M - 3 : LOD_M) ? 1 : 0;
        if (lod !== h.lod) {
          h.lod = lod;
          body.setGeometryIdAt(h.iBody, ids.body[lod]);
          glass.setGeometryIdAt(h.iGlass, ids.glass[lod]);
        }
      }
      const on = h.headlights ?? night > 0.25;
      lights.setColorAt(h.iFront, _c.setRGB(1, 0.95, 0.85).multiplyScalar(on ? 1.6 + night * 2.6 : yangi ? 0 : 0.55));
      lights.setColorAt(h.iRear, _c.setRGB(1, 0.07, 0.04).multiplyScalar(h.braking ? 2.6 : on ? 0.9 : yangi ? 0 : 0.6));
      if (h.iSign >= 0) lights.setColorAt(h.iSign, h.spec.kind === 'bus' ? _c.setRGB(1, 0.5, 0.08).multiplyScalar(0.12 + night * 0.3) : _c.setRGB(1, 0.8, 0.3).multiplyScalar(night * 1.3));
      if (on && night > 0.05 && nb < beams.instanceMatrix.count) beams.setMatrixAt(nb++, _m);
      // g'ildiraklar: [old chap, old o'ng, orqa chap, orqa o'ng]
      const s = h.spec;
      const r = s.r;
      let k = 0;
      for (const zc of s.wheelZ) {
        for (const sx of [1, -1]) {
          _p.set(sx * s.track / 2, r + h.susp[k], zc).applyQuaternion(h.quaternion).add(h.position);
          _q.copy(h.quaternion);
          if (zc > 0 && h.steer) _q.multiply(_q2.setFromAxisAngle(AXIS_Y, h.steer));
          _q.multiply(_q2.setFromAxisAngle(AXIS_X, h.spin));
          _m.compose(_p, _q, _s.set(1, r, r));
          tires.setMatrixAt(w, _m);
          const rd = r * (yangi ? yangi.disk : 0.68);
          rims.setMatrixAt(w, _m.compose(_p, _q, _s.set(1, rd, rd)));
          const cl = yangi ? yangi.cell : sedanCell;
          aKatak.setXY(w, cl[0], cl[1]);
          w++;
          k++;
        }
      }
    }
    tires.count = rims.count = w;
    tires.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    aKatak.needsUpdate = true;
    beams.count = nb;
    beams.instanceMatrix.needsUpdate = true;
    beamMat.opacity = night * 0.22;
    beams.visible = night > 0.05 && nb > 0;
  }

  return { add, remove, setColor, setVisible, update, cars, materials: { bodyMat, glassMat, lightMat } };
}
