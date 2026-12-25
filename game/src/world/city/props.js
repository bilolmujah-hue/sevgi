import { keyin } from '../../core/navbat.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRng } from './rng.js';
import { loadPbr, applyPbr } from './pbr.js';
import { FONAR_Y, joyla, fonar, skameyka, tuvak, panjara, toSiq, devorFonari, granitTex, butaTex } from './jihoz.js';
import { CURB_H } from './layout.js';

// Ko'cha jihozlari (hammasi InstancedMesh: har tur 1–3 draw call):
//  chiroq ustunlari (+ tunda yorug'lik dog'i), chinorlar, skameykalar, urnalar, aviatsiya chiroqlari.


export function createProps(physics, glowTex) {
  const lamps = []; // [x, y, z, yaw, double]
  const trees = []; // {x, y, z, scale, species}
  const benches = []; // [x, y, z, yaw]
  const bins = []; // [x, y, z, yaw]
  const planters = []; // [x, y, z, yaw]
  const hedges = []; // [x, y, z, yaw, bo'laklar soni (1.6 m)]
  const grates = []; // chinor tagidagi panjara
  const wallLamps = []; // [x, y, z, yaw]
  const barriers = []; // [x, y, z, yaw]
  const beacons = []; // [x, y, z] — minora tepasidagi qizil chiroqlar
  const rng = createRng(77);

  const api = {
    lamp: (x, z, yaw, y = CURB_H, double = false) => lamps.push([x, y, z, yaw, double]),
    // Daraxtlar endi world/trees (ez-tree) tizimida chiziladi: bu yerda faqat joy va tur yig'iladi
    tree: (x, z, s = 1, y = CURB_H, species = 'chinor') => trees.push({ x, y, z, scale: s * rng.range(0.9, 1.1), species }),
    bench: (x, z, yaw, y = CURB_H) => benches.push([x, y, z, yaw]),
    bin: (x, z, y = CURB_H, yaw = 0) => bins.push([x, y, z, yaw]),
    planter: (x, z, yaw = 0, y = CURB_H) => planters.push([x, y, z, yaw]),
    hedge: (x, z, yaw, n, y = CURB_H) => hedges.push([x, y, z, yaw, n]),
    grate: (x, z, y = CURB_H) => grates.push([x, y, z, 0]),
    wallLamp: (x, y, z, yaw) => wallLamps.push([x, y, z, yaw]),
    lamps,
    barrier: (x, z, yaw = 0, y = 0) => barriers.push([x, y, z, yaw]),
    beacon: (x, y, z) => beacons.push([x, y, z]),
    /** Shu doira ichidagi jihozlarni olib tashlash (masalan avtobus bekati joyi) */
    clearAround(x, z, r) {
      const far = (px, pz) => (px - x) ** 2 + (pz - z) ** 2 > r * r;
      for (let i = hedges.length - 1; i >= 0; i--) {
        const [hx, , hz, , n] = hedges[i]; // uzun to'siq: yarmi ham hisobga olinadi
        if ((hx - x) ** 2 + (hz - z) ** 2 < (r + n * 0.8) ** 2) hedges.splice(i, 1);
      }
      for (const list of [lamps, benches, bins, planters, barriers]) {
        for (let i = list.length - 1; i >= 0; i--) if (!far(list[i][0], list[i][2])) list.splice(i, 1);
      }
      for (let i = trees.length - 1; i >= 0; i--) if (!far(trees[i].x, trees[i].z)) trees.splice(i, 1);
    },
    build,
    update: () => {},
    benches,
    planters,
    trees,
  };

  function build(scene, quality) {
    const o = new THREE.Object3D();
    const meshes = [];
    const put = (im, i) => {
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    };
    const add = (im, cast = true) => {
      im.castShadow = cast;
      im.receiveShadow = true;
      im.frustumCulled = false; // butun shahar bo'ylab: bounding sphere hisoblanmagan
      scene.add(im);
      meshes.push(im);
      return im;
    };

    // ---------------- chiroqlar (A5 25: klassik cho'yan fonar, jihoz.js)
    const metal = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.7, roughness: 0.45 });
    const jm = {
      temir: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.48 }),
      yogoch: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
      granit: new THREE.MeshStandardMaterial({ vertexColors: true, map: granitTex(), roughness: 0.7 }),
      barg: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }),
      buta: new THREE.MeshStandardMaterial({ vertexColors: true, map: butaTex(), roughness: 0.85 }),
      oyna: new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffb765', emissiveIntensity: 0, roughness: 0.12, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
      chiroq: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.62) }),
    };
    // Yorug'lik dog'i: yerga yotgan additive quad (real yorug'lik manbai emas: mobil uchun arzon)
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color(1, 0.72, 0.42),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const pools = add(new THREE.InstancedMesh(poolGeo, poolMat, lamps.length), false);
    pools.renderOrder = 1;
    // Ho'l asfaltdagi aks izlari: har chiroq ostidan KAMERA tomon cho'zilgan yorug' iz.
    // Burilish vertex shader'da (cameraPosition bo'yicha) hisoblanadi: CPU'ga yuk yo'q.
    const streakMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uIntensity: { value: 0 }, uColor: { value: new THREE.Color(1, 0.7, 0.4) } }]),
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying float vT;
        varying float vX;
        varying float vFade;
        void main() {
          vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec2 d = cameraPosition.xz - c.xz;
          float L = length(d);
          d /= max(L, 0.001);
          vec2 sd = vec2(d.y, -d.x);
          float t = position.y + 0.5;
          float len = clamp(L * 0.55, 2.0, 16.0);
          vec3 wp = vec3(c.x + sd.x * position.x * 1.3 + d.x * t * len, c.y + 0.01, c.z + sd.y * position.x * 1.3 + d.y * t * len);
          vT = t;
          vX = position.x * 2.0;
          vFade = smoothstep(110.0, 35.0, L) * smoothstep(4.0, 12.0, L); // juda yaqinda ham o'chadi
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform float uIntensity;
        uniform vec3 uColor;
        varying float vT;
        varying float vX;
        varying float vFade;
        void main() {
          float a = pow(1.0 - vT, 1.6) * (1.0 - vX * vX) * vFade;
          gl_FragColor = vec4(uColor * uIntensity * a, 1.0);
          #include <fog_fragment>
        }`,
    });
    const streaks = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), streakMat, lamps.length), false);
    streaks.renderOrder = 1;
    // Chiroq atrofidagi gal (havodagi tuman ichida porlash): hammasi bitta Points
    const halos = [];

    lamps.forEach(([x, y, z], i) => {
      o.position.set(x, y + 0.02, z);
      o.rotation.set(0, 0, 0);
      o.scale.set(8, 1, 8);
      put(pools, i);
      o.scale.set(1, 1, 1);
      put(streaks, i);
      halos.push(new THREE.Vector3(x, y + FONAR_Y, z));
      physics.addCylinder({ x, y: y + 1.6, z }, 0.14, 1.6);
    });
    const haloGeo = new THREE.BufferGeometry().setFromPoints(halos);
    const haloPts = new THREE.Points(
      haloGeo,
      new THREE.PointsMaterial({ map: glowTex, color: new THREE.Color(1, 0.72, 0.42), size: 1.7, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    haloPts.frustumCulled = false;
    haloPts.renderOrder = 3;
    scene.add(haloPts);

    // ---------------- skameykalar
    for (const [x, y, z, yaw] of benches) physics.addBox({ x, y: y + 0.4, z }, { x: 0.86, y: 0.4, z: 0.3 }, yaw);

    // ---------------- urnalar
    const binMesh = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 8), metal, bins.length));
    bins.forEach(([x, y, z], i) => {
      o.position.set(x, y + 0.375, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      put(binMesh, i);
    });
    for (const [x, y, z, yaw] of planters) physics.addBox({ x, y: y + 0.35, z }, { x: 0.32, y: 0.4, z: 0.32 }, yaw);
    for (const [x, y, z, yaw, n] of hedges) physics.addBox({ x, y: y + 0.28, z }, { x: 0.8 * n, y: 0.28, z: 0.22 }, yaw);
    for (const [x, y, z, yaw] of barriers) physics.addBox({ x, y: y + 0.55, z }, { x: 0.78, y: 0.55, z: 0.22 }, yaw);

    // ---------------- haqiqiy modellar (Poly Haven, CC0): fonda yuklanadi, tayyor bo'lgach
    // protsedural qutilar o'rnini egallaydi. Har model qismi = bitta InstancedMesh.
    const mat4 = (x, y, z, yaw, sx, sy = sx, sz = sx) => {
      o.position.set(x, y, z);
      o.rotation.set(0, yaw, 0);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      return o.matrix.clone();
    };
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // BatchedMesh: har nusxa alohida frustum culling qilinadi (InstancedMesh butun shaharni chizardi:
    // ~2M uchburchak) va kameradan uzoqdagilari yashiriladi; har material uchun bitta draw call.
    const _p = new THREE.Vector3();
    const swap = (file, matrices, hide, maxDist, cast = true) => {
      if (!matrices.length) return;
      keyin(() => loader.loadAsync('models/props/' + file + '.glb'))
        .then((gltf) => {
          gltf.scene.updateMatrixWorld(true);
          const pos = matrices.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
          gltf.scene.traverse((m) => {
            if (!m.isMesh) return;
            const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
            m.material.envMapIntensity = 1;
            const nv = geo.attributes.position.count;
            const ni = geo.index ? geo.index.count : nv;
            const bm = new THREE.BatchedMesh(matrices.length, nv, ni, m.material);
            const gid = bm.addGeometry(geo);
            matrices.forEach((mm) => bm.setMatrixAt(bm.addInstance(gid), mm));
            bm.castShadow = cast;
            bm.receiveShadow = true;
            bm.perObjectFrustumCulled = true;
            // masofa bo'yicha yashirish (0.25 s da bir marta), keyin BatchedMesh o'z culling'ini qiladi
            let last = -1;
            const orig = bm.onBeforeRender.bind(bm);
            bm.onBeforeRender = (renderer, scene, camera, ...rest) => {
              const now = performance.now();
              if (now - last > 250 && camera.isPerspectiveCamera) {
                last = now;
                _p.copy(camera.position);
                const d2 = maxDist * maxDist;
                for (let i = 0; i < pos.length; i++) bm.setVisibleAt(i, pos[i].distanceToSquared(_p) < d2);
              }
              return orig(renderer, scene, camera, ...rest);
            };
            scene.add(bm);
            meshes.push(bm);
          });
          for (const x of hide) x.visible = false;
        })
        .catch((e) => console.warn('[jihozlar] ' + file + ' yuklanmadi', e));
    };
    const far = (quality?.rank ?? 1) >= 2 ? 1 : 0.7; // telefonda yaqinroq
    const J = (list, k = 1) => list.map(([x, y, z, yaw]) => mat4(x, y, z, yaw, k));
    meshes.push(
      ...joyla(scene, fonar(), jm, J(lamps), 190 * far, { soyasiz: ['oyna', 'chiroq'] }),
      ...joyla(scene, skameyka(), jm, J(benches), 85 * far),
      ...joyla(scene, tuvak(), jm, J(planters, 1.15), 80 * far),
      ...joyla(scene, panjara(), jm, J(grates), 45 * far, { cast: false }),
      ...joyla(scene, toSiq(), jm, hedges.flatMap(([x, y, z, yaw, n]) => Array.from({ length: n }, (_, i) => { const t = (i - (n - 1) / 2) * 1.6; return mat4(x + Math.cos(yaw) * t, y, z - Math.sin(yaw) * t, yaw + (i % 2 ? Math.PI : 0), 1); })), 75 * far, { cast: false }),
      ...joyla(scene, devorFonari(), jm, J(wallLamps), 110 * far, { cast: false }),
    );
    // barg va gul: normal hajmdan olingan, orqa yuzada ag'darilmasin (aks holda yarmi qorayadi)
    jm.barg.onBeforeCompile = (sh) => (sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'));
    jm.barg.customProgramCacheKey = () => 'jihoz-barg-1';
    keyin(() => loadPbr('kitchen_wood', quality)).then((set) => {
      applyPbr(jm.yogoch, set, { repeat: 1 });
      jm.yogoch.color.setRGB(1.75, 1.95, 1.7);
    });
    swap('metal_trash_can', bins.map(([x, y, z, yaw]) => mat4(x, y, z, yaw, 0.6)), [binMesh], 70 * far);
    swap('concrete_road_barrier_02', barriers.map(([x, y, z, yaw]) => mat4(x, y, z, yaw, 1)), [], 120 * far);
    // ustunlar: metall PBR
    keyin(() => loadPbr('metal_plate', quality)).then((set) => applyPbr(metal, { ...set, metal: true }, { repeat: 1, color: '#3a3f47' }));

    // ---------------- aviatsiya chiroqlari (qizil, lipillaydi)
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.2), fog: false });
    const beaconMesh = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.6, 6, 4), beaconMat, Math.max(1, beacons.length)), false);
    beacons.forEach(([x, y, z], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      put(beaconMesh, i);
    });
    beaconMesh.count = beacons.length;

    for (const m of meshes) if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true;

    api.update = (night, t) => {
      jm.chiroq.color.setRGB(1, 0.72, 0.4).multiplyScalar(0.7 + night * 9);
      jm.oyna.emissiveIntensity = night * 1.5;
      jm.oyna.opacity = 0.24 + night * 0.25;
      poolMat.opacity = night * 0.12;
      pools.visible = night > 0.02;
      streakMat.uniforms.uIntensity.value = 0;
      streaks.visible = false; // aks endi holYer.js da
      haloPts.material.opacity = night * 0.5;
      haloPts.visible = night > 0.02;
      beaconMesh.visible = t % 1.6 < 0.6;
    };

    return { lampCount: lamps.length, treeCount: trees.length };
  }

  return api;
}
