import * as THREE from 'three';

// Ho'l yo'lak (A5 26): tunda fonar va vitrina yorug'i plitkaga tushadi va cho'zilib aks etadi.
// Kameraga eng yaqin N yorug'lik shaderda hisoblanadi (GGX: qiya qaraganda iz o'zi cho'ziladi),
// alohida yorug'lik manbai yoki aks tekstura yo'q. Yo'lak va asfalt bitta uniform to'plamini bo'lishadi.

const RANG = { fonar: new THREE.Color(1, 0.56, 0.27), vitrina: new THREE.Color(1, 0.62, 0.35) };

export function createHolYer(quality) {
  const N = (quality?.rank ?? 1) >= 2 ? 18 : (quality?.rank ?? 1) === 1 ? 10 : 5;
  const u = {
    uYorug: { value: Array.from({ length: N }, () => new THREE.Vector4(0, -100, 0, 0)) }, // xyz, radius (vitrina > 0.5)
    uYorugR: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uHol: { value: 0 },
  };
  let list = [];
  let last = 0;

  function qoll(material, k = 1) {
    const oldin = material.onBeforeCompile;
    material.onBeforeCompile = (sh, r) => {
      oldin?.call(material, sh, r);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunyo;').replace('#include <project_vertex>', '#include <project_vertex>\n vDunyo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vDunyo;
          uniform vec4 uYorug[${N}];
          uniform vec3 uYorugR[${N}];
          uniform float uHol;`)
        // ho'l tosh to'qroq va silliqroq
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float hol = uHol * ${k.toFixed(2)};
          diffuseColor.rgb *= 1.0 - 0.45 * hol;
          roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.42, 0.16, 0.5), hol);`)
        .replace('#include <opaque_fragment>', `if (hol > 0.01) {
            vec3 hN = inverseTransformDirection(normal, viewMatrix);
            hN = normalize(mix(vec3(0.0, 1.0, 0.0), hN, 0.55));
            vec3 hV = normalize(cameraPosition - vDunyo);
            float a = max(roughnessFactor * roughnessFactor, 0.02);
            vec3 sp = vec3(0.0), df = vec3(0.0);
            for (int i = 0; i < ${N}; i++) {
              vec3 L = uYorug[i].xyz - vDunyo;
              float R = uYorug[i].w;
              // katta manba (vitrina): aks nuriga eng yaqin nuqtasi
              vec3 rr = reflect(-hV, hN);
              vec3 c = dot(L, rr) * rr - L;
              vec3 Ls = L + c * clamp(R / max(length(c), 0.001), 0.0, 1.0);
              float d2 = dot(L, L) + 0.4;
              vec3 l = normalize(Ls), h = normalize(l + hV);
              float nh = max(dot(hN, h), 0.0), nl = max(dot(hN, l), 0.0), vh = max(dot(hV, h), 0.0);
              float a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0;
              float D = a2 / (3.1416 * q * q);
              float aa = min(a + R * 0.12, 1.0);
              D *= (a * a) / (aa * aa); // manba kattalashganda energiya saqlanadi
              float F = 0.04 + 0.96 * pow(1.0 - vh, 5.0);
              float so = 1.0 / (1.0 + d2 * 0.012);
              sp += uYorugR[i] * D * F * nl * so * 0.34;
              df += uYorugR[i] * max(dot(hN, normalize(L)), 0.0) / d2;
            }
            outgoingLight += (min(sp, vec3(3.0)) + df * diffuseColor.rgb * 3.4) * hol;
          }
          #include <opaque_fragment>`);
    };
    const kalit = material.customProgramCacheKey?.bind(material);
    material.customProgramCacheKey = () => `${kalit ? kalit() : ''}-hol-${N}-${k}`;
    material.needsUpdate = true;
  }

  return {
    qoll,
    /** fonarlar: [[x,y,z]], vitrinalar: [[x,y,z]] */
    manba(fonarlar, vitrinalar) {
      list = [...fonarlar.map(([x, y, z]) => ({ x, y, z, r: 0.12, k: 1, c: RANG.fonar })), ...vitrinalar.map(([x, y, z]) => ({ x, y, z, r: 1.3, k: 0.55, c: RANG.vitrina }))];
    },
    update(night, camera, t) {
      u.uHol.value = Math.min(1, night * 1.05);
      if (night < 0.01 || !camera || (t - last < 0.15 && t > last)) return;
      last = t;
      const { x: cx, z: cz } = camera.position;
      const e = camera.matrixWorld.elements;
      const [fx, fz] = [-e[8], -e[10]];
      for (const o of list) {
        const [dx, dz] = [o.x - cx, o.z - cz];
        const d = Math.hypot(dx, dz);
        const old = (dx * fx + dz * fz) / (d + 0.01);
        o.s = d * (old < -0.2 && d > 7 ? 3 : 1.25 - 0.25 * old) * (o.r > 1 ? 1.15 : 1);
      }
      const yaqin = list.sort((a, b) => a.s - b.s).slice(0, N);
      const chet = yaqin.length === N ? yaqin[N - 1].s : 1e3;
      yaqin.forEach((o, i) => {
        u.uYorug.value[i].set(o.x, o.y, o.z, o.r);
        // ro'yxat chetidagilar asta so'nadi: almashganda sakramaydi
        u.uYorugR.value[i].set(o.c.r, o.c.g, o.c.b).multiplyScalar(6.5 * o.k * Math.min(1, Math.max(0, (chet - o.s) / (chet * 0.3))));
      });
    },
  };
}
