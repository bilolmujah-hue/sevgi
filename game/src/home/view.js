import { courtyard } from './courtyard.js';
import * as THREE from 'three';
import { uzoqShahar } from './uzoqShahar.js';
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

  // ---------------- binolar va daraxtlar (uzoqShahar.js)
  const boy = quality?.rank >= 2;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const shaharNuri = uzoqShahar(group, { cx, cz, boy, rnd });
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
  const fog = new THREE.Fog('#9fb4c8', 55, 640);
  scene.fog = fog;

  const viewSun = new THREE.Vector3();
  const yorug = new THREE.Color(), KUN = new THREE.Color(0.8, 0.8, 0.76), TUN = new THREE.Color(0.09, 0.11, 0.16);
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
      for (const [m, k] of rl) m.emissiveIntensity = s.night * k;
      shaharNuri(s);
      groundMat.color.copy(yorug.lerpColors(KUN, TUN, s.night)).lerp(s.sunColor, 0.25 * s.dusk * (1 - s.night)).multiplyScalar(1 - 0.35 * s.dusk * (1 - s.night));
      lightsMat.opacity = s.night;
      updateYard(s);
    },
    /** Balkondan quyosh tomonga (kamera shu yerga buriladi) */
    sunYaw: () => Math.atan2(viewSun.x, viewSun.z),
    sunDir: viewSun,
  };
}
