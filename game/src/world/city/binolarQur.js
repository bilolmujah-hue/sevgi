import { detal } from '../../core/detal.js';
import { keyin } from '../../core/navbat.js';
import * as THREE from 'three';
import { kafe, teleminora, gumbaz } from './binolar.js';
import { granitTex } from './jihoz.js';
import { loadPbr, applyPbr } from './pbr.js';
import { CURB_H } from './layout.js';

// binolar.js geometriyasini sahnaga qo'yadi: materiallar, tungi yorug'lik, uzoqdan ko'rinish.

/** Vertex rang × uniform yorug'lik: ichki chiroq (kafe) yoki tungi bezak yorug'i (minora, gumbaz) */
function ozNur(mat, uniform, k = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNur = uniform;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uNur;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * uNur * ${k.toFixed(2)};`)
      // uzoqdagi ramzlar tumanda butunlay yo'qolib ketmasin
      .replace('#include <fog_fragment>', mat.userData.uzoq ? THREE.ShaderChunk.fog_fragment.replaceAll('vFogDepth', '(vFogDepth * 0.42)') : '#include <fog_fragment>');
  };
  mat.customProgramCacheKey = () => `oznur-${k}-${!!mat.userData.uzoq}`;
  return mat;
}

const std = (o, uzoq = false) => Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), { userData: { uzoq } });

export function createBinolar(scene, { quality, kafeJoy }) {
  const uIch = { value: new THREE.Color() };
  const uMinora = { value: new THREE.Color() };
  const uMinoraNur = { value: new THREE.Color() };
  const uBino = { value: new THREE.Color() };
  const uKoshin = { value: new THREE.Color() };
  const uBinoNur = { value: new THREE.Color() };
  const nur = new THREE.MeshBasicMaterial({ vertexColors: true });
  const oyna = new THREE.MeshStandardMaterial({ color: '#11161a', roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 });
  const mats = {
    gisht: std({ roughness: 0.85 }),
    tosh: std({ roughness: 0.7 }),
    granit: std({ map: granitTex(), roughness: 0.65 }),
    temir: std({ roughness: 0.42, metalness: 0.5 }),
    jez: std({ roughness: 0.25, metalness: 0.9 }),
    oyna,
    ich: ozNur(std({ roughness: 0.7, side: THREE.DoubleSide }), uIch),
    nur,
    minora: ozNur(std({ roughness: 0.5, metalness: 0.2 }, true), uMinora),
    minoraNur: ozNur(std({ roughness: 0.4 }, true), uMinoraNur),
    bino: ozNur(std({ roughness: 0.8 }, true), uBino),
    koshin: ozNur(std({ roughness: 0.22, metalness: 0.15 }, true), uKoshin),
    binoNur: ozNur(std({ roughness: 0.6 }, true), uBinoNur),
    oltin: std({ roughness: 0.25, metalness: 0.9 }),
  };
  keyin(() => loadPbr('a5/gisht', quality)).then((s) => {
    applyPbr(mats.gisht, s, { repeat: 1, color: '#ffffff', yorug: 1.25 });
    if (quality.rank >= 2) detal(mats.gisht, { tur: 'tosh', k: 9, kuch: 0.4, rang: 0.2 });
  });
  keyin(() => loadPbr('white_plaster_02', quality)).then((s) => applyPbr(mats.tosh, s, { repeat: 1, color: '#ffffff', yorug: 2.6 }));

  const qoy = (bolak, [x, y, z], yaw, k, soya) => {
    for (const [m, g] of bolak) {
      const o = new THREE.Mesh(g, mats[m]);
      o.position.set(x, y, z);
      o.rotation.y = yaw;
      o.scale.setScalar(k);
      o.castShadow = soya && !['oyna', 'nur', 'ich'].includes(m);
      o.receiveShadow = soya;
      if (m === 'oyna') o.renderOrder = 2;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
      o.name = `bino-${m}`;
      scene.add(o);
    }
  };
  for (const j of kafeJoy) qoy(kafe(), [j.x, CURB_H, j.z], Math.atan2(j.nx, j.nz), 1, true);
  // Bulvarning g'arbiy oxiri (quyosh botadigan tomon): gumbaz va uning ortida teleminora (26)
  qoy(gumbaz(), [-318, 0, -14], Math.PI / 2, 0.95, false);
  qoy(teleminora(), [-470, 0, 34], 0.4, 0.62, false);

  return {
    update(night, t) {
      uIch.value.setRGB(1, 0.84, 0.64).multiplyScalar(0.78 + night * 0.3);
      nur.color.setScalar(1.5 + night * 1.5);
      uMinora.value.setRGB(0.16, 0.15, 0.62).multiplyScalar(night);
      uMinoraNur.value.setRGB(1, 0.95, 1.1).multiplyScalar(0.02 + night * (1.7 + 0.25 * Math.sin(t * 0.7)));
      uBino.value.setRGB(1, 0.72, 0.4).multiplyScalar(night * 0.5);
      uKoshin.value.setRGB(0.5, 0.95, 1).multiplyScalar(night * 0.55);
      uBinoNur.value.setRGB(1, 0.75, 0.45).multiplyScalar(night * 2.2);
    },
  };
}
