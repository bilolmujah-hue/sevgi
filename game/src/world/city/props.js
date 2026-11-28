import * as THREE from 'three';
import { createRng } from './rng.js';
import { CURB_H } from './layout.js';

// Ko'cha jihozlari (hammasi InstancedMesh: har tur 1–3 draw call):
//  chiroq ustunlari (+ tunda yorug'lik dog'i), chinorlar, skameykalar, urnalar, aviatsiya chiroqlari.

export function createProps(physics, glowTex) {
  const lamps = []; // [x, y, z, yaw, double]
  const trees = []; // [x, y, z, scale]
  const benches = []; // [x, y, z, yaw]
  const bins = []; // [x, y, z]
  const beacons = []; // [x, y, z] — minora tepasidagi qizil chiroqlar
  const rng = createRng(77);

  const api = {
    lamp: (x, z, yaw, y = CURB_H, double = false) => lamps.push([x, y, z, yaw, double]),
    tree: (x, z, s = 1, y = CURB_H) => trees.push([x, y, z, s * rng.range(0.85, 1.15)]),
    bench: (x, z, yaw, y = CURB_H) => benches.push([x, y, z, yaw]),
    bin: (x, z, y = CURB_H) => bins.push([x, y, z]),
    beacon: (x, y, z) => beacons.push([x, y, z]),
    build,
    update: () => {},
    benches,
  };

  function build(scene) {
    const o = new THREE.Object3D();
    const meshes = [];
    const put = (im, i) => {
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    };
    const add = (im, cast = true) => {
      im.castShadow = cast;
      im.receiveShadow = true;
      im.frustumCulled = false; // butun shahar bo'ylab: bounding sphere hisoblanmagan
      scene.add(im);
      meshes.push(im);
      return im;
    };

    // ---------------- chiroqlar
    const metal = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.7, roughness: 0.45 });
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.62) });
    const nHeads = lamps.reduce((s, l) => s + (l[4] ? 2 : 1), 0);
    const pole = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, 7, 6), metal, lamps.length));
    const arm = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1.5), metal, nHeads), false);
    const head = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.1, 0.6), headMat, nHeads), false);
    // Yorug'lik dog'i: yerga yotgan additive quad (real yorug'lik manbai emas: mobil uchun arzon)
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color(1, 0.72, 0.42),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const pools = add(new THREE.InstancedMesh(poolGeo, poolMat, nHeads), false);
    pools.renderOrder = 1;
    // Ho'l asfaltdagi aks izlari: har chiroq ostidan KAMERA tomon cho'zilgan yorug' iz.
    // Burilish vertex shader'da (cameraPosition bo'yicha) hisoblanadi: CPU'ga yuk yo'q.
    const streakMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uIntensity: { value: 0 }, uColor: { value: new THREE.Color(1, 0.7, 0.4) } }]),
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying float vT;
        varying float vX;
        varying float vFade;
        void main() {
          vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec2 d = cameraPosition.xz - c.xz;
          float L = length(d);
          d /= max(L, 0.001);
          vec2 sd = vec2(d.y, -d.x);
          float t = position.y + 0.5;
          float len = clamp(L * 0.55, 2.0, 16.0);
          vec3 wp = vec3(c.x + sd.x * position.x * 1.3 + d.x * t * len, c.y + 0.01, c.z + sd.y * position.x * 1.3 + d.y * t * len);
          vT = t;
          vX = position.x * 2.0;
          vFade = smoothstep(110.0, 35.0, L) * smoothstep(4.0, 12.0, L); // juda yaqinda ham o'chadi
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform float uIntensity;
        uniform vec3 uColor;
        varying float vT;
        varying float vX;
        varying float vFade;
        void main() {
          float a = pow(1.0 - vT, 1.6) * (1.0 - vX * vX) * vFade;
          gl_FragColor = vec4(uColor * uIntensity * a, 1.0);
          #include <fog_fragment>
        }`,
    });
    const streaks = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), streakMat, nHeads), false);
    streaks.renderOrder = 1;
    // Chiroq atrofidagi gal (havodagi tuman ichida porlash): hammasi bitta Points
    const halos = [];

    let h = 0;
    lamps.forEach(([x, y, z, yaw, dbl], i) => {
      o.position.set(x, y + 3.5, z);
      o.rotation.set(0, yaw, 0);
      o.scale.set(1, 1, 1);
      put(pole, i);
      for (const side of dbl ? [1, -1] : [1]) {
        const fx = Math.sin(yaw) * side;
        const fz = Math.cos(yaw) * side;
        o.position.set(x + fx * 0.7, y + 6.95, z + fz * 0.7);
        put(arm, h);
        o.position.set(x + fx * 1.4, y + 6.88, z + fz * 1.4);
        put(head, h);
        o.position.set(x + fx * 1.6, y + 0.02, z + fz * 1.6);
        o.rotation.set(0, yaw, 0);
        o.scale.set(9, 1, 9);
        put(pools, h);
        o.scale.set(1, 1, 1);
        put(streaks, h);
        halos.push(new THREE.Vector3(x + fx * 1.4, y + 6.7, z + fz * 1.4));
        h++;
      }
      physics.addCylinder({ x, y: y + 2, z }, 0.14, 2);
    });
    const haloGeo = new THREE.BufferGeometry().setFromPoints(halos);
    const haloPts = new THREE.Points(
      haloGeo,
      new THREE.PointsMaterial({ map: glowTex, color: new THREE.Color(1, 0.72, 0.42), size: 2.4, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    haloPts.frustumCulled = false;
    haloPts.renderOrder = 3;
    scene.add(haloPts);

    // ---------------- chinorlar (tana + 3 ta barg bo'lagi, har biri har xil rang)
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    {
      const pa = leafGeo.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i);
        const k = 1 + (Math.sin(v.x * 7.1) + Math.sin(v.y * 9.3 + 1) + Math.sin(v.z * 8.7 + 2)) * 0.08;
        pa.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k);
      }
      leafGeo.computeVertexNormals();
    }
    const trunk = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.26, 3.2, 6), new THREE.MeshStandardMaterial({ color: '#6b5a4a', roughness: 1 }), trees.length));
    const leaf = add(new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), trees.length * 3));
    const col = new THREE.Color();
    trees.forEach(([x, y, z, s], i) => {
      o.position.set(x, y + 1.6 * s, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(s);
      put(trunk, i);
      for (let j = 0; j < 3; j++) {
        o.position.set(x + rng.range(-0.8, 0.8) * s, y + (3.6 + j * 0.7 + rng.range(0, 0.4)) * s, z + rng.range(-0.8, 0.8) * s);
        const sc = s * rng.range(1.5, 2.1) * (1 - j * 0.15);
        o.scale.set(sc, sc * rng.range(0.8, 1), sc);
        o.rotation.set(rng.range(0, 3), rng.range(0, 3), 0);
        put(leaf, i * 3 + j);
        col.setHSL(rng.range(0.2, 0.3), rng.range(0.28, 0.45), rng.range(0.16, 0.26));
        leaf.setColorAt(i * 3 + j, col);
      }
      physics.addCylinder({ x, y: y + 1.5, z }, 0.28, 1.5);
    });

    // ---------------- skameykalar
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a35', roughness: 0.75 });
    const benchGeo = new THREE.BoxGeometry(1.9, 0.08, 0.5);
    benchGeo.translate(0, 0.46, 0);
    const back = new THREE.BoxGeometry(1.9, 0.4, 0.06);
    back.translate(0, 0.75, -0.24);
    const legs = new THREE.BoxGeometry(1.7, 0.44, 0.4);
    legs.translate(0, 0.22, 0);
    const benchSeat = add(new THREE.InstancedMesh(benchGeo, wood, benches.length));
    const benchBack = add(new THREE.InstancedMesh(back, wood, benches.length));
    const benchLegs = add(new THREE.InstancedMesh(legs, metal, benches.length));
    benches.forEach(([x, y, z, yaw], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, yaw, 0);
      o.scale.setScalar(1);
      put(benchSeat, i);
      put(benchBack, i);
      put(benchLegs, i);
      physics.addBox({ x, y: y + 0.4, z }, { x: 0.95, y: 0.4, z: 0.28 }, yaw);
    });

    // ---------------- urnalar
    const binMesh = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 8), metal, bins.length));
    bins.forEach(([x, y, z], i) => {
      o.position.set(x, y + 0.375, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      put(binMesh, i);
    });

    // ---------------- aviatsiya chiroqlari (qizil, lipillaydi)
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.2), fog: false });
    const beaconMesh = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.6, 6, 4), beaconMat, Math.max(1, beacons.length)), false);
    beacons.forEach(([x, y, z], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      put(beaconMesh, i);
    });
    beaconMesh.count = beacons.length;

    for (const m of meshes) if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true;
    if (leaf.instanceColor) leaf.instanceColor.needsUpdate = true;

    api.update = (night, t) => {
      headMat.color.setRGB(1, 0.86, 0.62).multiplyScalar(0.6 + night * 5);
      poolMat.opacity = night * 0.4;
      pools.visible = night > 0.02;
      streakMat.uniforms.uIntensity.value = night * 0.5;
      streaks.visible = night > 0.02;
      haloPts.material.opacity = night * 0.5;
      haloPts.visible = night > 0.02;
      beaconMesh.visible = t % 1.6 < 0.6;
    };

    return { lampCount: lamps.length, treeCount: trees.length };
  }

  return api;
}
