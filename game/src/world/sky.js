import * as THREE from 'three';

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
      vec3 cell = floor(d * 260.0);
      float st = hash(cell);
      float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 40.0);
      col += vec3(step(0.9965, st) * tw * uNight * smoothstep(0.0, 0.25, h) * 0.9);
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
    const R = { ultra: 60, high: 45 }[quality.id] ?? 30; // soya qamrovi (m): o'yinchi atrofida
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);

  const moon = new THREE.DirectionalLight('#8fa6ff', 0);
  scene.add(moon, moon.target);

  // PBR aks uchun env-map: osmonni alohida sahnada PMREM'ga aylantiramiz.
  // Har 0.5 o'yin soatida (≈1 real daqiqa) yangilanadi. Past rejimda o'chiq.
  const useEnv = quality.id !== 'low';
  const pmrem = useEnv ? new THREE.PMREMGenerator(renderer) : null;
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  let envRT = null;
  let envHour = -99;

  function refreshEnv(hour) {
    if (!pmrem) return;
    let dh = Math.abs(hour - envHour);
    dh = Math.min(dh, 24 - dh);
    if (dh < 0.5) return;
    envHour = hour;
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 1, 2000);
    scene.environment = envRT.texture;
    old?.dispose();
  }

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
    hemi.intensity = s.hemiIntensity;

    sun.color.copy(s.sunColor);
    sun.intensity = s.sunIntensity;
    sun.visible = s.sunIntensity > 0.01;
    moon.intensity = 0.35 * s.night;
    moon.visible = s.night > 0.01;

    dome.position.copy(camera.position);
    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(s.sunDir, 140);
      moon.target.position.copy(focus);
      moon.position.copy(focus).addScaledVector(s.moonDir, 80);
    }

    refreshEnv(s.hour);
  }

  return { sun, moon, hemi, update };
}
