import * as THREE from 'three';
import { createSky } from './sky.js';
import { createCity } from './city/index.js';

// O'yin dunyosi: osmon + Toshkent Siti. (Keyingi bosqichlarda boshqa tumanlar zona sifatida qo'shiladi.)

export function createCityWorld(physics, quality, renderer, tod) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1600);
  const sky = createSky(scene, renderer, quality, tod);
  const city = createCity(scene, { physics, renderer, quality, tod });

  function update(dt, t, focus) {
    sky.update(camera, focus, t);
    city.update(dt, t);
  }

  return { scene, camera, sky, city, spawn: city.spawn, update };
}
