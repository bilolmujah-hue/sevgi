import * as THREE from 'three';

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
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 c = mix(hor, zen, pow(max(h, 0.0), 0.55));
  float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  c += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35) * (1.0 - night);
  // yulduzlar
  float st = fract(sin(dot(floor(vDir * 420.0), vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  c += vec3(step(0.9985, st) * night * smoothstep(0.05, 0.4, h));
  gl_FragColor = vec4(c, 1.0);
}`;

export function createCityView(scene, { center, floorY, quality }) {
  const group = new THREE.Group();
  scene.add(group);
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
  g.fillStyle = '#4a4d48';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2a2c2e';
  g.fillRect(0, 108, 256, 40);
  g.fillRect(108, 0, 40, 256);
  g.fillStyle = '#d8d8c8';
  for (let i = 0; i < 256; i += 24) {
    g.fillRect(i, 127, 12, 2);
    g.fillRect(127, i, 2, 12);
  }
  g.fillStyle = '#4f6b3e';
  g.fillRect(20, 20, 70, 70);
  g.fillRect(166, 166, 70, 70);
  const gt = new THREE.CanvasTexture(gc);
  gt.colorSpace = THREE.SRGBColorSpace;
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  gt.repeat.set(24, 24);
  gt.anisotropy = 8;
  const groundMat = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  group.add(ground);

  // ---------------- binolar (deraza teksturasi; tunda yonadi)
  const wc = document.createElement('canvas');
  wc.width = 64;
  wc.height = 128;
  const w = wc.getContext('2d');
  w.fillStyle = '#000';
  w.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 16) {
    for (let x = 4; x < 64; x += 15) {
      const lit = Math.random();
      w.fillStyle = lit > 0.55 ? `rgb(255,${200 + ((lit * 40) | 0)},${120 + ((lit * 60) | 0)})` : '#101418';
      w.fillRect(x, y, 9, 10);
    }
  }
  const wt = new THREE.CanvasTexture(wc);
  wt.colorSpace = THREE.SRGBColorSpace;
  wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  wt.repeat.set(2, 3);
  const bMat = new THREE.MeshStandardMaterial({ color: '#c8c2b8', roughness: 0.85, emissive: new THREE.Color('#ffffff'), emissiveMap: wt, emissiveIntensity: 0 });
  // derazalar dunyo o'lchamida (har qavat 3.2 m, deraza oralig'i 4 m): bino kattaligidan qat'i nazar
  bMat.onBeforeCompile = (sh) => {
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
  const N = quality?.rank >= 2 ? 320 : 180;
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bMat, N);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (n < N) {
    const a = rnd() * Math.PI * 2;
    const r = 75 + Math.pow(rnd(), 0.7) * 380;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    // ko'chalarga (har 60 m) bino qo'yilmaydi
    if (Math.abs(((x % 60) + 60) % 60 - 30) > 24 || Math.abs(((z % 60) + 60) % 60 - 30) > 24) continue;
    const tall = r > 200 ? 25 + rnd() * 75 : 9 + rnd() * 30;
    o.position.set(x, 0, z);
    o.rotation.y = Math.round(rnd() * 3) * (Math.PI / 2);
    o.scale.set(10 + rnd() * 18, tall, 10 + rnd() * 18);
    o.updateMatrix();
    boxes.setMatrixAt(n, o.matrix);
    col.setHSL(0.08 + rnd() * 0.06, 0.12 + rnd() * 0.15, 0.55 + rnd() * 0.25);
    boxes.setColorAt(n, col);
    n++;
  }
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
  const lightsMat = new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.6, 0.9), size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const lights = new THREE.Points(lightsGeo, lightsMat);
  group.add(lights);

  // quyosh nuri interyerda (home/index.js, soyalar bilan): bu yerda faqat binolarning kunduzgi rangi
  const fog = new THREE.Fog('#9fb4c8', 90, 700);
  scene.fog = fog;

  const viewSun = new THREE.Vector3();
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
      bMat.emissiveIntensity = 0.05 + Math.pow(s.night, 1.5) * 1.3;
      bMat.color.copy(s.hemiSky).lerp(s.sunColor, 0.5).multiplyScalar(0.5 + (1 - s.night) * 0.6);
      groundMat.color.setScalar(0.35 + (1 - s.night) * 0.65);
      lightsMat.opacity = s.night;
    },
    /** Balkondan quyosh tomonga (kamera shu yerga buriladi) */
    sunYaw: () => Math.atan2(viewSun.x, viewSun.z),
    sunDir: viewSun,
  };
}
