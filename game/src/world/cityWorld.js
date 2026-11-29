import * as THREE from 'three';
import { createSky } from './sky.js';
import { createCity } from './city/index.js';
import { createTraffic } from './traffic/index.js';
import { createPeople } from './people/index.js';

// O'yin dunyosi: osmon + Toshkent Siti + ko'cha hayoti.
// (Keyingi bosqichlarda boshqa tumanlar zona sifatida qo'shiladi.)

export function createCityWorld(physics, quality, renderer, tod, { npcModels = null, animGltf = null, npcGenders = ['f'] } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1600);
  const sky = createSky(scene, renderer, quality, tod);
  const city = createCity(scene, { physics, renderer, quality, tod });

  let focus = null; // o'yinchi pozitsiyasi (oxirgi kadr)
  const traffic = createTraffic(scene, { physics, quality, glowTex: city.glow, getPlayer: () => focus, camera });
  const people = createPeople(scene, { physics, quality, blocks: city.blocks, benches: city.benches, models: npcModels, animGltf, getPlayer: () => focus, camera, genders: npcGenders });

  function update(dt, t, playerPos) {
    focus = playerPos;
    sky.update(camera, playerPos, t);
    city.update(dt, t);
    city.trees.update(dt, camera, tod);
    city.ground.update(dt, camera);
    traffic.update(dt, tod.state.night);
    people.update(dt);
  }

  return { scene, camera, sky, city, traffic, people, spawn: city.spawn, update, ready: city.ready };
}
