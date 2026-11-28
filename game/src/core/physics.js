// Rapier fizika dunyosi. Qat'iy qadam (60 Hz) bilan ishlaydi: natija kadr tezligiga
// bog'liq bo'lmaydi. Mashinalar (2-bosqich) ham shu dunyoga qo'shiladi.

export const FIXED_DT = 1 / 60;
const MAX_STEPS = 4;

// Kolliziya guruhlari (16 bit a'zolik | 16 bit filtr)
export const GROUP = {
  STATIC: 0x0001,
  PLAYER: 0x0002,
  VEHICLE: 0x0004,
  NPC: 0x0008,
};
export const groups = (member, filter) => (member << 16) | filter;

export async function createPhysics() {
  // Rapier ~2 MB wasm: alohida chunk, yuklash ekrani paytida keladi
  const { default: RAPIER } = await import('@dimforge/rapier3d-compat');
  await RAPIER.init();

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = FIXED_DT;

  const fixedCallbacks = [];
  let acc = 0;

  /** Har kadrda: to'plangan vaqt bo'yicha 0..MAX_STEPS ta qat'iy qadam. Qaytaradi: interpolyatsiya koeffitsienti */
  function step(dt) {
    acc = Math.min(acc + dt, FIXED_DT * MAX_STEPS);
    while (acc >= FIXED_DT) {
      for (const cb of fixedCallbacks) cb(FIXED_DT);
      world.step();
      acc -= FIXED_DT;
    }
    return acc / FIXED_DT;
  }

  const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const staticGroups = groups(GROUP.STATIC, 0xffff);

  /** Statik quti (bino, devor). center: {x,y,z}, half: {x,y,z}, rotY radian */
  function addBox(center, half, rotY = 0) {
    const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setTranslation(center.x, center.y, center.z)
      .setCollisionGroups(staticGroups);
    if (rotY) desc.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    return world.createCollider(desc, staticBody);
  }

  function addCylinder(center, radius, halfHeight) {
    const desc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setTranslation(center.x, center.y, center.z)
      .setCollisionGroups(staticGroups);
    return world.createCollider(desc, staticBody);
  }

  /**
   * Tekis yer (y=0), 100×100 m plitalardan.
   * Bitta ulkan quti (masalan 2 km) KCC'da f32 aniqligini buzadi: personaj yerga botadi va
   * deyarli yurolmaydi (sinab ko'rildi). 100 m li plitalar bilan muammo yo'q.
   */
  function addGround(size = 600, tile = 100) {
    const n = Math.ceil(size / tile);
    const start = -((n - 1) * tile) / 2;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        addBox({ x: start + i * tile, y: -0.5, z: start + j * tile }, { x: tile / 2, y: 0.5, z: tile / 2 });
  }

  /** Nur: birinchi to'qnashuvgacha masofa yoki null */
  function raycast(origin, dir, maxDist, excludeCollider) {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = world.castRay(ray, maxDist, true, undefined, groups(0xffff, GROUP.STATIC), excludeCollider);
    return hit ? hit.timeOfImpact : null;
  }

  return {
    RAPIER,
    world,
    step,
    onFixed: (cb) => fixedCallbacks.push(cb),
    addBox,
    addCylinder,
    addGround,
    raycast,
  };
}
