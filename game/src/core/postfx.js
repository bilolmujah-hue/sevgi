import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  VignetteEffect,
  ToneMappingEffect,
  ToneMappingMode,
  HueSaturationEffect,
} from 'postprocessing';

// Postprocessing (pmndrs): hamma effektlar BITTA EffectPass'da birlashadi, mobil uchun tejamli.
//  O'rta:  bloom + rang sozlash + vignette + ACES
//  Yuqori: + MSAA (4x)
//  Past:   composer yo'q, renderer o'zi ACES qiladi (neon nuri keyin sprite bilan soxtalashtiriladi)

export function createPostFx(renderer, scene, camera, quality) {
  if (!quality.postprocessing) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    return {
      enabled: false,
      render: () => renderer.render(scene, camera),
      setSize() {},
      setBloom() {},
      setCamera(c) {
        camera = c;
      },
    };
  }

  // Tone mapping oxirgi effektda qilinadi, renderer o'zi qilmaydi
  renderer.toneMapping = THREE.NoToneMapping;

  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: quality.id === 'high' ? 4 : 0,
  });
  const renderPass = new RenderPass(scene, camera);

  const bloom = new BloomEffect({
    mipmapBlur: true,
    luminanceThreshold: 0.75,
    luminanceSmoothing: 0.25,
    intensity: 0.8,
    radius: 0.7,
    levels: quality.id === 'high' ? 6 : 5,
  });
  const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.55 });
  // Rang sozlash: biroz to'yinganroq. Kontrast bu yerda QO'LLANMAYDI: chiziqli HDR fazoda
  // u qorong'i qiymatlarni manfiyga tushiradi va ACES ularni qop-qora qiladi (sinab ko'rildi).
  // Kontrast/rang uslubi keyin tone mapping'dan keyin LUT bilan beriladi.
  const saturation = new HueSaturationEffect({ saturation: 0.12 });
  const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

  const effectPass = new EffectPass(camera, bloom, saturation, vignette, toneMapping);
  composer.addPass(renderPass);
  composer.addPass(effectPass);

  return {
    enabled: true,
    composer,
    render: (dt) => composer.render(dt),
    setSize: (w, h) => composer.setSize(w, h, false),
    /** Kun/tun: tunda neon kuchliroq porlaydi */
    setBloom(intensity, threshold) {
      bloom.intensity = intensity;
      bloom.luminanceMaterial.threshold = threshold;
    },
    setCamera(c) {
      renderPass.mainCamera = c;
      effectPass.mainCamera = c;
    },
  };
}
