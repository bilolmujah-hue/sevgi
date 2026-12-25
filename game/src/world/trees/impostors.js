import * as THREE from 'three';

// Uzoqdagi daraxtlar uchun impostor: har variant 8 yo'nalishdan bitta atlasga chiziladi
// (yuklanish paytida, brauzerda). O'yinda uzoq daraxt = kameraga buriladigan bitta kvadrat,
// ko'rish burchagiga qarab atlasdan to'g'ri katak tanlanadi. Hammasi BITTA draw call.

const VIEWS = 8;

/**
 * variants: [{ meshes: [Mesh, Mesh] (shox + barg, balandlik 1 ga normallangan) }]
 * Qaytaradi: { texture, cols, rows, sizes: [S] (har variant kvadrat o'lchami, balandlik birligida) }
 */
export function bakeImpostors(renderer, variants, { tile = 64 } = {}) {
  const count = variants.length * VIEWS;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const rt = new THREE.WebGLRenderTarget(cols * tile, rows * tile, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#4a4030', 1.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
  sun.position.set(0.4, 1, 0.8);
  scene.add(sun);
  const group = new THREE.Group();
  scene.add(group);
  const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, 0.01, 20);

  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevTone = renderer.toneMapping;
  const prevShadow = renderer.shadowMap.enabled;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, false);
  const prevVp = renderer.getViewport(new THREE.Vector4());
  const prevSc = renderer.getScissor(new THREE.Vector4());
  renderer.setScissorTest(true);

  const sizes = [];
  variants.forEach((v, vi) => {
    // Kvadrat o'lchami: balandlik (1) yoki toj diametri, qaysi kattaroq bo'lsa (+ chet)
    let R = 0;
    for (const m of v.meshes) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i)));
    }
    const S = Math.max(1, 2 * R) * 1.06;
    sizes.push(S);
    cam.left = -S / 2;
    cam.right = S / 2;
    cam.top = S;
    cam.bottom = 0;
    cam.position.set(0, 0, 10);
    cam.lookAt(0, 0, 0);
    cam.position.set(0, 0, 10);
    cam.updateProjectionMatrix();
    group.clear();
    for (const m of v.meshes) group.add(m);
    for (let k = 0; k < VIEWS; k++) {
      group.rotation.y = -(k * Math.PI * 2) / VIEWS; // kamera daraxt atrofida +k·45° da turgandek
      const t = vi * VIEWS + k;
      const x = (t % cols) * tile;
      const y = Math.floor(t / cols) * tile;
      renderer.setViewport(x, y, tile, tile);
      renderer.setScissor(x, y, tile, tile);
      renderer.render(scene, cam);
    }
  });

  renderer.setScissorTest(false);
  renderer.setViewport(prevVp); // aks holda keyingi kadrlar ekranning bir burchagiga chiziladi
  renderer.setScissor(prevSc);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.toneMapping = prevTone;
  renderer.shadowMap.enabled = prevShadow;
  group.clear();
  return { texture: rt.texture, cols, rows, sizes, target: rt };
}

/** Impostorlar uchun InstancedMesh (kameraga buriladigan kvadratlar) */
export function createImpostorMesh(atlas, maxCount) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(maxCount), 1));
  geo.setAttribute('aYaw', new THREE.InstancedBufferAttribute(new Float32Array(maxCount), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null }, uGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) }, uLight: { value: new THREE.Color(1, 1, 1) } }]),
    fog: true,
    transparent: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aTile;
      attribute float aYaw;
      uniform vec2 uGrid;
      varying vec2 vUv;
      void main() {
        vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float S = length(instanceMatrix[1].xyz);
        vec3 toCam = cameraPosition - center;
        toCam.y = 0.0;
        vec3 fwd = normalize(toCam + vec3(1e-4, 0.0, 0.0));
        vec3 right = vec3(fwd.z, 0.0, -fwd.x);
        vec3 wp = center + right * position.x * S + vec3(0.0, position.y * S, 0.0);
        float ang = atan(fwd.x, fwd.z) - aYaw;
        float idx = mod(floor(ang / (6.2831853 / 8.0) + 0.5), 8.0);
        float t = aTile * 8.0 + idx;
        vec2 cell = vec2(mod(t, uGrid.x), floor(t / uGrid.x));
        vUv = (cell + uv) / uGrid;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D uAtlas;
      uniform vec3 uLight;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(uAtlas, vUv);
        if (c.a < 0.5) discard;
        gl_FragColor = vec4(c.rgb * uLight, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uAtlas.value = atlas.texture;
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}
