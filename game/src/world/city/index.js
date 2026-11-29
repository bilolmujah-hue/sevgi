import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Buckets, box, facadeBox, wallQuad } from './geometry.js';
import { makeGroundTextures, makeFacadeTextures, makeShopfrontTextures, makeGlowTexture, setMaxAnisotropy } from './textures.js';
import { buildBlocks as planBlocks, SPAWN, EXTENT } from './layout.js';
import { buildBlocks } from './blocks.js';
import { buildRoads, makeRoadMaterials } from './roads.js';
import { createSignSystem } from './signs.js';
import { createProps } from './props.js';
import { createRng } from './rng.js';

// Toshkent Siti: shaharni yig'adi va har kadr tun/kun bo'yicha yorug'liklarni yangilaydi.

export function createCity(scene, { physics, renderer, quality, tod }) {
  const t0 = performance.now();
  setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

  const tex = makeGroundTextures();
  const glow = makeGlowTexture();
  const buckets = new Buckets();
  const signs = createSignSystem();
  const props = createProps(physics, glow);
  const leds = [];

  const blocks = planBlocks();
  buildRoads({ buckets, physics, props });
  buildBlocks(blocks, { buckets, physics, props, signs, leds });
  buildSkyline(buckets);

  // ---------------------------------------------------------------- materiallar
  const fac = {
    glass: makeFacadeTextures('glass', 1),
    stone: makeFacadeTextures('stone', 2),
    office: makeFacadeTextures('office', 3),
    panel: makeFacadeTextures('panel', 4),
    brick: makeFacadeTextures('brick', 5),
  };
  const shop = makeShopfrontTextures();
  const windowMats = [];
  const glassMat = (tint) => {
    const m = new THREE.MeshStandardMaterial({
      color: tint,
      map: fac.glass.map,
      emissiveMap: fac.glass.emissiveMap,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      metalness: 0.85,
      roughness: 0.14,
      envMapIntensity: 1.5,
    });
    windowMats.push(m);
    return m;
  };
  const wallMat = (f, color = '#ffffff') => {
    const m = new THREE.MeshStandardMaterial({ color, map: f.map, emissiveMap: f.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.82 });
    windowMats.push(m);
    return m;
  };
  const shopMat = new THREE.MeshStandardMaterial({ map: shop.map, emissiveMap: shop.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.2 });
  const lightStripMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const road = makeRoadMaterials(tex);
  const skylineMat = new THREE.MeshStandardMaterial({ color: '#8a90a0', map: fac.office.map, emissiveMap: fac.office.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 });
  windowMats.push(skylineMat);

  const materials = {
    glassBlue: glassMat('#8fb4d8'),
    glassTeal: glassMat('#7fd0cc'),
    glassGold: glassMat('#e0c48a'),
    stone: wallMat(fac.stone),
    office: wallMat(fac.office),
    panel: wallMat(fac.panel),
    brick: wallMat(fac.brick),
    shop: shopMat,
    roof: new THREE.MeshStandardMaterial({ map: tex.roof, roughness: 0.9 }),
    trim: new THREE.MeshStandardMaterial({ color: '#b9b3a8', roughness: 0.7 }),
    awning: new THREE.MeshStandardMaterial({ color: '#2f343c', roughness: 0.5, metalness: 0.5 }),
    sidewalk: new THREE.MeshStandardMaterial({ map: tex.sidewalk, roughness: 0.85 }),
    path: new THREE.MeshStandardMaterial({ map: tex.sidewalk, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }),
    grass: new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 1 }),
    curb: new THREE.MeshStandardMaterial({ color: '#9a968e', roughness: 0.8 }),
    water: new THREE.MeshStandardMaterial({ color: '#1d5f7a', roughness: 0.04, metalness: 0.5, envMapIntensity: 1.6 }),
    lightStrip: lightStripMat,
    skyline: skylineMat,
    ...road,
  };

  const meshes = buckets.build(materials, {
    castShadow: { asphalt: false, marking: false, markingYellow: false, sidewalk: false, grass: false, path: false, lightStrip: false, skyline: false, water: false },
  });
  meshes.forEach((m) => scene.add(m));

  signs.build(mergeGeometries).forEach((m) => scene.add(m));
  const propInfo = props.build(scene);
  const ledMesh = buildLeds(leds);
  if (ledMesh) scene.add(ledMesh);

  const buildMs = Math.round(performance.now() - t0);
  console.info(`[shahar] ${buildMs} ms, ${meshes.length} mesh, ${propInfo.lampCount} chiroq, ${propInfo.treeCount} daraxt`);

  // ---------------------------------------------------------------- yangilash
  function update(dt, t) {
    const s = tod.state;
    const night = s.night;
    // Derazalar shomda asta yonadi
    const win = Math.min(1, night * 1.15 + s.dusk * 0.25);
    for (const m of windowMats) m.emissiveIntensity = 0.03 + win * 0.8;
    shopMat.emissiveIntensity = 0.2 + win * 0.45;
    lightStripMat.color.setScalar(0.25 + night * 1.4);
    // Kechqurun asfalt biroz ho'l ko'rinadi (aks beradi)
    const wet = 0.1 + night * 0.65;
    road.asphalt.roughness = 1.0 - wet * 0.55;
    signs.update(night, wet, t);
    props.update(night, t);
    if (ledMesh) {
      ledMesh.material.uniforms.uTime.value = t;
      ledMesh.material.uniforms.uIntensity.value = 0.6 + night * 0.9;
    }
  }

  return { update, spawn: SPAWN, blocks, buildMs, glow, benches: props.benches };
}

// ---------------------------------------------------------------- uzoqdagi shahar

function buildSkyline(buckets) {
  const rng = createRng(909);
  for (let i = 0; i < 170; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(EXTENT + 60, 720);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const w = rng.range(18, 40);
    const d = rng.range(18, 40);
    const h = rng.chance(0.15) ? rng.range(70, 140) : rng.range(18, 60);
    buckets.add('skyline', facadeBox(x, 0, z, w, h, d, { floorH: 3.6, bayW: 3.4, ox: rng.int(0, 7), oy: rng.int(0, 7) }), x, z);
    buckets.add('skyline', box(x, h, z, w, 0.5, d), x, z);
  }
  // Toshkent teleminorasi silueti (shimoli-g'arbda, uzoqda) — shahar ramzi
  const tx = -420;
  const tz = 640;
  buckets.add('trim', new THREE.CylinderGeometry(2.5, 11, 220, 12).translate(tx, 110, tz), tx, tz);
  buckets.add('trim', new THREE.SphereGeometry(13, 16, 10).translate(tx, 105, tz), tx, tz);
  buckets.add('trim', new THREE.CylinderGeometry(9, 9, 10, 16).translate(tx, 150, tz), tx, tz);
  buckets.add('trim', new THREE.CylinderGeometry(0.8, 1.8, 90, 8).translate(tx, 265, tz), tx, tz);
}

// ---------------------------------------------------------------- LED ekran

function buildLeds(list) {
  if (!list.length) return null;
  const geos = list.map((l) => wallQuad(l.x, l.y, l.z, l.w, l.h, l.nx, l.nz));
  const geo = mergeGeometries(geos, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uIntensity: { value: 1 } }]),
    fog: true,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uIntensity;
      varying vec2 vUv;
      vec3 pal(float t) { return 0.5 + 0.5 * cos(6.2831 * (t + vec3(0.0, 0.33, 0.67))); }
      void main() {
        // Reklama ekrani: rangli to'lqinlar + yuguruvchi chiziqlar + piksel to'ri
        vec2 uv = vUv;
        float scene = floor(mod(uTime / 6.0, 3.0));
        vec3 c;
        if (scene < 1.0) c = pal(uv.x * 0.6 + uTime * 0.12) * (0.6 + 0.4 * sin(uv.y * 12.0 + uTime * 3.0));
        else if (scene < 2.0) c = mix(vec3(1.0, 0.25, 0.55), vec3(0.1, 0.8, 1.0), smoothstep(0.3, 0.7, fract(uv.x * 2.0 - uTime * 0.4)));
        else c = vec3(1.0, 0.65, 0.2) * (0.4 + 0.6 * step(0.5, fract(uv.y * 6.0 + uTime * 0.8)));
        vec2 px = fract(uv * vec2(180.0, 60.0));
        c *= 0.55 + 0.45 * step(0.18, px.x) * step(0.18, px.y);
        float edge = step(0.015, uv.x) * step(uv.x, 0.985) * step(0.04, uv.y) * step(uv.y, 0.96);
        gl_FragColor = vec4(c * uIntensity * edge, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'led';
  return m;
}

