// Portret studiyasi (faqat dev, build'ga kirmaydi): o'yinning o'z renderer'i, materiallari, soyasi va postfx'i,
// namuna portretidagidek to'q fon va chetki iliq nur. tests/sim/portret.mjs shu sahifadan kadr oladi.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { resolveQuality } from '../core/quality.js';
import { createRenderer } from '../core/renderer.js';
import { createAssetLoader } from '../core/assets.js';
import { createPostFx } from '../core/postfx.js';
import { createNearSun, followNearSun } from '../world/nearShadow.js';
import { loadRocketbox, createRocketboxCharacter } from '../player/avatar/rocketbox.js';

const q = { ...resolveQuality() };
const { renderer, resize } = createRenderer(document.getElementById('game'), q);
const scene = new THREE.Scene();
const BG = new URLSearchParams(location.search).get('fon') || '#2b2c2f';
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 6.5, 11);
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
const hdr = await new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync('hdri/canary_wharf.hdr');
hdr.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture;
scene.environmentIntensity = 0.42;
const dir = new THREE.Vector3(-0.34, 0.32, 0.95).normalize(); // asosiy nur: oldindan, chaproqdan
const key = new THREE.DirectionalLight('#fff3e8', 2.7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 30 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.01;
const near = createNearSun(q);
scene.add(key, key.target, near, near.target);
for (const [x, c, i] of [[-1, '#ffd9b8', 0.9], [1, '#ffd9b8', 0.9]]) {
  const l = new THREE.DirectionalLight(c, i);
  l.position.set(x * 2.2, 2.6, -2.4);
  scene.add(l);
}
const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b3937', roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor);
const rb = await loadRocketbox(createAssetLoader(() => {}).loadGLTF, renderer, q);
const g = new URLSearchParams(location.search).get('g') || 'm';
const { character: ch, rig } = createRocketboxCharacter(rb, g);
scene.add(ch.root);
await rig.setObraz(Number(new URLSearchParams(location.search).get('obraz')) || 1);
const fx = createPostFx(renderer, scene, cam, q);
resize(cam);
fx.setSize(innerWidth, innerHeight);
fx.setBloom(0.3, 0.9);
addEventListener('resize', () => { resize(cam); fx.setSize(innerWidth, innerHeight); });
const S = (window.__st = {
  ch, rig, cam, key, scene, renderer, yaw: 0, face: {}, still: true, view: null, bones: true, ready: false,
  /** yaw: personaj burilishi; d masofa, fov, y — nigoh balandligi, x — kadr siljishi */
  set(v) { Object.assign(S, v); },
});
const p = { position: new THREE.Vector3(), yaw: 0, speed: 0, grounded: true, airborne: 0 };
let last = performance.now();
let n = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  p.yaw = S.yaw;
  if (S.pose) p.speed = S.pose.speed || 0;
  if (ch.alive.face) ch.alive.face.look = S.look ? cam.position : null;
  ch.update(dt, p);
  // blinkni to'xtatib, ifodani aniq qo'yish
  for (const m of ch.alive.meshes()) for (const [k, i] of Object.entries(m.morphTargetDictionary || {})) m.morphTargetInfluences[i] = S.face[k] ?? 0;
  if (S.view) {
    const v = S.view;
    const h = ch.alive.pos('Head');
    const o = v.full ? new THREE.Vector3(0, v.y, 0) : new THREE.Vector3(h.x, h.y + v.y, h.z);
    if (v.eye) { ch.alive.pos('LeftEye', o); o.lerp(ch.alive.pos('RightEye'), 0.5); o.y += v.y; }
    cam.fov = v.fov;
    cam.updateProjectionMatrix();
    cam.position.set(o.x + (v.x || 0), o.y + (v.h || 0), o.z + v.d);
    cam.lookAt(o.x + (v.x || 0), o.y, o.z);
  }
  followNearSun(near, p.position, dir);
  if (S.view && !S.view.full) { near.target.position.y = 1.6; near.position.copy(near.target.position).addScaledVector(dir, 15); }
  key.position.copy(dir).multiplyScalar(15);
  fx.setFocus(3);
  renderer.info.reset();
  fx.render(dt);
  S.ready = ++n > 20;
}
requestAnimationFrame(frame);
