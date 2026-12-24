import * as THREE from 'three';

// Obrazlar (kiyimlar): har biri alohida skinned mesh (public/models/rb/kiyim/<g><n>.glb, scripts/blender/juft/libos.py).
// Material nomi "<to'qima>_<rang>": to'qima — takrorlanadigan mayda plitka (yaqindan ip, qovurg'a, charm donasi ko'rinadi).
// Yubka 16 zanjirli prujina: yurganda tebranadi, sonlar bilan to'qnashadi, o'tirganda o'rindiqda yotadi.

export const OBRAZ = {
  m: [[1, "Ko'k sviter va qora jinsi"], [2, "Zaytun kurtka, kapyushon va kargo"], [3, 'Charm kurtka']],
  f: [[1, 'Pushti sviter va burma yubka'], [2, "Jinsi kurtka, kapyushon va kargo"], [3, 'Olcha rang bomber']],
};
// plitka: [fayl, metrga takror, normal kuchi, yorug'lik farqi, roughness, specular]
const MATO = {
  trikotaj: ['trikotaj', 18, 0.9, 1.0, 0.95, 0.25],
  rezinka: ['rezinka', 22, 1.0, 0.9, 0.95, 0.25],
  jins: ['jins', 31, 0.6, 1.1, 0.88, 0.35],
  mato: ['mato', 26, 0.55, 1.0, 0.92, 0.3],
  charm: ['charm', 15, 0.5, 0.6, 0.42, 0.7],
  neylon: ['neylon', 9, 0.45, 0.8, 0.4, 0.55],
  rezina: [null, 1, 0, 0, 0.75, 0.4],
  ip: ['mato', 60, 0.3, 0.8, 0.9, 0.3],
  metall: [null, 1, 0, 0, 0.32, 1],
};

export function createWardrobe(loadGLTF, quality, aniso) {
  const tl = new THREE.TextureLoader();
  const tiles = {};
  const tile = (n) => (tiles[n] ??= tl.loadAsync(n === 'trikotaj' || n === 'jins' ? `models/rb/2k/${n}.webp` : `models/rb/kiyim/${n}.webp`).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    return t;
  }));
  const mats = {};
  async function material(name) {
    const [kind, hex] = name.split('_');
    const [file, rep, nk, lk, rough, spec] = MATO[kind] || MATO.mato;
    const m = new THREE.MeshPhysicalMaterial({ color: `#${hex}`, roughness: rough, specularIntensity: spec, metalness: kind === 'metall' ? 0.9 : 0, vertexColors: true, side: THREE.DoubleSide });
    if (!file) return m;
    m.normalMap = await tile(file);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMato = { value: new THREE.Vector4(rep, nk, lk, kind === 'trikotaj' || kind === 'rezinka' ? 1 : 0) };
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform vec4 uMato;\nvec3 gMato = vec3( 0.5 );\nvoid main() {')
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          gMato = texture2D( normalMap, vNormalMapUv * uMato.x ).rgb;
          // yaqinda mayda to'qima, uzoqda keng (sokin) xilma-xillik
          diffuseColor.rgb *= 1.3 * ( 1.0 + ( gMato.b - 0.5 ) * uMato.z ) * ( 0.94 + 0.12 * texture2D( normalMap, vNormalMapUv * uMato.x * 0.071 ).b );`)
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/, `vec3 mapN; mapN.xy = ( gMato.xy * 2.0 - 1.0 ) * uMato.y; mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );`).replace('mapN.xy *= normalScale;', ''))
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse *= 1.0 + uMato.w * 1.1 * pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 2.5 );`);
    };
    m.customProgramCacheKey = () => 'rb-mato';
    return m;
  }
  const files = {};
  return {
    /** Obraz fayli va materiallari (bir marta yuklanadi) */
    load(g, n) {
      return (files[g + n] ??= (async () => {
        const gltf = await loadGLTF(`models/rb/kiyim/${g}${n}${quality.rank >= 2 ? '' : '_lo'}.glb`);
        const list = [];
        gltf.scene.traverse((o) => o.isSkinnedMesh && list.push(o));
        for (const o of list) if (!o.material.name.startsWith('teri')) mats[o.material.name] ??= material(o.material.name);
        await Promise.all(Object.values(mats));
        const parts = [];
        for (const o of list) {
          const teri = o.material.name.startsWith('teri');
          if (teri) skinUv(o.geometry);
          parts.push({ o, teri, mat: teri ? null : await mats[o.material.name] });
        }
        return parts;
      })().catch((e) => {
        delete files[g + n]; // keyingi safar qayta uriniladi
        throw e;
      }));
    },
  };
}
/** Yalang'och bilak/boldir: yuz teksturasidagi toza bo'yin terisi ishlatiladi */
function skinUv(geo) {
  const uv = geo.attributes.uv;
  const b = new THREE.Box2();
  const v = new THREE.Vector2();
  for (let i = 0; i < uv.count; i++) b.expandByPoint(v.fromBufferAttribute(uv, i));
  const a = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    a[2 * i] = 0.43 + (0.14 * (uv.getX(i) - b.min.x)) / (b.max.x - b.min.x);
    a[2 * i + 1] = 0.555 + (0.05 * (uv.getY(i) - b.min.y)) / (b.max.y - b.min.y);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(a, 2));
}

/** Obrazni personaj skeletiga kiydirish. Qaytaradi { meshes, dispose } */
export function dress(model, parts, skinMat, { castShadow = true } = {}) {
  const bones = new Map();
  model.traverse((o) => o.isBone && bones.set(o.name, o));
  const meshes = [];
  let skirt = null;
  for (const { o, teri, mat } of parts) {
    const src = o.skeleton;
    let list = src.bones.map((b) => bones.get(b.name));
    if (list.some((b) => !b)) {
      const names = src.bones.map((b) => b.name);
      if (!skirt && names.some((n) => n.startsWith('yubka'))) skirt = createSkirt(bones, src);
      list = src.bones.map((b, i) => list[i] || skirt?.bones.get(b.name) || bones.get('mixamorigHips'));
    }
    const m = new THREE.SkinnedMesh(o.geometry, teri ? skinMat : mat);
    m.bind(new THREE.Skeleton(list, src.boneInverses.map((x) => x.clone())), new THREE.Matrix4());
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = castShadow && !/^(ip|metall)/.test(o.material.name);
    m.name = 'kiyim';
    model.add(m);
    meshes.push(m);
  }
  return {
    meshes,
    skirt,
    dispose() {
      for (const m of meshes) {
        m.removeFromParent();
        m.skeleton.dispose();
      }
      skirt?.root.removeFromParent();
    },
  };
}

// ---------------------------------------------------------------- yubka fizikasi
const V = () => new THREE.Vector3();
function createSkirt(bones, skel) {
  const hips = bones.get('mixamorigHips');
  const at = (n) => bones.get(`mixamorig${n}`);
  const iH = skel.bones.findIndex((b) => b.name === 'mixamorigHips');
  const hipInv = skel.boneInverses[iH]; // bind -> son fazosi
  const chains = [];
  const out = new Map();
  skel.bones.forEach((b, i) => {
    const m = b.name.match(/^yubka_(\d+)_(\d+)$/);
    if (!m) return;
    const rel = hipInv.clone().multiply(skel.boneInverses[i].clone().invert()); // son fazosidagi rest holat
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
    out.set(b.name, bone);
    (chains[m[1]] ??= [])[m[2]] = { bone, rel, rp: V().setFromMatrixPosition(rel), rq: new THREE.Quaternion() };
  });
  for (const c of chains) {
    const n = c.length;
    for (const j of c) j.rq.setFromRotationMatrix(j.rel);
    c.end = c[n - 1].rp.clone().multiplyScalar(2).sub(c[n - 2].rp); // oxirgi nuqta
    c.rest = [...c.map((j) => j.rp), c.end];
    c.p = c.rest.map(V);
    c.q = c.rest.map(V);
    c.r = c.rest.map(V);
    c.o = V();
    c.out = V();
    c.len = c.rest.slice(1).map((p, i) => p.distanceTo(c.rest[i]));
  }
  const NC = chains.length;
  const mid = V();
  for (const c of chains) mid.addScaledVector(c.rest[0], 1 / chains.length);
  for (const c of chains) c.out.subVectors(c.rest[0], mid).normalize();
  const NP = chains[0].rest.length;
  const side = chains.map((c, k) => c.rest.map((p, j) => p.distanceTo(chains[(k + 1) % NC].rest[j])));
  const LEGS = ['Left', 'Right'];
  const seg = LEGS.flatMap((s) => [{ a: `${s}UpLeg`, b: `${s}Leg`, r0: 0.098, r1: 0.072 }, { a: `${s}Leg`, b: `${s}Foot`, r0: 0.07, r1: 0.05 }]).map((x) => ({ ...x, a: at(x.a), b: at(x.b), A: V(), B: V(), D: V(), L: 1 }));
  const HM = new THREE.Matrix4();
  const hq = new THREE.Quaternion();
  const hs = V();
  const hp = V();
  const tmp = V();
  const d0 = V();
  const d1 = V();
  const dq = new THREE.Quaternion();
  const wq = new THREE.Quaternion();
  const last = V();
  const lastQ = new THREE.Quaternion();
  let t0 = 0;
  let started = false;
  function solve(dt, sc) {
    let sit = 0;
    let seat = 0;
    for (const s of seg) {
      s.A.setFromMatrixPosition(s.a.matrixWorld);
      s.B.setFromMatrixPosition(s.b.matrixWorld);
      s.D.subVectors(s.B, s.A);
      s.L = s.D.lengthSq() || 1e-6;
    }
    for (const s of [seg[0], seg[2]]) sit = Math.max(sit, 1 - Math.abs(s.D.y) / Math.sqrt(s.L));
    seat = Math.min(seg[0].A.y, seg[2].A.y, seg[0].B.y, seg[2].B.y) - 0.1 * sc;
    const sitting = sit > 0.6;
    for (const c of chains) {
      for (let j = 0; j < NP; j++) c.r[j].copy(c.rest[j]).applyMatrix4(HM);
      c.o.copy(c.out).applyQuaternion(hq);
      c.o.y = 0;
      c.o.normalize();
    }
    const damp = Math.pow(0.06, dt);
    const stiff = 1 - Math.pow(sitting ? 0.6 : 0.012, dt);
    for (const c of chains) {
      c.p[0].copy(c.r[0]);
      for (let j = 1; j < NP; j++) {
        const p = c.p[j];
        const q = c.q[j];
        tmp.subVectors(p, q).multiplyScalar(damp);
        q.copy(p);
        p.add(tmp);
        p.y -= 9.8 * dt * dt;
        p.lerp(c.r[j], stiff * (1 - (0.55 * j) / NP));
      }
    }
    for (let it = 0; it < 4; it++) {
      for (let k = 0; k < NC; k++) {
        const c = chains[k];
        const n = chains[(k + 1) % NC];
        for (let j = 1; j < NP; j++) {
          // qo'shni zanjirlar: mato cho'zilmaydi va yig'ilib ketmaydi
          tmp.subVectors(n.p[j], c.p[j]);
          const l = tmp.length() || 1e-6;
          const r = side[k][j] * sc;
          const w = l > r * 1.12 ? r * 1.12 : l < r * 0.55 ? r * 0.55 : 0;
          if (w) {
            tmp.multiplyScalar(((l - w) / l) * 0.5);
            c.p[j].add(tmp);
            n.p[j].sub(tmp);
          }
          // oyoqlar: nuqta doim oyoqning tashqi tomonida (mato teshib o'tmaydi)
          for (const s of seg) {
            const u = THREE.MathUtils.clamp(tmp.subVectors(c.p[j], s.A).dot(s.D) / s.L, 0, 1);
            const R = (s.r0 + (s.r1 - s.r0) * u) * sc;
            tmp.copy(s.A).addScaledVector(s.D, u).sub(c.p[j]).negate(); // o'qdan nuqtaga
            const flat = 1 - Math.abs(s.D.y) / Math.sqrt(s.L);
            if (flat > 0.6) {
              // o'tirgan: son ustida yotadi
              const e = tmp.length() || 1e-6;
              if (e >= R || c.o.dot(s.D) < 0) continue;
              if (tmp.y < 0) c.p[j].y += R - tmp.y;
              else c.p[j].addScaledVector(tmp, (R - e) / e);
              continue;
            }
            const n0 = tmp.dot(c.o);
            const lat = tmp.addScaledVector(c.o, -n0).length();
            if (lat < R) {
              const need = Math.sqrt(R * R - lat * lat);
              if (n0 < need && n0 > -0.3 * sc) c.p[j].addScaledVector(c.o, need - n0);
            }
          }
          if (sitting && c.p[j].y < seat) {
            const m = seg[0];
            const u = tmp.subVectors(c.p[j], m.A).dot(m.D) / m.L;
            if (u < 0.86) c.p[j].y = seat;
          }
        }
        for (let j = 1; j < NP; j++) {
          tmp.subVectors(c.p[j], c.p[j - 1]);
          const l = tmp.length() || 1e-6;
          c.p[j].copy(c.p[j - 1]).addScaledVector(tmp, (c.len[j - 1] * sc) / l);
        }
      }
    }
  }
  const root = new THREE.Object3D();
  root.name = 'yubka';
  root.matrixAutoUpdate = false;
  // Suyaklar yangilangandan keyin chaqiriladi (Hips ning oxirgi bolasi), poza qayerdan kelganidan qat'i nazar
  root.updateMatrixWorld = () => {
    HM.copy(hips.matrixWorld);
    HM.decompose(hp, hq, hs);
    const sc = hs.y;
    const now = performance.now() / 1000;
    let dt = now - t0;
    if (!started || dt > 0.5 || last.distanceToSquared(hp) > 0.6 || lastQ.angleTo(hq) > 0.6) {
      for (const c of chains) for (let j = 0; j < NP; j++) c.q[j].copy(c.p[j].copy(c.rest[j]).applyMatrix4(HM));
      started = true;
      t0 = now;
      last.copy(hp);
      lastQ.copy(hq);
      for (let i = 0; i < 30; i++) solve(1 / 60, sc);
      dt = 0;
    }
    if (dt > 0.004) {
      const n = Math.min(3, Math.max(1, Math.round(dt * 60)));
      for (let i = 0; i < n; i++) solve(Math.min(dt / n, 1 / 40), sc);
      t0 = now;
      last.copy(hp);
      lastQ.copy(hq);
    }
    for (const c of chains)
      for (let j = 0; j < c.length; j++) {
        const b = c[j];
        d0.subVectors(c.rest[j + 1], c.rest[j]).applyQuaternion(hq).normalize();
        d1.subVectors(c.p[j + 1], c.p[j]).normalize();
        wq.copy(hq).multiply(b.rq).premultiply(dq.setFromUnitVectors(d0, d1));
        b.bone.matrixWorld.compose(c.p[j], wq, hs);
      }
  };
  hips.add(root);
  return { bones: out, root, reset: () => (started = false) };
}
