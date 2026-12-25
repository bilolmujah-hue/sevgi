import { kechTex } from '../../core/navbat.js';
import * as THREE from 'three';
import { SPECIES, VARIANTS_PER_SPECIES } from './species.js';
import { bakeImpostors, createImpostorMesh } from './impostors.js';

// Realistik daraxtlar: ez-tree geometriyasi (Web Worker'da yaratiladi), CC0 po'stloq va barg
// teksturalari, shamol (vertex shader), barglarda quyosh orqadan tushganda yorishish, oddiy AO.
//
// Unumdorlik: har po'stloq va har barg turi uchun BITTA BatchedMesh — turli geometriyali
// yuzlab daraxt ~10 draw call'da. Masofaga qarab LOD0 (to'liq) ↔ LOD1 (yengil) almashadi.

const TEX = 'textures/trees/';

const texCache = new Map();
const texPromises = [];
function tex(name, { srgb = true, repeat = [1, 1] } = {}) {
  const key = name + repeat.join();
  if (texCache.has(key)) return texCache.get(key);
  let done;
  texPromises.push(new Promise((r) => (done = r)));
  const t = kechTex(name.startsWith('a5/') ? `textures/${name}` : TEX + name, done, done);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

// Shamol va yorishish uchun umumiy uniformlar (hamma daraxt materiallari bo'lishadi)
const shared = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uSunDirView: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(1, 0.9, 0.7) },
  uTrans: { value: 0.6 },
};

function addWind(mat, { leaf }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'uniform float uTime;\nuniform float uWind;\nvarying float vH;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          // geometriya balandligi 1 ga normallangan: tepasi ko'proq tebranadi
          float h = clamp(position.y, 0.0, 1.0);
          vH = h;
          #ifdef USE_BATCHING
            vec3 tPos = batchingMatrix[3].xyz;
          #else
            vec3 tPos = vec3(0.0);
          #endif
          float ph = dot(tPos.xz, vec2(0.13, 0.17));
          float sway = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.3 + ph * 1.7) * 0.4;
          transformed.x += sway * uWind * h * h * 0.017;
          transformed.z += cos(uTime * 1.05 + ph) * uWind * h * h * 0.012;
          ${leaf ? 'transformed += normal * sin(uTime * 5.5 + dot(position, vec3(37.0, 17.0, 23.0))) * 0.0036 * uWind;' : ''}
        }`,
      );
    if (leaf) {
      sh.fragmentShader = sh.fragmentShader
        // Uzoqda mip alfani yoyib barglarni dumaloq dog'ga aylantiradi: qoplam mip darajasiga qarab tiklanadi
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec2 tx = vMapUv * vec2(textureSize(map, 0));
            float lod = 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))));
            diffuseColor.a *= 1.0 + max(0.0, lod) * 0.22;
          }`)
        // barg osmonni aks ettirmaydi (kameradan teskari normalda Fresnel 100% bo'lib oqarib ketardi)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(0.0); material.specularF90 = 0.0;')
        // toj normali ikki tomonda ham bir xil (DoubleSide uni teskari qilmasin)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
        .replace('void main() {', 'varying float vH;\nuniform vec3 uSunDirView;\nuniform vec3 uSunColor;\nuniform float uTrans;\nvoid main() {')
        .replace(
          '#include <opaque_fragment>',
          `{
            // Quyosh barglar ortida bo'lsa, ular yorishib turadi (subsurface o'rniga arzon usul)
            float back = pow(max(dot(-normalize(vViewPosition), uSunDirView), 0.0), 3.0);
            outgoingLight += diffuseColor.rgb * uSunColor * back * uTrans;
            outgoingLight *= mix(0.6, 1.22, smoothstep(0.32, 0.95, vH)); // toj pasti va ichi to'qroq: hajm
          }
          #include <opaque_fragment>`,
        );
    }
  };
  mat.customProgramCacheKey = () => (leaf ? 'tree-leaf-v4' : 'tree-bark-v2');
  return mat;
}

function barkMaterial(kind, yuqori) {
  if (kind === 'chinor') {
    // A5 namunasi (16-bark): ola-bula chinor po'stlog'i
    const o = { repeat: [2, 1] }; // tana 7 bo'lakli: bo'lak ~1.4 m, aylana ~2.4 m
    const s = yuqori ? 'asl' : 'yengil';
    const arm = tex(`a5/postloq_arm_${s}.webp`, { ...o, srgb: false });
    return addWind(new THREE.MeshStandardMaterial({ map: tex(`a5/postloq_diff_${s}.webp`, o), normalMap: tex(`a5/postloq_nor_${s}.webp`, { ...o, srgb: false }), roughnessMap: arm, aoMap: arm, roughness: 1, color: '#c4beb2' }), { leaf: false });
  }
  return addWind(
    new THREE.MeshStandardMaterial({
      map: tex(`bark_${kind}_color.webp`, { repeat: [1, 4] }),
      normalMap: tex(`bark_${kind}_normal.webp`, { srgb: false, repeat: [1, 4] }),
      roughnessMap: tex(`bark_${kind}_rough.webp`, { srgb: false, repeat: [1, 4] }),
      roughness: 1,
      color: '#d8d0c4',
    }),
    { leaf: false },
  );
}

function leafMaterial(kind, tint, yuqori) {
  return addWind(
    new THREE.MeshStandardMaterial({
      map: tex(kind === 'chinor' ? `a5/barg_${yuqori ? 'asl' : 'yengil'}.webp` : `${kind}_leaves.webp`),
      color: tint,
      vertexColors: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 1,
      metalness: 0,
    }),
    { leaf: true },
  );
}

function geometry(part, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
  if (part.nor) g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
  if (part.col) g.setAttribute('color', new THREE.BufferAttribute(part.col, 3));
  g.setIndex(new THREE.BufferAttribute(idx || part.idx, 1));
  if (!part.nor) g.computeVertexNormals();
  return g;
}

/** Barcha variantlarni worker(lar)da yaratish */
function generateAll(speciesIds, variants) {
  const jobs = [];
  for (const id of speciesIds) for (let v = 0; v < variants; v++) jobs.push({ speciesId: id, seed: 1000 + v * 7919 + id.length * 31 });
  const workers = Math.min(jobs.length, Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)));
  const per = Math.ceil(jobs.length / workers);
  const results = [];
  const t0 = performance.now();
  return Promise.all(
    Array.from({ length: workers }, (_, w) =>
      new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => {
          if (e.data.done) {
            worker.terminate();
            resolve();
          } else results.push(e.data);
        };
        worker.onerror = reject;
        worker.postMessage({ jobs: jobs.slice(w * per, (w + 1) * per) });
      }),
    ),
  ).then(() => ({ results, ms: performance.now() - t0, workers }));
}

/** Hovli uchun namuna daraxtlar: yengil (LOD1) geometriya va teksturalar, balandligi 1 ga normallangan */
export async function daraxtNamuna(turlar, variant, quality) {
  const { results } = await generateAll(turlar, variant);
  const y = (quality?.rank ?? 0) >= 2;
  return results.sort((a, b) => a.seed - b.seed).map((r) => {
    const sp = SPECIES[r.speciesId];
    return { tana: geometry(r.branches, r.branches.idx1), barg: geometry(y ? r.leaves : r.leaves1), tanaTex: barkMaterial(sp.bark, y).map, bargTex: leafMaterial(sp.leaves, sp.leafTint, y).map, tint: sp.leafTint };
  });
}

/**
 * list: [{x, y, z, species, scale}] (props.tree dan). Qaytaradi: { ready: Promise, update(dt, camera, tod) }
 */
export function createTrees(scene, { physics, quality, list, renderer }) {
  const api = { update() {}, stats: null };
  // LOD masofalari grafika rejimiga bog'liq; sinash uchun ?lod0=40&lod1=90
  const params = new URLSearchParams(location.search);
  const LOD0_DIST = Number(params.get('lod0')) || quality.treeLod?.[0] || 20;
  const LOD1_DIST = Math.max(LOD0_DIST + 5, Number(params.get('lod1')) || quality.treeLod?.[1] || 45);
  const usedSpecies = [...new Set(list.map((t) => t.species))];

  api.ready = generateAll(usedSpecies, VARIANTS_PER_SPECIES).then(async ({ results, ms, workers }) => {
    // ---------------------------------------------------------------- materiallar va batchlar
    const bySpecies = {};
    for (const r of results) (bySpecies[r.speciesId] ??= []).push(r);
    for (const id of usedSpecies) bySpecies[id].sort((a, b) => a.seed - b.seed);

    const barkMats = {};
    const leafMats = {};
    const barkGroups = {}; // bark kind → [variant results]
    const leafGroups = {}; // leaf kind → [variant results]
    for (const id of usedSpecies) {
      const sp = SPECIES[id];
      (barkGroups[sp.bark] ??= []).push(...bySpecies[id]);
      (leafGroups[`${sp.leaves}`] ??= []).push(...bySpecies[id]);
      barkMats[sp.bark] ??= barkMaterial(sp.bark, (quality.rank ?? 0) >= 2);
      leafMats[sp.leaves] ??= leafMaterial(sp.leaves, sp.leafTint, (quality.rank ?? 0) >= 2);
    }

    const instancesPerSpecies = {};
    for (const t of list) instancesPerSpecies[t.species] = (instancesPerSpecies[t.species] || 0) + 1;

    const variantGeo = new Map(); // result → {bark:[id0,id1], leaf:[id0,id1], barkMesh, leafMesh}
    const batches = [];
    function makeBatch(material, results, pick) {
      let verts = 0;
      let idx = 0;
      let inst = 0;
      const geos = results.map((r) => {
        const [g0, g1] = pick(r);
        verts += g0.attributes.position.count + g1.attributes.position.count;
        idx += g0.index.count + g1.index.count;
        return [g0, g1];
      });
      // sig'im: guruhdagi turlarning BARCHA instansiyalari (variantlar tasodifiy taqsimlanadi)
      for (const id of new Set(results.map((r) => r.speciesId))) inst += instancesPerSpecies[id] || 0;
      inst += 4;
      const mesh = new THREE.BatchedMesh(inst, verts, idx, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.perObjectFrustumCulled = true;
      mesh.sortObjects = false;
      const ids = geos.map(([g0, g1]) => [mesh.addGeometry(g0), mesh.addGeometry(g1)]);
      scene.add(mesh);
      batches.push(mesh);
      return { mesh, ids };
    }

    for (const [kind, results] of Object.entries(barkGroups)) {
      const { mesh, ids } = makeBatch(barkMats[kind], results, (r) => [geometry(r.branches), geometry(r.branches, r.branches.idx1)]);
      results.forEach((r, i) => variantGeo.set(r, { ...(variantGeo.get(r) || {}), bark: ids[i], barkMesh: mesh }));
    }
    for (const [kind, results] of Object.entries(leafGroups)) {
      const { mesh, ids } = makeBatch(leafMats[kind], results, (r) => [geometry(r.leaves), geometry(r.leaves1)]);
      results.forEach((r, i) => variantGeo.set(r, { ...(variantGeo.get(r) || {}), leaf: ids[i], leafMesh: mesh }));
    }

    // ---------------------------------------------------------------- impostorlar (yuklanishda chiziladi)
    // Atlas teksturalar yuklangandan KEYIN chiziladi (aks holda barglar bo'sh/qora chiqardi)
    await Promise.all(texPromises);
    const allVariants = usedSpecies.flatMap((id) => bySpecies[id]);
    const variantIndex = new Map(allVariants.map((r, i) => [r, i]));
    shared.uWind.value = 0;
    shared.uTrans.value = 0;
    const tBake = performance.now();
    const atlas = bakeImpostors(
      renderer,
      allVariants.map((r) => {
        const sp = SPECIES[r.speciesId];
        return { meshes: [new THREE.Mesh(geometry(r.branches), barkMats[sp.bark]), new THREE.Mesh(geometry(r.leaves), leafMats[sp.leaves])] };
      }),
      { tile: (quality.rank ?? 0) >= 2 ? 224 : 112 },
    );
    const bakeMs = Math.round(performance.now() - tBake);
    shared.uWind.value = 1;
    const impostors = createImpostorMesh(atlas, list.length);
    scene.add(impostors);
    const aTile = impostors.geometry.attributes.aTile;
    const aYaw = impostors.geometry.attributes.aYaw;

    // ---------------------------------------------------------------- instansiyalar
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const UP = new THREE.Vector3(0, 1, 0);
    const trees = [];
    const lastVariant = {};
    let seed = 12345;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const t of list) {
      const sp = SPECIES[t.species];
      const variants = bySpecies[t.species];
      // qo'shni daraxtlar bir xil variant bo'lmasin
      let vi = Math.floor(rnd() * variants.length);
      if (vi === lastVariant[t.species]) vi = (vi + 1) % variants.length;
      lastVariant[t.species] = vi;
      const r = variants[vi];
      const vg = variantGeo.get(r);
      const h = (sp.height[0] + rnd() * (sp.height[1] - sp.height[0])) * (t.scale || 1);
      const yaw = rnd() * Math.PI * 2;
      q.setFromAxisAngle(UP, yaw);
      const sx = h * (0.92 + rnd() * 0.16);
      m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(sx, h, sx * (0.92 + rnd() * 0.16)));
      const bi = vg.barkMesh.addInstance(vg.bark[0]);
      vg.barkMesh.setMatrixAt(bi, m4);
      const li = vg.leafMesh.addInstance(vg.leaf[0]);
      vg.leafMesh.setMatrixAt(li, m4);
      trees.push({ x: t.x, y: t.y, z: t.z, vg, bi, li, lod: 0, yaw, h, vi: variantIndex.get(r), S: atlas.sizes[variantIndex.get(r)] });
      if (sp.trunkRadius > 0) physics.addCylinder({ x: t.x, y: t.y + 1.5, z: t.z }, sp.trunkRadius * (h / 15) ** 0.5, 1.5);
    }

    // ---------------------------------------------------------------- LOD
    let lodTimer = 0;
    const camPos = new THREE.Vector3();
    const im = new THREE.Matrix4();
    const iq = new THREE.Quaternion();
    const iv = new THREE.Vector3();
    const is = new THREE.Vector3();
    function updateLod(camera) {
      camPos.setFromMatrixPosition(camera.matrixWorld);
      let n = 0;
      for (const t of trees) {
        const dd = Math.hypot(t.x - camPos.x, t.z - camPos.z);
        if (dd >= LOD1_DIST) {
          // impostor: bo'y × kvadrat o'lchami, burilish shaderda
          im.compose(iv.set(t.x, t.y, t.z), iq, is.setScalar(t.h * t.S));
          impostors.setMatrixAt(n, im);
          aTile.array[n] = t.vi;
          aYaw.array[n] = t.yaw;
          n++;
        }
      }
      impostors.count = n;
      impostors.instanceMatrix.needsUpdate = true;
      aTile.needsUpdate = true;
      aYaw.needsUpdate = true;
      for (const t of trees) {
        const d = Math.hypot(t.x - camPos.x, t.z - camPos.z);
        const lod = d < LOD0_DIST ? 0 : d < LOD1_DIST ? 1 : 2;
        if (lod === t.lod) continue;
        t.lod = lod;
        const vis = lod < 2;
        t.vg.barkMesh.setVisibleAt(t.bi, vis);
        t.vg.leafMesh.setVisibleAt(t.li, vis);
        if (vis) {
          t.vg.barkMesh.setGeometryIdAt(t.bi, t.vg.bark[lod]);
          t.vg.leafMesh.setGeometryIdAt(t.li, t.vg.leaf[lod]);
        }
      }
    }

    const sunView = new THREE.Vector3();
    api.update = (dt, camera, tod) => {
      shared.uTime.value += dt;
      if ((lodTimer -= dt) <= 0) {
        lodTimer = 0.25;
        updateLod(camera);
      }
      if (tod) {
        sunView.copy(tod.state.sunDir).transformDirection(camera.matrixWorldInverse);
        shared.uSunDirView.value.copy(sunView);
        shared.uSunColor.value.copy(tod.state.sunColor);
        shared.uTrans.value = Math.max(0, tod.state.sunIntensity) * 0.1;
        // impostor yorug'ligi: pishirilgan (kunduzgi) yorug'likka nisbatan
        const f = (tod.state.hemiIntensity * 0.45 + tod.state.sunIntensity * 0.3) / (1.9 * 0.45 + 2.4 * 0.3);
        impostors.material.uniforms.uLight.value.copy(tod.state.hemiSky).lerp(new THREE.Color(1, 1, 1), 0.6).multiplyScalar(Math.min(1.1, f));
      }
    };
    const perSpecies = usedSpecies.map((id) => {
      const rs = bySpecies[id];
      const avg = (f) => Math.round(rs.reduce((s, r) => s + f(r), 0) / rs.length / 3);
      return `${id} ${avg((r) => r.branches.idx.length + r.leaves.idx.length)}/${avg((r) => r.branches.idx1.length + r.leaves1.idx.length)}`;
    });
    console.info(`[daraxtlar] LOD0/LOD1 uchburchak: ${perSpecies.join(', ')}`);
    console.info(`[daraxtlar] impostor atlas ${atlas.cols}×${atlas.rows} katak, ${bakeMs} ms`);
    api.stats = { bakeMs, variants: results.length, workers, ms: Math.round(ms), trees: trees.length, batches: batches.length, tris0: Math.round(results.reduce((s, r) => s + (r.branches.idx.length + r.leaves.idx.length) / 3, 0) / results.length) };
    console.info(`[daraxtlar] ${results.length} variant ${Math.round(ms)} ms (${workers} worker), ${trees.length} daraxt, ${batches.length} batch, LOD0 o'rtacha ${api.stats.tris0} uchburchak`);
    return api;
  });

  return api;
}
