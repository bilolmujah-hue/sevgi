import { keyin } from '../core/navbat.js';
import * as THREE from 'three';
import { createSky } from './sky.js';
import { createCity } from './city/index.js';
import { createTraffic } from './traffic/index.js';
import { createPeople } from './people/index.js';
import { createCarRenderer } from '../vehicles/render.js';
import { createParked } from '../vehicles/parked.js';

// O'yin dunyosi: osmon + Toshkent Siti + ko'cha hayoti.
// (Keyingi bosqichlarda boshqa tumanlar zona sifatida qo'shiladi.)

export function createCityWorld(physics, quality, renderer, tod, { avatarLib = null, animGltf = null, npcGenders = ['f'] } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1600);
  const sky = createSky(scene, renderer, quality, tod);
  const city = createCity(scene, { physics, renderer, quality, tod });

  keyin(() => city.ready); // daraxtlar ham shahar tayyorligiga kiradi
  let focus = null; // o'yinchi pozitsiyasi (oxirgi kadr; mashinada bo'lsa — mashina)
  let extraObstacles = null; // vehicles: qoldirilgan va sherik mashinalari
  const parkedDensity = quality.rank >= 2 ? 1 : quality.rank === 1 ? 0.75 : 0.5;
  const carRenderer = createCarRenderer(scene, { maxCars: quality.cars + 8 + 260, glowTex: city.glow, shadows: quality.shadows, quality });
  const traffic = createTraffic(scene, {
    physics,
    quality,
    renderer: carRenderer,
    camera,
    getObstacles: () => {
      const list = focus ? [{ x: focus.x, z: focus.z, r: 0.4 }] : [];
      return extraObstacles ? extraObstacles(list) : list;
    },
  });
  const parked = createParked({ physics, renderer: carRenderer, lanes: traffic.lanes, density: parkedDensity });
  let carSource = () => [];
  const people = createPeople(scene, { physics, quality, blocks: city.blocks, benches: city.benches, lib: avatarLib, animGltf, getPlayer: () => focus, getCars: () => carSource(), camera, genders: npcGenders });

  function update(dt, t, playerPos) {
    focus = playerPos;
    sky.update(camera, playerPos, t);
    city.update(dt, t, camera);
    city.trees.update(dt, camera, tod);
    city.ground.update(dt, camera);
    traffic.update(dt);
    parked.update(dt, camera.position);
    carRenderer.update(tod.state.night, camera.position);
    people.update(dt);
  }

  return {
    scene, camera, sky, city, traffic, parked, carRenderer, people, spawn: city.spawn, update, ready: city.ready,
    setObstacleSource: (fn) => (extraObstacles = fn),
    setCarSource: (fn) => (carSource = fn),
  };
}
