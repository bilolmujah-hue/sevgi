import * as THREE from 'three';
import { SPECS, MODEL_IDS } from './specs.js';
import { partsFor, wheelGeometries } from './geometry.js';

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

export function createCarRenderer(scene, { maxCars, glowTex, shadows = true }) {
  const parts = Object.fromEntries(MODEL_IDS.map((m) => [m, partsFor(m)]));
  const vcount = (k) => MODEL_IDS.reduce((a, m) => a + (parts[m][k]?.attributes.position.count || 0), 0);
  const vlights = MODEL_IDS.reduce((a, m) => a + ['front', 'rear', 'sign'].reduce((b, k) => b + (parts[m][k]?.attributes.position.count || 0), 0), 0);

  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.34, envMapIntensity: 1.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0d151d', metalness: 0.55, roughness: 0.05, transparent: true, opacity: 0.6, envMapIntensity: 1.7 });
  const lightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const mkBatch = (verts, mat, n) => {
    const b = new THREE.BatchedMesh(n, verts + 16, verts * 2 + 16, mat);
    b.frustumCulled = false;
    b.perObjectFrustumCulled = true;
    scene.add(b);
    return b;
  };
  const body = mkBatch(vcount('body'), bodyMat, maxCars);
  body.castShadow = shadows;
  body.receiveShadow = true;
  const glass = mkBatch(vcount('glass'), glassMat, maxCars);
  glass.renderOrder = 2;
  const lights = mkBatch(vlights, lightMat, maxCars * 3);

  const geoIds = {};
  for (const m of MODEL_IDS) {
    const p = parts[m];
    geoIds[m] = {
      body: body.addGeometry(p.body),
      glass: glass.addGeometry(p.glass),
      front: lights.addGeometry(p.front),
      rear: lights.addGeometry(p.rear),
      sign: p.sign ? lights.addGeometry(p.sign) : -1,
    };
  }

  const wg = wheelGeometries();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c3c7cc', metalness: 0.9, roughness: 0.3 });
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
      iBody: body.addInstance(ids.body),
      iGlass: glass.addInstance(ids.glass),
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
  function update(nightLevel) {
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
      const on = h.headlights ?? night > 0.25;
      lights.setColorAt(h.iFront, _c.setRGB(1, 0.95, 0.85).multiplyScalar(on ? 2.2 + night * 3 : 0.55));
      lights.setColorAt(h.iRear, _c.setRGB(1, 0.07, 0.04).multiplyScalar(h.braking ? 3.6 : on ? 1.7 : 0.6));
      if (h.iSign >= 0) lights.setColorAt(h.iSign, h.spec.kind === 'bus' ? _c.setRGB(1, 0.55, 0.08).multiplyScalar(1 + night * 2) : _c.setRGB(1, 0.86, 0.35).multiplyScalar(0.9 + night * 2.2));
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
          rims.setMatrixAt(w, _m);
          w++;
          k++;
        }
      }
    }
    tires.count = rims.count = w;
    tires.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    beams.count = nb;
    beams.instanceMatrix.needsUpdate = true;
    beamMat.opacity = night * 0.22;
    beams.visible = night > 0.05 && nb > 0;
  }

  return { add, remove, setColor, setVisible, update, cars, materials: { bodyMat, glassMat, lightMat } };
}
