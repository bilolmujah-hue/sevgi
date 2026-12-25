import * as THREE from 'three';

export function createPostFx(renderer,scene,camera) {
  renderer.toneMapping = THREE.AgXToneMapping;
  return {
    enabled: false,
    render: () => renderer.render(scene, camera),
    setSize() {},
    setBloom() {},
    setFocus() {},
    shed: () => false,
    setScene(sc) {
      scene = sc;
    },
    setCamera(c) {
      camera = c;
    },
  };
}
