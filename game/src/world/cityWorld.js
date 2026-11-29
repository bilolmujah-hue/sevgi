import * as THREE from 'three';
import { createSky } from './sky.js';
import { createCity } from './city/index.js';
import { createTraffic } from './traffic/index.js';

// O'yin dunyosi: osmon + Toshkent Siti + ko'cha hayoti.
// (Keyingi bosqichlarda boshqa tumanlar zona sifatida qo'shiladi.)

export function createCityWorld(physics, quality, renderer, tod) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1600);
  const sky = createSky(scene, renderer, quality, tod);
  const city = createCity(scene, { physics, renderer, quality, tod });

  let focus = null; // o'yinchi pozitsiyasi (oxirgi kadr)
  const traffic = createTraffic(scene, { physics, quality, glowTex: city.glow, getPlayer: () => focus, camera });

  function update(dt, t, playerPos) {
    focus = playerPos;
    sky.update(camera, playerPos, t);
    city.update(dt, t);
    traffic.update(dt, tod.state.night);
  }

  return { scene, camera, sky, city, traffic, spawn: city.spawn, update };
}
