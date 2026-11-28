import * as THREE from 'three';

// Balandlikka bog'liq tuman (height fog): pastda quyuqroq, osmono'parlar tepasida siyrakroq.
// three.js ning fog chunk'larini global almashtiramiz: hamma standart materiallar avtomatik
// oladi, alohida shader yozish shart emas. Material kompilyatsiya qilinishidan OLDIN import qiling.

const HEIGHT_FALLOFF = '0.028'; // m^-1: qancha tez siyraklashadi
const HEIGHT_MIX = '0.7'; // 0 = oddiy tuman, 1 = to'liq balandlikka bog'liq

let installed = false;

export function installHeightFog() {
  if (installed) return;
  installed = true;

  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogHeight;
#endif`;

  // Kamera fazosidan dunyo balandligiga: viewMatrix qattiq (aylanish + siljish)
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogHeight = ( transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) ).y;
#endif`;

  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogHeight;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;

  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  float fogHeightK = exp( - max( vFogHeight, 0.0 ) * ${HEIGHT_FALLOFF} );
  fogFactor *= mix( 1.0, fogHeightK, ${HEIGHT_MIX} );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
}
