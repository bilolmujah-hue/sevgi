import * as THREE from 'three';
import { createPostFx as low } from './low.js';
import { atLeastHigh } from './quality.js';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  VignetteEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  SMAAPreset,
  LUT3DEffect,
  LookupTexture,
  DepthOfFieldEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

// Postprocessing (pmndrs + N8AO):
//  Past:   composer yo'q, renderer o'zi AgX qiladi
//  O'rta:  (telefon) yumshoq bloom + AgX filmic + LUT rang grading + vignette — faqat arzonlari
//  Yuqori: + N8AO (yarim o'lchamda, yumshoq soyalanish) + SMAA
//  Ultra:  + N8AO kichik radius (kontakt soyalar) ko'proq namuna bilan + yengil DOF (uzoq fon xiralashadi)
// Tone mapping AgX: ACES'dan tabiiyroq (yorug' ranglar "kuymaydi", oq balans buzilmaydi).

export function createPostFx(renderer, scene, camera, quality) {
  if (!quality.postprocessing) return low(renderer,scene,camera);

  // Tone mapping oxirgi effektda qilinadi, renderer o'zi qilmaydi
  renderer.toneMapping = THREE.NoToneMapping;

  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    // MSAA ISHLATILMAYDI: HalfFloat + MSAA bilan tunda (additive HDR materiallar) kadr butunlay
    // oq bo'lib qoldi (sinab ko'rildi). Yuqori rejimda o'rniga SMAA.
    multisampling: 0,
  });
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const high = atLeastHigh(quality);
  const ultra = quality.rank >= 3;

  // ---------------- AO (Yuqori/Ultra)
  let ao = null;
  if (high && !new URLSearchParams(location.search).has('noao')) {
    ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
    const c = ao.configuration;
    c.aoRadius = ultra ? 1.6 : 2.6; // metr: Ultra'da kichik — devor/oyoq ostida kontakt soyalar
    c.distanceFalloff = 1.0;
    c.intensity = ultra ? 2.6 : 2.2;
    c.color = new THREE.Color(0.03, 0.035, 0.05);
    c.gammaCorrection = false; // keyingi EffectPass sRGB ga o'tkazadi
    ao.setQualityMode('Performance');
    c.halfRes = true;
    // shaffof narsalarni (barg, oyna) ikkinchi marta chizmaydi: o'rnatilgan grafikada ~5 ms
    ao.autoDetectTransparency = false;
    c.transparencyAware = false;
    c.aoSamples = ultra ? 10 : 8; // byudjet: AO ≤ ~2 ms (RTX 3050 da o'lchangan)
    c.denoiseSamples = 4;
    c.denoiseRadius = 8;
    composer.addPass(ao);
  }

  // ---------------- DOF (faqat Ultra, juda yengil: faqat uzoq fon)
  let dof = null;
  let dofPass = null;
  const dbg = new URLSearchParams(location.search);
  if (ultra && !dbg.has('nodof')) {
    dof = new DepthOfFieldEffect(camera, { focusDistance: 6, focusRange: 60, bokehScale: 1.4, resolutionScale: 0.33 });
    dofPass = new EffectPass(camera, dof);
    composer.addPass(dofPass);
  }

  // ---------------- asosiy effektlar (bitta pass)
  const bloom = new BloomEffect({
    mipmapBlur: true,
    luminanceThreshold: 0.85,
    luminanceSmoothing: 0.3,
    intensity: 0.6,
    radius: 0.62,
    levels: high ? 6 : 5,
  });
  const vignette = new VignetteEffect({ offset: 0.35, darkness: 0.42 });
  const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
  const lut = new LUT3DEffect(makeGradeLut(), { inputColorSpace: THREE.SRGBColorSpace });

  const effects = [bloom, toneMapping, lut, vignette];
  if (high) effects.unshift(new SMAAEffect({ preset: ultra ? SMAAPreset.HIGH : SMAAPreset.MEDIUM }));
  const effectPass = new EffectPass(camera, ...effects);
  composer.addPass(effectPass);

  return {
    enabled: true,
    composer,
    render: (dt) => composer.render(dt),
    setSize: (w, h) => composer.setSize(w, h, false),
    /** Kun/tun: tunda neon kuchliroq porlaydi (haddan oshmasin) */
    setBloom(intensity, threshold) {
      bloom.intensity = intensity * 0.75;
      bloom.luminanceMaterial.threshold = threshold;
    },
    /** FPS past: qimmat effektni o'chirish (avval DOF, keyin AO). Biror narsa o'chirilsa true */
    shed() {
      if (dofPass?.enabled) {
        dofPass.enabled = false;
        console.info("[grafika] FPS past: DOF o'chirildi");
        return true;
      }
      if (ao?.enabled) {
        ao.enabled = false;
        console.info("[grafika] FPS past: AO o'chirildi");
        return true;
      }
      return false;
    },
    /** DOF: kameradan personajgacha masofa */
    setFocus(d) {
      if (dof) dof.cocMaterial.focusDistance += (d - dof.cocMaterial.focusDistance) * 0.2;
    },
    setCamera(c) {
      renderPass.mainCamera = c;
      effectPass.mainCamera = c;
      if (ao) ao.camera = c;
    },
    /** Interyerga kirganda boshqa sahna chiziladi (EffectPass.scene — o'zining ekran sahnasi, tegilmaydi) */
    setScene(sc) {
      renderPass.mainScene = sc;
      effectPass.mainScene = sc;
      if (ao) {
        ao.scene = sc;
        // interyerda chuqurlikni yorug'lik hajmi beradi: ekran AO faqat mayda tegish joylarini to'ldiradi
        const ichki = sc !== scene, c = ao.configuration;
        c.aoRadius = ichki ? 0.35 : ultra ? 1.6 : 2.6;
        c.intensity = ichki ? 1.1 : ultra ? 2.6 : 2.2;
      }
    },
  };
}

/**
 * Yengil rang grading LUT'i (sRGB, 32³): yumshoq S-egri (kontrast), +10% to'yinganlik,
 * soyalar biroz salqin (moviy-yashil), yorug' joylar biroz iliq. Kino uslubi, lekin tabiiy.
 */
function makeGradeLut(size = 32) {
  const lut = LookupTexture.createNeutral(size);
  const d = lut.image.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    const s = (x) => x + (x * x * (3 - 2 * x) - x) * 0.45; // S-egri
    r = s(r);
    g = s(g);
    b = s(b);
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = l + (r - l) * 1.18;
    g = l + (g - l) * 1.18;
    b = l + (b - l) * 1.18;
    const sh = (1 - l) ** 2;
    const hi = l * l;
    r += -0.004 * sh + 0.022 * hi;
    g += 0.004 * sh + 0.008 * hi;
    b += 0.006 * sh - 0.016 * hi;
    d[i] = Math.min(1, Math.max(0, r));
    d[i + 1] = Math.min(1, Math.max(0, g));
    d[i + 2] = Math.min(1, Math.max(0, b));
  }
  lut.needsUpdate = true;
  return lut;
}
