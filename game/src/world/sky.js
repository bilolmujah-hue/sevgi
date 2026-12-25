import { keyin } from '../core/navbat.js';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createNearSun, followNearSun } from './nearShadow.js';

// Osmon gumbazi (gradient, quyosh, oy, yulduzlar, bulutlar), quyosh va oy yorug'ligi,
// atrof yorug'ligi, tuman va PBR aks uchun env-map. Hammasi timeOfDay holatidan boshqariladi.

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZen, uHor, uSunColor, uSunDir, uMoonDir;
  uniform float uNight, uSunGlow, uTime;
  varying vec3 vDir;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 below = uHor * 0.35;
    vec3 col = h >= 0.0
      ? mix(uHor, uZen, pow(clamp(h, 0.0, 1.0), 0.45))
      : mix(uHor, below, pow(clamp(-h * 4.0, 0.0, 1.0), 0.6));

    // Ufq yonida quyosh tomonda iliq porlash (shom ranglari)
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * (pow(s, 6.0) * 0.45 + pow(s, 64.0) * 0.9) * uSunGlow;
    col += uSunColor * smoothstep(0.99935, 0.99965, s) * 6.0 * step(-0.02, uSunDir.y);

    // Oy
    float m = max(dot(d, uMoonDir), 0.0);
    col += vec3(0.75, 0.82, 1.0) * (smoothstep(0.99955, 0.99975, m) * 2.5 + pow(m, 200.0) * 0.25) * uNight;

    #ifdef SKY_STARS
    if (uNight > 0.01 && h > 0.0) {
      // nuqtaviy yulduzlar: katak markaziga yaqin joy yonadi, shomda hali ko'rinmaydi
      vec3 sq = d * 210.0;
      float st = hash(floor(sq));
      float tw = 0.7 + 0.3 * sin(uTime * 2.0 + st * 400.0);
      float nuqta = 1.0 - smoothstep(0.08, 0.3, length(fract(sq) - 0.5));
      col += vec3(0.85, 0.9, 1.0) * step(0.988, st) * nuqta * tw * smoothstep(0.8, 1.0, uNight) * smoothstep(0.05, 0.4, h) * (0.25 + 0.6 * fract(st * 1731.0));
    }
    #endif

    #ifdef SKY_CLOUDS
    if (h > 0.02) {
      vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
      float c = noise(uv) * 0.55 + noise(uv * 2.3) * 0.3 + noise(uv * 5.1) * 0.15;
      c = smoothstep(0.52, 0.85, c) * smoothstep(0.02, 0.25, h);
      vec3 cloudLit = mix(uHor * 1.15 + uSunColor * 0.25 * uSunGlow, uZen * 0.6 + vec3(0.04), uNight * 0.8);
      col = mix(col, cloudLit, c * 0.65);
    }
    #endif

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSky(scene, renderer, quality, tod) {
  const uniforms = {
    uZen: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() },
    uMoonDir: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uSunGlow: { value: 1 },
    uTime: { value: 0 },
  };
  const defines = { SKY_STARS: 1 };
  if (quality.id !== 'low') defines.SKY_CLOUDS = 1;

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    defines,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  });
  const skyGeo = new THREE.SphereGeometry(1000, 32, 16);
  const dome = new THREE.Mesh(skyGeo, skyMat);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  scene.add(dome);

  scene.fog = new THREE.FogExp2(0x000000, 0.005);

  const hemi = new THREE.HemisphereLight();
  scene.add(hemi);

  const sun = new THREE.DirectionalLight();
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    const R = { k4: 60, ultra: 60, high: 45 }[quality.id] ?? 30; // soya qamrovi (m): o'yinchi atrofida
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);
  const nearSun = quality.shadows && quality.id !== 'low' ? createNearSun(quality) : null; // sun'dan keyin turishi shart
  if (nearSun) scene.add(nearSun, nearSun.target);

  const moon = new THREE.DirectionalLight('#8fa6ff', 0);
  scene.add(moon, moon.target);

  // ---------------------------------------------------------------- IBL (atrof yorug'ligi va aks)
  // Poly Haven HDRI'lari (CC0): kunduzgi, shomgi va tungi shahar. Vaqtga qarab aralashtiriladi,
  // HDRI quyoshi o'yindagi quyosh azimutiga buriladi, quyosh "qaynoq nuqtasi" kesiladi (to'g'ridan-to'g'ri
  // nurni DirectionalLight beradi), har biri o'rtacha yorqinlik bo'yicha normallashtiriladi.
  // Natija PMREM'ga aylantiriladi (scene.environment): materiallarga diffuz IBL va aks.
  // HDRI'lar yuklanguncha (yoki Past rejimda) protsedural osmon ishlatiladi.
  const useEnv = quality.id !== 'low';
  const pmrem = useEnv ? new THREE.PMREMGenerator(renderer) : null;
  const envScene = new THREE.Scene();
  const proceduralEnv = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(proceduralEnv);
  const hdrUniforms = {
    uDay: { value: null },
    uDusk: { value: null },
    uNightTex: { value: null },
    uW: { value: new THREE.Vector3(1, 0, 0) }, // og'irliklar: kun, shom, tun
    uK: { value: new THREE.Vector3(1, 1, 1) }, // normallashtirish
    uRot: { value: new THREE.Vector3() }, // har HDRI uchun u siljishi
    uIntensity: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };
  const hdrMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: hdrUniforms,
    vertexShader: HDR_VERT,
    fragmentShader: HDR_FRAG,
  });
  const hdrMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), hdrMat);
  let hdrReady = false;
  const hdrAzimuth = [0, 0, 0]; // HDRI'dagi quyosh (eng yorug' nuqta) azimuti
  let envRT = null;
  let envHour = null;
  const showEnv = new URLSearchParams(location.search).has('env'); // debug: HDRI aralashmasi fon sifatida
  if (useEnv) {
    const loader = new HDRLoader().setDataType(THREE.HalfFloatType);
    keyin(() => Promise.all(HDRI_FILES.map((f) => loader.loadAsync(`hdri/${f}.hdr`))))
      .then((texs) => {
        texs.forEach((t, i) => {
          t.wrapS = THREE.RepeatWrapping;
          t.minFilter = t.magFilter = THREE.LinearFilter;
          t.generateMipmaps = false;
          const { k, az } = analyzeHdr(t);
          hdrUniforms.uK.value.setComponent(i, k);
          hdrAzimuth[i] = az;
        });
        hdrUniforms.uDay.value = texs[0];
        hdrUniforms.uDusk.value = texs[1];
        hdrUniforms.uNightTex.value = texs[2];
        envScene.remove(proceduralEnv);
        envScene.add(hdrMesh);
        hdrReady = true;
        envHour = null; // darhol qayta yaratiladi
      })
      .catch((e) => console.warn('HDRI yuklanmadi, protsedural osmon ishlatiladi', e));
  }

  const _tint = new THREE.Color();
  function refreshEnv(hour) {
    if (!pmrem) return;
    // (eski xato: envHour=-99 bo'lganda 24−dh manfiy chiqib, env hech qachon yaratilmasdi)
    if (envHour !== null) {
      let dh = Math.abs(hour - envHour) % 24;
      dh = Math.min(dh, 24 - dh);
      if (dh < 0.25) return;
    }
    envHour = hour;
    if (hdrReady) {
      const s = tod.state;
      // quyosh balandligi bo'yicha: ufqdan past (-0.25) — tun, ufq atrofi — shom, baland — kun
      const el = s.sunDir.y;
      const up = THREE.MathUtils.smoothstep(el, -0.25, -0.04);
      const wn = 1 - up;
      const wd = up * (1 - THREE.MathUtils.smoothstep(el, 0.06, 0.32));
      const wday = Math.max(0, 1 - wn - wd);
      hdrUniforms.uW.value.set(wday, wd, wn);
      hdrUniforms.uIntensity.value = wday * ENV_DAY + wd * ENV_DUSK + wn * ENV_NIGHT;
      // HDRI quyoshini o'yindagi quyosh azimutiga burish (shader: u = atan(z,x)/2π + 0.5 − rot)
      const sunAz = Math.atan2(s.sunDir.z, s.sunDir.x);
      for (let i = 0; i < 3; i++) hdrUniforms.uRot.value.setComponent(i, (sunAz - hdrAzimuth[i]) / (Math.PI * 2));
      // Kun palitrasidan yengil tus (shom iliq, tun ko'kish), oq balans tabiiy qoladi
      _tint.copy(s.hemiSky);
      const l = 0.2126 * _tint.r + 0.7152 * _tint.g + 0.0722 * _tint.b || 1;
      _tint.multiplyScalar(1 / l).lerp(WHITE, 0.72);
      hdrUniforms.uTint.value.copy(_tint);
    }
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    scene.environment = envRT.texture;
    if (showEnv && hdrReady) scene.background = envRT.texture;
    old?.dispose();
  }

  // ---------------------------------------------------------------- personaj uchun yumshoq yorug'lik
  // Kamera ortidan to'ldiruvchi (fill) va qarama-qarshi tomondan kontur (rim) nuri: personaj
  // hech qachon qop-qora bo'lmaydi (soyada, tunda, quyoshga teskari qaraganda). Soya tashlamaydi.
  const fill = new THREE.DirectionalLight('#fff4e8', 0);
  const rim = new THREE.DirectionalLight('#ffd9b0', 0);
  scene.add(fill, fill.target, rim, rim.target);
  const _cd = new THREE.Vector3();

  let kadr = 0;
  if (quality.shadows) sun.shadow.autoUpdate = false; // katta soya har 3-kadrda (yaqin soya — har kadrda)
  /** focus: o'yinchi pozitsiyasi (soya kamerasi unga ergashadi) */
  function update(camera, focus, time) {
    const s = tod.state;
    uniforms.uZen.value.copy(s.zen);
    uniforms.uHor.value.copy(s.hor);
    uniforms.uSunColor.value.copy(s.sunColor);
    uniforms.uSunDir.value.copy(s.sunDir);
    uniforms.uMoonDir.value.copy(s.moonDir);
    uniforms.uNight.value = s.night;
    uniforms.uSunGlow.value = THREE.MathUtils.clamp(1.2 - s.sunDir.y * 1.4, 0.2, 1.2) * (s.sunDir.y > -0.15 ? 1 : 0);
    uniforms.uTime.value = time;

    scene.fog.color.copy(s.fogColor);
    scene.fog.density = s.fogDensity;

    hemi.color.copy(s.hemiSky);
    hemi.groundColor.copy(s.hemiGround);
    // IBL bor bo'lsa atrof yorug'ligini u beradi: yarim-sfera faqat yengil to'ldiruvchi
    hemi.intensity = s.hemiIntensity * (hdrReady ? HEMI_WITH_IBL : 1);

    sun.color.copy(s.sunColor);
    sun.intensity = s.sunIntensity;
    sun.visible = s.sunIntensity > 0.01;
    if (nearSun) nearSun.visible = sun.visible;
    const soyaVaqti = quality.shadows && kadr++ % 3 === 0;
    if (soyaVaqti) sun.shadow.needsUpdate = true;
    moon.intensity = 0.35 * s.night;
    moon.visible = s.night > 0.01;

    dome.position.copy(camera.position);
    dome.visible = !(showEnv && hdrReady);
    if (focus) {
      if (soyaVaqti || !quality.shadows) {
        sun.target.position.copy(focus);
        sun.position.copy(focus).addScaledVector(s.sunDir, 140);
      }
      if (nearSun) followNearSun(nearSun, focus, s.sunDir);
      moon.target.position.copy(focus);
      moon.position.copy(focus).addScaledVector(s.moonDir, 80);
      // fill: kameradan personajga (biroz yuqoridan); rim: personaj orqasidan kameraga
      _cd.copy(camera.position).sub(focus).setY(0).normalize();
      fill.target.position.set(focus.x, focus.y + 1.2, focus.z);
      fill.position.copy(fill.target.position).addScaledVector(_cd, 10);
      fill.position.y += 4;
      rim.target.position.copy(fill.target.position);
      rim.position.copy(fill.target.position).addScaledVector(_cd, -10);
      rim.position.y += 5;
    }
    // kunduzi deyarli yo'q: yuzning soya tomoni soya bo'lib qoladi (tekis, kulrang ko'rinmaydi)
    fill.intensity = 0.12 + 0.58 * s.night + 0.2 * s.dusk;
    rim.intensity = 0.2 + 0.9 * s.dusk + 0.5 * s.night;
    rim.color.copy(s.night > 0.5 ? NIGHT_RIM : s.sunColor);

    refreshEnv(s.hour);
  }

  return { sun, moon, hemi, fill, rim, update };
}

const HDRI_FILES = ['canary_wharf', 'sunset_jhbcentral', 'shanghai_bund']; // kun, shom, tun
// Vaqtga qarab IBL kuchi: kunduz 1, shomda pasayadi, tunda shahar chiroqlari darajasida
const ENV_DAY = 0.7;
const ENV_DUSK = 0.62;
const ENV_NIGHT = 0.12;
const HEMI_WITH_IBL = 0.15;
const WHITE = new THREE.Color(1, 1, 1);
const NIGHT_RIM = new THREE.Color('#9fb4ff');

const HDR_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const HDR_FRAG = /* glsl */ `
  uniform sampler2D uDay, uDusk, uNightTex;
  uniform vec3 uW, uK, uRot, uTint;
  uniform float uIntensity;
  varying vec3 vDir;
  const float CLAMP = 4.0; // quyosh qaynoq nuqtasi kesiladi (o'rtacha ~0.55)
  vec3 samp(sampler2D t, vec3 d, float rot, float k) {
    vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5 - rot, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    return min(texture2D(t, uv).rgb * k, vec3(CLAMP));
  }
  void main() {
    vec3 d = normalize(vDir);
    vec3 c = vec3(0.0);
    if (uW.x > 0.001) c += samp(uDay, d, uRot.x, uK.x) * uW.x;
    if (uW.y > 0.001) c += samp(uDusk, d, uRot.y, uK.y) * uW.y;
    if (uW.z > 0.001) {
      // tungi HDRI natriy chiroqlari sarg'ish-yashil: rangi so'ndiriladi, oyna va yo'l sariq bo'lib qolmaydi
      vec3 n = samp(uNightTex, d, uRot.z, uK.z);
      c += mix(vec3(dot(n, vec3(0.2126, 0.7152, 0.0722))), n, 0.25) * vec3(1.03, 0.98, 1.0) * uW.z;
    }
    gl_FragColor = vec4(c * uTint * uIntensity, 1.0);
  }
`;

/** HDRI: kesilgan o'rtacha yorqinlik (kenglik og'irligi bilan) → normallashtirish, eng yorug' nuqta azimuti */
function analyzeHdr(tex) {
  const { width: w, height: h, data } = tex.image;
  const f = THREE.DataUtils.fromHalfFloat;
  const lum = new Float32Array(w * h);
  const wy = new Float32Array(h);
  let best = -1;
  let bx = 0;
  let wsum = 0;
  let mean = 0;
  for (let y = 0; y < h; y++) {
    wy[y] = Math.cos(((y + 0.5) / h - 0.5) * Math.PI);
    wsum += wy[y] * w;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = 0.2126 * f(data[i]) + 0.7152 * f(data[i + 1]) + 0.0722 * f(data[i + 2]);
      lum[y * w + x] = l;
      mean += l * wy[y];
      if (l > best) {
        best = l;
        bx = x;
      }
    }
  }
  mean /= wsum;
  // qaynoq nuqtalar (quyosh) shader'dagidek kesilgan holda o'rtacha
  let sum = 0;
  const cap = mean * 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum += Math.min(lum[y * w + x], cap) * wy[y];
  const avg = sum / wsum;
  return { k: 0.55 / Math.max(avg, 1e-4), az: ((bx + 0.5) / w - 0.5) * Math.PI * 2 };
}
