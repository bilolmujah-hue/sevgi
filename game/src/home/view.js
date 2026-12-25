import { courtyard } from './courtyard.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { teleminora, gumbaz } from '../world/city/binolar.js';

// Derazadan ko'rinadigan shahar (uy 5-qavatda, poldan 12 m baland): osmon gradienti va quyosh
// (kun vaqti bilan), atrofda yuzlab bino (tunda derazalari yonadi), ko'chalar va chiroqlar.
// Balkon "g'arbga" qaragan: quyosh botishi balkon ro'parasida ko'rinadi.
// Hammasi ~4 draw call (osmon, binolar InstancedMesh, yer, chiroqlar).

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // eng uzoqda
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 zen; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunColor; uniform float night;
varying vec3 vDir;
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 c = mix(hor, zen, pow(max(h, 0.0), 0.55));
  float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  c += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35) * (1.0 - night);
  // yulduzlar
  vec3 sq = normalize(vDir) * 210.0;
  float st = fract(sin(dot(floor(sq), vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  c += vec3(0.85, 0.9, 1.0) * step(0.99, st) * (1.0 - smoothstep(0.08, 0.3, length(fract(sq) - 0.5))) * smoothstep(0.8, 1.0, night) * smoothstep(0.05, 0.4, h) * 0.6;
  // cho'zinchoq bulutlar: pastidan quyosh rangi tushadi (52)
  if (h > 0.01) {
    vec2 q = vec2(atan(vDir.z, vDir.x) * 5.0, h * 26.0);
    float b = nz(q) * 0.5 + nz(q * vec2(2.1, 1.7) + 7.0) * 0.3 + nz(q * vec2(4.7, 3.1) + 3.0) * 0.2;
    float bul = smoothstep(0.5, 0.78, b) * smoothstep(0.02, 0.1, h) * (1.0 - smoothstep(0.35, 0.8, h));
    vec3 bc = mix(mix(hor, zen, 0.55) * 1.1 + sunColor * (0.12 + pow(s, 5.0) * 0.6) * (1.0 - night), zen * 1.6 + 0.012, night);
    c = mix(c, bc, bul * 0.7);
  }
  gl_FragColor = vec4(c, 1.0);
  // Past rejimda kadr to'g'ridan ekranga chiziladi: busiz osmon chiziqli rangda (to'q qizil) chiqardi
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Yumshoq dumaloq nur nuqtasi */
function yulduzcha() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  q.addColorStop(0, '#fff');
  q.addColorStop(0.35, 'rgba(255,255,255,.7)');
  q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function createCityView(scene, { center, floorY, quality }) {
  const group = new THREE.Group();
  group.userData.nurOtkaz = true; // tashqi manzara: xona yorug'lik hajmiga kirmaydi
  group.userData.nurOtkaz = true; // tashqi manzara: xona yorug'lik hajmiga kirmaydi
  scene.add(group);
  const updateYard=courtyard(group,quality);
  const cx = center.x;
  const cz = center.z;

  // ---------------- osmon
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(1, 0.1, 0) }, sunColor: { value: new THREE.Color() }, night: { value: 0 } },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  sky.position.set(cx, floorY, cz);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  // ---------------- yer va ko'chalar
  const gc = document.createElement('canvas');
  gc.width = gc.height = 256;
  const g = gc.getContext('2d');
  g.fillStyle = '#5d7048';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(40,62,30,.22)' : 'rgba(150,160,100,.14)'; g.fillRect(Math.random() * 256, Math.random() * 256, 5, 4); }
  g.fillStyle = '#5a5d60';
  g.fillRect(0, 108, 256, 40);
  g.fillRect(108, 0, 40, 256);
  g.fillStyle = '#d8d8c8';
  for (let i = 0; i < 256; i += 24) {
    g.fillRect(i, 127, 12, 2);
    g.fillRect(127, i, 2, 12);
  }
  g.fillStyle = '#6d8850';
  g.fillRect(20, 20, 70, 70);
  g.fillRect(166, 166, 70, 70);
  const gt = new THREE.CanvasTexture(gc);
  gt.colorSpace = THREE.SRGBColorSpace;
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  gt.repeat.set(30, 30);
  gt.anisotropy = 8;
  const groundMat = new THREE.MeshBasicMaterial({ map: gt }); // hovli bilan bir xil yoritiladi
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -0.24, cz);
  group.add(ground);

  // ---------------- binolar (deraza teksturasi; tunda yonadi)
  const wc = document.createElement('canvas');
  wc.width = 256;
  wc.height = 512;
  const w = wc.getContext('2d');
  w.fillStyle = '#000';
  w.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (Math.random() < 0.6) continue;
      const k = 0.35 + Math.random() * 0.65;
      w.fillStyle = `rgb(${(255 * k) | 0},${((168 + Math.random() * 40) * k) | 0},${((84 + Math.random() * 50) * k) | 0})`;
      w.fillRect(x * 32 + 10, y * 64 + 18, 5.5, 26);
      w.fillRect(x * 32 + 17, y * 64 + 18, 5.5, 26);
    }
  }
  const wt = new THREE.CanvasTexture(wc);
  wt.colorSpace = THREE.SRGBColorSpace;
  wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  wt.anisotropy = 8;
  const bMat = new THREE.MeshStandardMaterial({ color: '#c8c2b8', roughness: 0.85, emissive: new THREE.Color('#ffffff'), emissiveMap: wt, emissiveIntensity: 0 });
  // derazalar dunyo o'lchamida (har qavat 3.2 m, deraza oralig'i 4 m): bino kattaligidan qat'i nazar
  bMat.onBeforeCompile = (sh) => {
    sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 bay=fract(vEmissiveMapUv*8.);
      float win=step(.19,bay.x)*step(bay.x,.81)*step(.22,bay.y)*step(bay.y,.81);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.23,.29),win*.86);
      diffuseColor.rgb*=.85+.15*step(.075,bay.y);`);
    sh.vertexShader = sh.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
#ifdef USE_EMISSIVEMAP
  mat4 bm = modelMatrix;
  #ifdef USE_INSTANCING
    bm = modelMatrix * instanceMatrix;
  #endif
  vec3 bwp = (bm * vec4(position, 1.0)).xyz;
  vec3 bwn = normalize(mat3(bm) * normal);
  vEmissiveMapUv = (abs(bwn.x) > 0.5 ? vec2(bwp.z, bwp.y) : vec2(bwp.x, bwp.y)) / vec2(16.0, 25.6);
  if (abs(bwn.y) > 0.5) vEmissiveMapUv = vec2(0.02, 0.02);
#endif`,
    );
  };
  const boy = quality?.rank >= 2;
  const N = boy ? 520 : 260;
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bMat, N);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // past, daraxtli shahar (27, 52): yaqinda 2-4 qavat, uzoqda baland uylar; ufq ochiq qoladi
  while (n < N) {
    const a = rnd() * Math.PI * 2;
    const r = 85 + Math.pow(rnd(), 0.62) * 640;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (Math.abs(((x % 60) + 60) % 60 - 30) > 22 || Math.abs(((z % 60) + 60) % 60 - 30) > 22) continue;
    const tall = r > 420 && rnd() < 0.3 ? 28 + rnd() * 30 : r > 220 && rnd() < 0.25 ? 18 + rnd() * 14 : 5.5 + rnd() * 6;
    o.position.set(x, 0, z);
    o.rotation.y = Math.round(rnd() * 3) * (Math.PI / 2);
    o.scale.set((tall > 17 ? 12 : 14) + rnd() * 16, tall, 9 + rnd() * 9);
    o.updateMatrix();
    boxes.setMatrixAt(n, o.matrix);
    col.setHSL(0.09 + rnd() * 0.04, 0.16 + rnd() * 0.16, 0.6 + rnd() * 0.2);
    boxes.setColorAt(n, col);
    n++;
  }
  // daraxt tojlari
  const TN = boy ? 3800 : 1200;
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.25,1,5).translate(0,.5,0),new THREE.MeshBasicMaterial({color:'#514935'}),TN);
  group.add(trunks);
  let tojGeo = new THREE.IcosahedronGeometry(1, 2);
  tojGeo.deleteAttribute('uv');
  tojGeo.deleteAttribute('normal');
  tojGeo = mergeVertices(tojGeo, 1e-4);
  const tp = tojGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) { const [X, Y, Z] = [tp.getX(i), tp.getY(i), tp.getZ(i)]; const k = 0.78 + 0.22 * Math.abs(Math.sin(X * 4.1 + Y * 2.3) * Math.cos(Z * 4.7 - Y * 1.9)) + 0.1 * Math.sin(X * 13 + Z * 11) * Math.sin(Y * 12); tp.setXYZ(i, tp.getX(i) * k, tp.getY(i) * k, tp.getZ(i) * k); }
  tojGeo.computeVertexNormals();
  const tMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  // barg to'dalari: dunyo koordinatasidagi shovqin — rang, normal va chet qirrasi (silliq shar ko'rinmasin)
  tMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW;
        float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        float bq = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));
        float b1 = n3(vW * 1.3), b2 = mix(0.5, n3(vW * 4.2), bq);
        if (bq > 0.0 && dot(normal, normalize(vViewPosition)) < 0.42 * b2 * bq) discard;
        normal = normalize(normal + (vec3(n3(vW * 3.1), n3(vW * 3.1 + 9.0), n3(vW * 3.1 + 21.0)) - 0.5) * 1.5 * bq);
        diffuseColor.rgb *= (0.35 + 0.95 * b1) * (0.55 + 0.9 * b2);`);
  };
  const toj = new THREE.InstancedMesh(tojGeo, tMat, TN);
  for (let i = 0; i < TN; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 83 + Math.pow(rnd(), 0.85) * 467;
    const k = 1.7 + rnd() * 1.7;
    const tik = rnd() < 0.2; // terak
    o.position.set(cx + Math.cos(a) * r, k * (tik ? 1.9 : 1.7), cz + Math.sin(a) * r);
    o.rotation.y = rnd() * 6;
    o.scale.set(k * (tik ? 0.6 : 1.15), k * (tik ? 1.9 : 1), k * (tik ? 0.6 : 1.15));
    o.updateMatrix();
    toj.setMatrixAt(i, o.matrix);
    trunks.setMatrixAt(i,new THREE.Matrix4().makeScale(1,o.position.y+.36,1).setPosition(o.position.x,-.24,o.position.z));
    toj.setColorAt(i, col.setHSL(0.24 + rnd() * 0.06, 0.32 + rnd() * 0.15, 0.13 + rnd() * 0.09));
  }
  group.add(toj);
  const ridge=new THREE.PlaneGeometry(1400,1,180,1);
  const rp=ridge.attributes.position;
  for(let i=0;i<=180;i++)rp.setY(i,14+Math.abs(Math.sin(i*.22))*21+Math.cos(i*.08)*11+rnd()*9);
  ridge.rotateY(-Math.PI/2);
  const hills=new THREE.Mesh(ridge,new THREE.MeshBasicMaterial({color:'#7689a3',side:THREE.DoubleSide}));
  hills.position.set(584,0,0);
  group.add(hills);
  // teleminora va moviy gumbaz
  const rl = [];
  const ramz = (map, x, z, ry, k) => {
    for (const [nom, geo] of map) {
      const nur = /Nur/.test(nom);
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(nur ? '#ffd9a0' : /minora/.test(nom) ? '#ffcf9a' : '#ffb060'), emissiveIntensity: 0 });
      const e = new THREE.Mesh(geo, m);
      e.position.set(x, 0, z);
      e.rotation.y = ry;
      e.scale.setScalar(k);
      group.add(e);
      rl.push([m, nur ? 1.6 : nom === 'minora' ? 0.55 : 0.22]);
    }
  };
  ramz(teleminora(), cx + 540, cz - 95, 0.4, 0.5);
  ramz(gumbaz(), cx + 300, cz - 190, -Math.PI / 2 - 0.5, 0.75);
  boxes.instanceMatrix.needsUpdate = true;
  group.add(boxes);

  // ---------------- ko'cha chiroqlari (tunda)
  const pts = [];
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
    if (Math.hypot(gx, gz) < 0.8) continue;
    for (let k = 0; k < 4; k++) pts.push(cx + gx * 60 + (k - 1.5) * 14, 6, cz + gz * 60 + 30 * (k % 2 ? 1 : -1) * 0.1);
  }
  const lightsGeo = new THREE.BufferGeometry();
  lightsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lightsMat = new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.6, 0.9), size: 1.1, sizeAttenuation: true, map: yulduzcha(), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const lights = new THREE.Points(lightsGeo, lightsMat);
  group.add(lights);

  // quyosh nuri interyerda (home/index.js, soyalar bilan): bu yerda faqat binolarning kunduzgi rangi
  const fog = new THREE.Fog('#9fb4c8', 160, 1150);
  scene.fog = fog;

  const viewSun = new THREE.Vector3();
  const yorug = new THREE.Color(), KUN = new THREE.Color(0.8, 0.8, 0.76), TUN = new THREE.Color(0.09, 0.11, 0.16), SOVUQ = new THREE.Color(0.42, 0.6, 0.86);
  return {
    group,
    /** tod.state bo'yicha (har kadr arzon) */
    update(s) {
      // balkon +X ga qaragan: g'arbni (shahardagi -X) shu tomonga buramiz
      viewSun.set(-s.sunDir.x, s.sunDir.y, -s.sunDir.z).normalize();
      skyMat.uniforms.sunDir.value.copy(viewSun);
      skyMat.uniforms.zen.value.copy(s.zen);
      skyMat.uniforms.hor.value.copy(s.hor);
      skyMat.uniforms.sunColor.value.copy(s.sunColor);
      skyMat.uniforms.night.value = s.night;
      fog.color.copy(s.hor).lerp(s.fogColor, 0.5);
      hills.material.color.setRGB(.064,.095,.15).multiplyScalar(1-.92*s.night);
      hills.material.fog=false;
      bMat.emissiveIntensity = Math.pow(s.night, 1.3) * 1.5;
      for (const [m, k] of rl) m.emissiveIntensity = s.night * k;
      tMat.color.copy(s.hemiSky).lerp(s.sunColor, 0.4 - 0.32 * Math.min(1, s.dusk)).multiplyScalar(0.35 + (1 - s.night) * 1.6);
      // interyer nurlari iliq: shom va tunda ularni sovuq rang bilan muvozanatlaymiz (g'isht-qizil bo'lmasin)
      bMat.color.setRGB(0.92, 0.9, 0.86).lerp(SOVUQ, Math.min(1, s.dusk + s.night)).multiplyScalar(1 - 0.35 * s.night);
      groundMat.color.copy(yorug.lerpColors(KUN, TUN, s.night)).lerp(s.sunColor, 0.25 * s.dusk * (1 - s.night)).multiplyScalar(1 - 0.35 * s.dusk * (1 - s.night));
      lightsMat.opacity = s.night;
      updateYard(s);
      tMat.emissive.setRGB(.013*s.night,.029*s.night,.022*s.night);
    },
    /** Balkondan quyosh tomonga (kamera shu yerga buriladi) */
    sunYaw: () => Math.atan2(viewSun.x, viewSun.z),
    sunDir: viewSun,
  };
}
