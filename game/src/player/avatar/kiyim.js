import * as THREE from 'three';

// Obrazlar (kiyimlar): har biri alohida skinned mesh (public/models/rb/kiyim/<g><n>.glb, scripts/blender/juft/libos.py).
// Material nomi "<to'qima>_<rang>": to'qima — takrorlanadigan mayda plitka (yaqindan ip, qovurg'a, charm donasi ko'rinadi).
// Yubka 16 zanjirli prujina: yurganda tebranadi, sonlar bilan to'qnashadi, o'tirganda o'rindiqda yotadi.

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

// Kiyim burmalari: mato qisilgan joyda (tirsak ichi, qo'ltiq, bel) burma chuqurlashadi. Qisilish — nuqtaning
// tik holatdagi yuzasi bilan hozirgi yuzasi nisbati, shuning uchun qo'l bukilsa burma o'zi paydo bo'ladi.
const BURMA = /* glsl */ `
float bH( vec3 p ) { return fract( sin( dot( p, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 ); }
float bN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( bH( i ), bH( i + vec3( 1, 0, 0 ) ), f.x ), mix( bH( i + vec3( 0, 1, 0 ) ), bH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( bH( i + vec3( 0, 0, 1 ) ), bH( i + vec3( 1, 0, 1 ) ), f.x ), mix( bH( i + vec3( 0, 1, 1 ) ), bH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
vec3 burmaN( vec3 n, out float soya ) {
  vec3 p = vTik * uBirlik;
  float yeng = smoothstep( 0.17, 0.25, abs( p.x ) );
  // yengda burmalar qo'l bo'ylab ko'ndalang, gavdada bel tomonga yotiq va qiya. Ikkalasi alohida hisoblanib aralashadi
  float w1 = bN( p * 7.0 ), w2 = bN( p * 15.0 + 5.0 );
  float ug = p.y + 0.3 * abs( p.x ), uy = abs( p.x ) * 0.72 - p.y * 0.69;
  float hg = 0.5 + 0.5 * sin( ug * 46.0 + w1 * 5.0 ), hy = 0.5 + 0.5 * sin( uy * 74.0 + w1 * 4.0 );
  float h = mix( hg, hy, yeng );
  h = h * h * ( 3.0 - 2.0 * h ) * smoothstep( 0.28, 0.75, w1 * 0.55 + w2 * 0.45 );
  vec3 a = cross( dFdx( p ), dFdy( p ) ), b = cross( dFdx( vKiy ), dFdy( vKiy ) );
  float qis = smoothstep( 1.02, 1.9, length( a ) / max( length( b ), 1e-9 ) );
  float kuch = uBurma * ( 0.42 + 0.5 * qis ) * ( 1.0 - smoothstep( 1.5, 5.0, length( vKiy ) ) );
  soya = ( 1.0 - h ) * kuch * 0.34 * smoothstep( 0.3, 0.7, w1 );
  float H = h * kuch * 0.0095;
  vec3 dx = dFdx( - vKiy ), dy = dFdy( - vKiy ), r1 = cross( dy, n ), r2 = cross( n, dx );
  float det = dot( dx, r1 );
  vec3 g = sign( det ) * ( dFdx( H ) * r1 + dFdy( H ) * r2 );
  return normalize( abs( det ) * n - g );
}
`.replaceAll('uBirlik', '1.0');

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
    const burma = kind === 'trikotaj' ? 1 : kind === 'mato' ? 0.7 : kind === 'jins' ? 0.6 : 0;
    m.normalMap = await tile(file);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMato = { value: new THREE.Vector4(rep, nk, lk, kind === 'trikotaj' || kind === 'rezinka' ? 1 : 0) };
      sh.uniforms.uBurma = { value: burma };
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vTik, vKiy;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vTik = position; vKiy = - mvPosition.xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'varying vec3 vTik, vKiy;\nuniform float uBurma;\n' + BURMA + 'uniform vec4 uMato;\nvec3 gMato = vec3( 0.5 );\nvoid main() {')
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          gMato = texture2D( normalMap, vNormalMapUv * uMato.x ).rgb;
          // yaqinda mayda to'qima, uzoqda keng (sokin) xilma-xillik
          diffuseColor.rgb *= 1.3 * ( 1.0 + ( gMato.b - 0.5 ) * uMato.z ) * ( 0.94 + 0.12 * texture2D( normalMap, vNormalMapUv * uMato.x * 0.071 ).b );`)
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/, `vec3 mapN; mapN.xy = ( gMato.xy * 2.0 - 1.0 ) * uMato.y; mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );`).replace('mapN.xy *= normalScale;', ''))
        .replace('#include <lights_physical_fragment>', 'float gBur = 0.0;\nif ( uBurma > 0.0 ) normal = burmaN( normal, gBur );\n#include <lights_physical_fragment>')
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse *= 1.0 - gBur; reflectedLight.directDiffuse *= 1.0 - 0.6 * gBur;
          reflectedLight.indirectDiffuse *= 1.0 + uMato.w * 1.1 * pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 2.5 );`);
    };
    m.customProgramCacheKey = () => 'rb-mato-c';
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
export function skinUv(geo) {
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
  // poyabzal (taglik, charm, ip, paypoq): kiyimning eng pastki bo'laklari — yotganda yechiladi
  const chegara = meshes.map((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox; });
  const past = Math.min(...chegara.map((c) => c.min.y)), bal = Math.max(...chegara.map((c) => c.max.y)) - past;
  const poyabzal = meshes.filter((m, i) => (chegara[i].max.y - past) / bal < 0.086);
  return {
    meshes,
    poyabzal,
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
  const seg = LEGS.flatMap((s) => [{ a: `${s}UpLeg`, b: `${s}Leg`, r0: 0.105, r1: 0.092 }, { a: `${s}Leg`, b: `${s}Foot`, r0: 0.09, r1: 0.07 }]).map((x) => ({ ...x, a: at(x.a), b: at(x.b), A: V(), B: V(), D: V(), L: 1 }));
  // o'tirganda va yotganda yubka oyoqlarga ergashadi: har nuqta son/boldir suyagiga oldindan bog'langan
  const follow = LEGS.flatMap((s) => [`${s}UpLeg`, `${s}Leg`]).map((n) => {
    const i = skel.bones.findIndex((b) => b.name === `mixamorig${n}`);
    return { bone: at(n), inv: skel.boneInverses[i].clone().multiply(hipInv.clone().invert()), M: new THREE.Matrix4(), p: V().setFromMatrixPosition(hipInv.clone().multiply(skel.boneInverses[i].clone().invert())) };
  });
  const legX = V().subVectors(follow[0].p, follow[2].p); // o'ngdan chapga
  const legC = V().addVectors(follow[0].p, follow[2].p).multiplyScalar(0.5);
  const down = V().subVectors(follow[1].p, follow[0].p).normalize();
  const thigh = follow[1].p.distanceTo(follow[0].p);
  const sm = (a, b, x) => { const k = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  for (const c of chains) c.w = c.rest.map((p) => {
    const d = V().subVectors(p, legC);
    const l = sm(-0.45, 0.45, d.dot(legX) / legX.lengthSq());
    const t = d.dot(down);
    const k = sm(thigh - 0.05, thigh + 0.05, t); // tizzadan past
    const h = 1 - sm(-0.02, 0.12, t); // bel qismi son suyagida qoladi
    return [l * (1 - k), l * k, (1 - l) * (1 - k), (1 - l) * k, h];
  });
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
  /** Oyoq turtkisi qo'shni burmalarga ham o'tadi: mato yaxlit ko'tariladi, lentalarga ajralmaydi */
  function push(k, j, d) {
    chains[k].p[j].addScaledVector(chains[k].o, d);
    for (const [i, w] of [[1, 0.7], [2, 0.3]])
      for (const n of [chains[(k + i) % NC], chains[(k + NC - i) % NC]]) if (n.o.dot(chains[k].o) > 0) n.p[j].addScaledVector(n.o, d * w * 0.5);
  }
  function solve(dt, sc) {
    let sit = 0;
    for (const s of seg) {
      s.A.setFromMatrixPosition(s.a.matrixWorld);
      s.B.setFromMatrixPosition(s.b.matrixWorld);
      s.D.subVectors(s.B, s.A);
      s.L = s.D.lengthSq() || 1e-6;
    }
    for (const s of [seg[0], seg[2]]) sit = Math.max(sit, 1 - Math.abs(s.D.y) / Math.sqrt(s.L));
    const sitting = sit > 0.6;
    for (const c of chains) {
      for (let j = 0; j < NP; j++) c.r[j].copy(c.rest[j]).applyMatrix4(HM);
      c.o.copy(c.out).applyQuaternion(hq);
      c.o.y = 0;
      c.o.normalize();
    }
    if (sitting) {
      for (const f of follow) f.M.multiplyMatrices(f.bone.matrixWorld, f.inv);
      const e = 1 - Math.pow(1e-6, dt);
      for (const c of chains)
        for (let j = 0; j < NP; j++) {
          const w = c.w[j];
          d1.set(0, 0, 0);
          for (let i = 0; i < 4; i++) if (w[i] > 0) d1.addScaledVector(d0.copy(c.rest[j]).applyMatrix4(follow[i].M), w[i]);
          d1.lerp(c.r[j], w[4]);
          c.q[j].copy(c.p[j]);
          if (j) c.p[j].lerp(d1, e);
          else c.p[j].copy(c.r[0]);
        }
      return;
    }
    const damp = Math.pow(0.06, dt);
    const stiff = 1 - Math.pow(0.012, dt);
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
    for (let it = 0; it < 5; it++) {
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
            const n0 = tmp.dot(c.o);
            const lat = tmp.addScaledVector(c.o, -n0).length();
            if (lat < R) {
              const need = Math.sqrt(R * R - lat * lat);
              if (n0 < need && n0 > -0.3 * sc) push(k, j, need - n0);
            }
            // ikki nuqta o'rtasi: tizza va boldir mato bo'lagini teshmasin
            mid.addVectors(c.p[j], c.p[j - 1]).multiplyScalar(0.5);
            const um = THREE.MathUtils.clamp(tmp.subVectors(mid, s.A).dot(s.D) / s.L, 0, 1);
            const Rm = (s.r0 + (s.r1 - s.r0) * um) * sc;
            tmp.copy(s.A).addScaledVector(s.D, um).sub(mid).negate();
            const nm = tmp.dot(c.o);
            const lm = tmp.addScaledVector(c.o, -nm).length();
            if (lm < Rm) {
              const need = Math.sqrt(Rm * Rm - lm * lm) - nm;
              if (need > 0 && nm > -0.3 * sc) {
                push(k, j, need);
                if (j > 1) push(k, j - 1, need);
              }
            }
          }
        }
        for (let j = 1; j < NP && it < 4; j++) { // oxirgi so'z to'qnashuvniki: oyoq matodan chiqmasin
          tmp.subVectors(c.p[j], c.p[j - 1]);
          const l = tmp.length() || 1e-6;
          c.p[j].copy(c.p[j - 1]).addScaledVector(tmp, (c.len[j - 1] * sc) / l);
        }
        // yurganda etak cheti tizzagacha ko'tarilib ketmaydi: og'ir burma mato pastga tortadi (biroz cho'zilish ko'rinmaydi)
        for (let j = 1; j < NP; j++) c.p[j].y = Math.min(c.p[j].y, c.r[j].y + (0.015 + sit * 0.4) * sc * (j / (NP - 1)));
      }
    }
  }
  const root = new THREE.Object3D();
  root.name = 'yubka';
  root.matrixAutoUpdate = false;
  // Suyaklar yangilangandan keyin chaqiriladi (Hips ning oxirgi bolasi), poza qayerdan kelganidan qat'i nazar
  // userData.kut: yotganda poza to'liq qo'yilguncha kutadi (aks holda har kadr avval tekis oyoqni ko'radi)
  root.updateMatrixWorld = () => {
    if (root.userData.kut) return;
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
