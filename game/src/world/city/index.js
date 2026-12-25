import { detal } from '../../core/detal.js';
import { keyin, kechTex } from '../../core/navbat.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Buckets, box, facadeBox, wallQuad } from './geometry.js';
import { makeGroundTextures, makeFacadeTextures, makeShopfrontTextures, makeGlowTexture, setMaxAnisotropy, FACADES } from './textures.js';
import { loadPbr, applyPbr, setPbrAnisotropy } from './pbr.js';
import { upgradeFacade, upgradeShopfront } from './facade.js';
import { buildBlocks as planBlocks, SPAWN, EXTENT } from './layout.js';
import { buildBlocks } from './blocks.js';
import { buildRoads, makeRoadMaterials } from './roads.js';
import { createSignSystem } from './signs.js';
import { createProps } from './props.js';
import { createHolYer } from './holYer.js';
import { createBinolar } from './binolarQur.js';
import { ornamentTex } from './jihoz.js';
import { createRng } from './rng.js';
import { createTrees } from '../trees/index.js';
import { createGroundCover } from '../trees/ground.js';
import { BUS_STOPS, BUS_STOP_Z } from '../traffic/lanes.js';
import { CURB_H } from './layout.js';

// Toshkent Siti: shaharni yig'adi va har kadr tun/kun bo'yicha yorug'liklarni yangilaydi.

function groundTex(name, srgb = true) {
  const t = kechTex(`textures/ground/${name}.webp`);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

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
  const vitrinalar = []; // yorug' vitrina markazlari (tungi aks uchun)
  const kafeJoy = []; // A5 24 kafe fasadlari
  const grassRegions = [];
  const flowerBeds = [];
  const uylar = []; // turar joy uylari (uch xil fasad)
  const doors = []; // ichkarisi bor binolarning eshiklari (interiors)
  buildRoads({ buckets, physics, props, grassRegions });
  buildBlocks(blocks, { buckets, physics, props, signs, leds, grassRegions, flowerBeds, doors, vitrinalar, kafeJoy, uylar });
  buildSkyline(buckets);
  buildBusStops(buckets, physics, props);
  // spawn va eshiklar oldida jihoz bo'lmasin (o'yinchi ichida paydo bo'lmasin, kirish to'silmasin)
  props.clearAround(SPAWN.x, SPAWN.z, 2.5);
  for (const d of doors) props.clearAround(d.x, d.z, 2.5);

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
    glassGold: glassMat('#a9b4bc'),
    stone: wallMat(fac.stone),
    office: wallMat(fac.office),
    // uch xil turar joy uyi: krem suvoq (51), g'isht, zamonaviy oq
    panel: wallMat(fac.panel, '#f3dfbd'),
    panelSky: wallMat(fac.panel, '#c78a6b'),
    panelPearl: wallMat(fac.panel, '#eef0ee'),
    brick: wallMat(fac.brick),
    shop: shopMat,
    roof: new THREE.MeshStandardMaterial({ map: tex.roof, roughness: 0.9 }),
    trim: new THREE.MeshStandardMaterial({ color: '#b9b3a8', roughness: 0.7 }),
    ornament: new THREE.MeshStandardMaterial({ map: ornamentTex(), roughness: 0.8 }),
    konditsioner: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    awning: new THREE.MeshStandardMaterial({ color: '#2f343c', roughness: 0.5, metalness: 0.5 }),
    sidewalk: new THREE.MeshStandardMaterial({ map: tex.sidewalk, roughness: 0.85 }),
    // Yer: CC0 teksturalar (ambientCG): o't, shag'al yo'lak, daraxt tagida tuproq
    path: new THREE.MeshStandardMaterial({ map: groundTex('gravel_color'), normalMap: groundTex('gravel_normal', false), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
    grass: new THREE.MeshStandardMaterial({ map: groundTex('grass_color'), normalMap: groundTex('grass_normal', false), roughness: 1, color: '#c8d8b0' }),
    soil: new THREE.MeshStandardMaterial({ map: groundTex('soil_color'), normalMap: groundTex('soil_normal', false), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }),
    curb: new THREE.MeshStandardMaterial({ color: '#9a968e', roughness: 0.8 }),
    water: new THREE.MeshStandardMaterial({ color: '#1d5f7a', roughness: 0.04, metalness: 0.5, envMapIntensity: 1.6 }),
    lightStrip: lightStripMat,
    shelterGlass: new THREE.MeshStandardMaterial({ color: '#9fc4d8', metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.35, depthWrite: false }),
    shelterSign: new THREE.MeshBasicMaterial({ color: '#2f8a4a' }),
    doorLight: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.2) }),
    skyline: skylineMat,
    ...road,
  };

  // ---------------------------------------------------------------- fotosurat PBR (fonda yuklanadi)
  // Kodda chizilgan teksturalar o'rniga Poly Haven (CC0) albedo + normal + ARM. Fasadlarda derazalar
  // naqshi eski teksturadan, devor esa PBR'dan (facade.js: chuqur derazalar, tokchalar).
  setPbrAnisotropy(renderer.capabilities.getMaxAnisotropy());
  // Past rejimda faqat telefonda eski tekis fasad qoladi: kompyuterda chuqur derazalar hamma darajada
  const usePbrFacade = quality.rank >= 1 || !matchMedia('(pointer: coarse)').matches;
  const FACADE_PBR = {
    stone: ['white_plaster_02', { tint: '#e9e1d3', texMeters: 2.6, contrast: 0.35, rom: '#e9e6df' }],
    office: ['concrete_tile_facade', { tint: '#c9ced3', texMeters: 3.4, contrast: 0.7 }],
    panelSky: ['a5/gisht', { tint: '#ffffff', texMeters: 0.96, rom: '#f3efe6', winW: 0.5, winH: 0.58 }],
    panelPearl: ['white_plaster_02', { tint: '#eceeeb', texMeters: 3.1, contrast: 0.22, rom: '#24292d', winW: 0.66, winH: 0.62 }],
    panel: ['white_plaster_02', { tint: '#ffdca0', texMeters: 3.0, contrast: 0.3, rom: '#efede8' }],
    brick: ['a5/gisht', { tint: '#ffffff', texMeters: 0.96, rom: '#1d1f22' }],
  };
  if (usePbrFacade) {
    keyin(() => loadPbr('a5/gisht', quality)).then((gisht) => upgradeShopfront(materials.shop, { gisht }));
    for (const [key, [tex, opts]] of Object.entries(FACADE_PBR)) {
      const f = FACADES[key] || FACADES.panel;
      keyin(() => loadPbr(tex, quality)).then((set) => (materials[key].color.set('#ffffff'), upgradeFacade)(materials[key], set, { winW: f.winW, winH: f.winH, ...opts }));
    }
  }
  // Yer va mayda qismlar (uvScale: trotuar 4 m, asfalt 7 m, bordyur 2 m, tom 6 m)
  keyin(() => loadPbr('a5/plitka', quality)).then((s) => {
    applyPbr(materials.sidewalk, s, { repeat: 4 / 1.6, color: '#a9a8a8' });
    if (quality.rank >= 2) detal(materials.sidewalk, { tur: 'tosh', k: 9, kuch: 0.35, rang: 0.22 });
  });
  keyin(() => loadPbr('a5/asfalt', quality)).then((s) => {
    applyPbr(materials.asphalt, s, { repeat: 7 / 2.4 });
    if (quality.rank >= 2) detal(materials.asphalt, { tur: 'tosh', k: 11, kuch: 0.45, rang: 0.28 });
  });
  keyin(() => loadPbr('white_plaster_02', quality)).then((s) => {
    applyPbr(materials.curb, s, { repeat: 2 / 2.5, color: '#a5a29b', yorug: 2.4 });
    applyPbr(materials.roof, s, { repeat: 6 / 3, color: '#8b8a88', yorug: 1.8 });
    applyPbr(materials.trim, s, { repeat: 0.5, color: '#d8cbb4', yorug: 3 });
  });
  const binolar = createBinolar(scene, { quality, kafeJoy });
  const holYer = createHolYer(quality);
  holYer.manba(props.lamps.map(([x, y, z]) => [x, y + 3.32, z]), vitrinalar);
  holYer.qoll(materials.sidewalk, 1);
  holYer.qoll(materials.asphalt, 0.85);

  const meshes = buckets.build(materials, {
    castShadow: { shelterGlass: false, shelterSign: false, doorLight: false, asphalt: false, marking: false, markingYellow: false, sidewalk: false, grass: false, path: false, soil: false, lightStrip: false, skyline: false, water: false },
  });
  meshes.forEach((m) => scene.add(m));

  signs.build(mergeGeometries).forEach((m) => scene.add(m));
  const propInfo = props.build(scene, quality);
  const ledMesh = buildLeds(leds);
  if (ledMesh) scene.add(ledMesh);
  // Daraxtlar: geometriya Web Worker'da yaratiladi (ready promise)
  const trees = createTrees(scene, { physics, quality, list: props.trees, renderer });
  const ground = createGroundCover(scene, {
    quality,
    regions: grassRegions,
    flowerBeds,
    trees: props.trees.filter((t) => t.species !== 'buta').map((t) => ({ x: t.x, y: t.y, z: t.z, r: t.species === 'terak' ? 1.4 : 2.6 })),
  });

  const buildMs = Math.round(performance.now() - t0);
  console.info(`[shahar] ${buildMs} ms, ${meshes.length} mesh, ${propInfo.lampCount} chiroq, ${propInfo.treeCount} daraxt`);

  // ---------------------------------------------------------------- yangilash
  function update(dt, t, camera) {
    const s = tod.state;
    const night = s.night;
    // Derazalar shomda asta yonadi
    const win = Math.min(1, night * 1.15 + s.dusk * 0.25);
    for (const m of windowMats) m.emissiveIntensity = 0.03 + win * 0.8;
    shopMat.emissiveIntensity = 0.38 + win * 0.6;
    lightStripMat.color.setScalar(0.25 + night * 1.4);
    // Kechqurun asfalt biroz ho'l ko'rinadi (aks beradi)
    const wet = 0.1 + night * 0.65;
    road.asphalt.roughness = 1.0 - wet * 0.35; // PBR roughnessMap bilan ko'paytiriladi: haddan silliq bo'lmasin
    signs.update(night, wet, t);
    props.update(night, t);
    holYer.update(night, camera, t);
    binolar.update(night, t);
    if (ledMesh) {
      ledMesh.material.uniforms.uTime.value = t;
      ledMesh.material.uniforms.uIntensity.value = 0.6 + night * 0.9;
    }
  }

  return { update, spawn: SPAWN, blocks, buildMs, glow, benches: props.benches, jihoz: { benches: props.benches, lamps: props.lamps, planters: props.planters }, trees, ground, doors, uylar, ready: trees.ready };
}

// ---------------------------------------------------------------- uzoqdagi shahar

function buildSkyline(buckets) {
  const rng = createRng(909);
  for (let i = 0; i < 170; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(EXTENT + 60, 720);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (x < 0 && Math.abs(z) < 75) { for (let k = 0; k < 6; k++) rng.range(0, 1); continue; } // bulvar oxiri ochiq: gumbaz va teleminora
    const w = rng.range(18, 40);
    const d = rng.range(18, 40);
    const h = rng.chance(0.15) ? rng.range(70, 140) : rng.range(18, 60);
    buckets.add('skyline', facadeBox(x, 0, z, w, h, d, { floorH: 3.6, bayW: 3.4, ox: rng.int(0, 7), oy: rng.int(0, 7) }), x, z);
    buckets.add('skyline', box(x, h, z, w, 0.5, d), x, z);
  }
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


/** Avtobus bekati ayvonchalari: tom, orqa shisha devor, skameyka, "A" belgisi (yashil) */
function buildBusStops(buckets, physics, props) {
  for (const b of BUS_STOPS) {
    const z = b.side * BUS_STOP_Z;
    const back = b.side * (BUS_STOP_Z + 1.1); // ayvon orqasi (bordyurdan uzoqroq)
    props.clearAround(b.x, z, 5);
    const y = CURB_H;
    buckets.add('awning', box(b.x, y + 2.55, (z + back) / 2, 4.2, 0.1, 1.9), b.x, z);
    for (const sx of [-2, 2]) buckets.add('awning', box(b.x + sx, y, back, 0.08, 2.55, 0.08), b.x, z);
    buckets.add('shelterGlass', box(b.x, y + 0.25, back, 3.9, 2.2, 0.03), b.x, z);
    buckets.add('trim', box(b.x, y + 0.42, back - b.side * 0.3, 2.6, 0.06, 0.45), b.x, z);
    buckets.add('awning', box(b.x, y, back - b.side * 0.3, 2.4, 0.42, 0.06), b.x, z);
    // "A" belgisi ustuni (bekat bordyur tomonida)
    buckets.add('awning', box(b.x + 2.6 * b.dir, y, z - b.side * 0.6, 0.07, 2.6, 0.07), b.x, z);
    buckets.add('shelterSign', box(b.x + 2.6 * b.dir, y + 2.6, z - b.side * 0.6, 0.06, 0.5, 0.5), b.x, z);
    physics.addBox({ x: b.x, y: y + 1.2, z: back }, { x: 2.0, y: 1.2, z: 0.08 });
  }
}
