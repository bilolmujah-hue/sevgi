import * as THREE from 'three';

// Shom osmoni (gradient shader), tuman, quyosh va atrof yorug'ligi.
// 2-qadamda kun/tun tizimi shu yerga ulanadi.

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop, uHorizon, uBottom, uSunColor, uSunDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = h >= 0.0
      ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.5))
      : mix(uHorizon, uBottom, pow(clamp(-h * 4.0, 0.0, 1.0), 0.6));
    float s = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * (pow(s, 8.0) * 0.35 + pow(s, 80.0) * 0.8 + smoothstep(0.9993, 0.9997, s) * 4.0);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSky(scene, quality) {
  const sunDir = new THREE.Vector3(-0.6, 0.32, -1).normalize();
  const horizon = new THREE.Color('#ff9a62');
  const top = new THREE.Color('#2b3a7a');

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: top },
        uHorizon: { value: horizon },
        uBottom: { value: new THREE.Color('#3a2a3a') },
        uSunColor: { value: new THREE.Color('#ffb070') },
        uSunDir: { value: sunDir },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  scene.add(dome);

  scene.fog = new THREE.Fog(horizon.clone().lerp(top, 0.3), 40, 400);
  scene.add(new THREE.HemisphereLight('#b4c6ff', '#6a4a38', 1.4));

  const sun = new THREE.DirectionalLight('#ffc08a', 2.6);
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 120 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);

  /** Osmon kameraga ergashadi, soya kamerasi esa o'yinchiga */
  function update(camera, focus) {
    dome.position.copy(camera.position);
    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 60);
    }
  }

  return { sun, sunDir, update };
}
