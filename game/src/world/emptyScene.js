import * as THREE from 'three';

// 0-bosqich: bo'sh sahna. Shom osmoni (gradient shader), yer, quyosh va
// bitta aylanadigan kub. 1-bosqichda Toshkent Siti bilan almashtiriladi.

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // har doim eng uzoqda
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

export function createEmptyScene(quality) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000);
  camera.position.set(6, 3.2, 8);

  const sunDir = new THREE.Vector3(-0.6, 0.32, -1).normalize();
  const horizon = new THREE.Color('#ff9a62');

  // Osmon
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#2b3a7a') },
        uHorizon: { value: horizon },
        uBottom: { value: new THREE.Color('#3a2a3a') },
        uSunColor: { value: new THREE.Color('#ffb070') },
        uSunDir: { value: sunDir },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  scene.fog = new THREE.Fog(horizon.clone().lerp(new THREE.Color('#2b3a7a'), 0.3), 40, 400);

  // Yorug'lik
  scene.add(new THREE.HemisphereLight('#b4c6ff', '#6a4a38', 1.4));
  const sun = new THREE.DirectionalLight('#ffc08a', 2.6);
  sun.position.copy(sunDir).multiplyScalar(40); // osmondagi quyosh bilan bir yo'nalishda
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 100 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(sun);

  // Yer
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(300, 48),
    new THREE.MeshStandardMaterial({ color: '#5b5862', roughness: 0.92 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Kub (sahna jonli ekanini ko'rsatadi)
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.6, 1.6),
    new THREE.MeshStandardMaterial({
      color: '#19b3c4',
      roughness: 0.35,
      metalness: 0.2,
      emissive: '#ffb648',
      emissiveIntensity: 0.08,
    }),
  );
  cube.position.y = 1.4;
  cube.castShadow = true;
  scene.add(cube);

  const target = new THREE.Vector3(0, 1.2, 0);

  function update(dt, t) {
    cube.rotation.y += dt * 0.6;
    cube.rotation.x = Math.sin(t * 0.5) * 0.3;
    cube.position.y = 1.4 + Math.sin(t * 1.2) * 0.15;
    // Kamera sekin aylanadi
    const a = t * 0.08 + 2.4; // boshida quyosh yon tomonda: kub yoritilgan ko'rinadi
    camera.position.set(Math.cos(a) * 9, 3.2, Math.sin(a) * 9);
    camera.lookAt(target);
    sky.position.copy(camera.position);
  }

  return { scene, camera, update };
}
