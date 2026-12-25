import * as THREE from 'three';
import { KINDS, yawOf } from './catalog.js';
import { instance, rugMaterial, paintingTexture } from './assets.js';
import * as BUYUM from './buyum.js';
import { buyumMatlari, meshlar, gilamMat } from './mato.js';

// Ko'chiriladigan mebel: serverdagi ro'yxat ({id, kind, x, z, r}) bo'yicha sahnada quriladi.
// Har buyumda: model (yoki protsedural shakl), kontakt soyasi, fizik to'siq, o'tirish joylari.
// Ro'yxat o'zgarsa (bezash, sherik o'zgartirdi) faqat farq qayta quriladi.

export function createFurniture({ group, physics, origin, ay, mats, quality, tvScreen }) {
  const items = new Map(); // id → {data, obj, cols, shadow}
  let version = 0;
  const changed = new Set();
  let onChange = null;

  function addCollider(it, obj, foot, height) {
    const [w, d] = foot;
    const yaw = yawOf(it.r);
    const out = [];
    const q = KINDS[it.kind].qoshimcha; // shezlong: ikkinchi to'siq [x, z, w, d]
    if (q) out.push(physics.addBox({ x: origin.x + it.x + q[0] * Math.cos(yaw) + q[1] * Math.sin(yaw), y: origin.y + ay + height / 2, z: origin.z + it.z - q[0] * Math.sin(yaw) + q[1] * Math.cos(yaw) }, { x: q[2] / 2, y: height / 2, z: q[3] / 2 }, yaw));
    return [...out, physics.addBox({ x: origin.x + it.x, y: origin.y + ay + height / 2, z: origin.z + it.z }, { x: w / 2, y: height / 2, z: d / 2 }, yaw)];
  }

  function shadowFor(foot, round = false) {
    const [w, d] = foot;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25 + 0.2, d * 1.25 + 0.2), mats.shadow);
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.012;
    s.renderOrder = 1;
    if (round) s.scale.setScalar(1);
    return s;
  }

  const bm = buyumMatlari(quality);
  function lampObject() {
    const g = meshlar(BUYUM.torsher(), bm, { alohida: ['soya', 'nur'] });
    g.userData.shade = { material: g.userData.alohida.soya }; // nur — uy chiroqlari puli orqali (home/index.js)
    return g;
  }

  function tvObject() {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.84, 0.05), mats.black);
    frame.position.y = 0.48;
    frame.castShadow = true;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.76), tvScreen.material);
    screen.position.set(0, 0.48, 0.027);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.2), mats.darkSteel);
    foot.position.y = 0.01;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), mats.darkSteel);
    neck.position.y = 0.05;
    g.add(frame, screen, foot, neck);
    g.userData.screen = screen;
    return g;
  }

  async function makeObject(it) {
    const k = KINDS[it.kind];
    if (!k) return null;
    const root = new THREE.Group();
    if (k.buyum) {
      const o = meshlar(BUYUM[k.buyum](), bm);
      if (k.wall) o.position.y = k.y;
      root.add(o);
      if (k.yostiq) {
        const y = meshlar(BUYUM[k.yostiq](), bm);
        y.name = 'yostiq';
        const bosh = meshlar(BUYUM.boshYostiq(), bm);
        bosh.name = 'boshYostiq';
        bosh.visible = false;
        root.add(y, bosh);
      }
    } else if (k.gilam) {
      const [w, d] = k.size;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, d), gilamMat(quality));
      m.position.y = 0.007;
      m.receiveShadow = true;
      root.add(m);
    } else if (k.model) {
      const o = await instance(k.model);
      o.scale.setScalar(k.scale || 1);
      root.add(o);
      if (k.stand) {
        const st = await instance(k.stand);
        root.add(st);
        o.position.y = 0.62;
        o.scale.setScalar(0.62);
      }
    } else if (k.rug) {
      const [w, d] = k.size;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), rugMaterial(k.rug, quality));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.008;
      m.receiveShadow = true;
      m.material.polygonOffset = true;
      m.material.polygonOffsetFactor = -1;
      root.add(m);
    } else if (k.painting) {
      const fr = await instance('fancy_picture_frame_01');
      fr.scale.setScalar(2);
      fr.traverse((o) => {
        if (o.isMesh && /canvas/i.test(o.material.name)) {
          o.material = o.material.clone();
          o.material.map = paintingTexture(k.painting);
          o.material.color.set('#ffffff');
          o.material.needsUpdate = true;
        }
      });
      fr.position.y = k.y;
      root.add(fr);
    } else if (k.lamp) root.add(lampObject());
    else if (k.tv) root.add(tvObject());
    if (!k.flat && !k.wall) root.add(shadowFor(k.foot || [0.6, 0.6], k.round));
    return root;
  }

  /** TV tumbasi ustidami (yonida tumba bo'lsa — ustida, aks holda devorga osilgan) */
  function tvHeight(it) {
    for (const o of items.values()) {
      if (o.data.kind === 'tv_stand' && Math.hypot(o.data.x - it.x, o.data.z - it.z) < 0.7) return KINDS.tv_stand.top;
    }
    return 0.75;
  }

  function placeObj(entry) {
    const { data: it, obj } = entry;
    const k = KINDS[it.kind];
    let y = ay;
    if (k.tv) y += tvHeight(it);
    obj.position.set(it.x, y, it.z);
    obj.rotation.y = yawOf(it.r);
    for (const c of entry.cols) physics.world.removeCollider(c, false);
    entry.cols = !k.flat && !k.wall && k.foot ? addCollider(it, obj, k.foot, k.sofa ? 0.5 : k.tv ? 0.1 : k.top ? k.top : 0.9) : [];
  }

  async function setItems(list) {
    list = list.filter(it=>!it.stored);
    const v = ++version;
    const want = new Map(list.map((it) => [it.id, it]));
    for (const [id, e] of items) {
      if (!want.has(id) || want.get(id).kind !== e.data.kind) {
        e.obj?.parent?.remove(e.obj);
        for (const c of e.cols) physics.world.removeCollider(c, false);
        items.delete(id);
      }
    }
    const pending = [];
    for (const it of list) {
      const e = items.get(it.id);
      if (e) {
        e.data = { ...it };
        if (e.obj) placeObj(e);
        continue;
      }
      const entry = { data: { ...it }, obj: null, cols: [] };
      items.set(it.id, entry);
      pending.push(
        makeObject(it)
          .then((obj) => {
            if (v !== version && !items.has(it.id)) return;
            if (!obj || items.get(it.id) !== entry) return;
            entry.obj = obj;
            obj.userData.itemId = it.id;
            group.add(obj);
            placeObj(entry);
          })
          .catch((e) => console.warn('[uy] mebel', it.kind, e)),
      );
    }
    await Promise.all(pending);
    // TV balandligi tumbaga bog'liq
    for (const e of items.values()) if (e.obj && KINDS[e.data.kind].tv) placeObj(e);
    onChange?.();
  }

  /** O'tirish joylari (lokal), har buyumdan — tartib id bo'yicha (ikkala o'yinchida bir xil) */
  function seats() {
    const out = [];
    const ids = [...items.keys()].sort((a, b) => a - b);
    for (const id of ids) {
      const { data: it } = items.get(id);
      const k = KINDS[it.kind];
      if (!k.seats) continue;
      const yaw = yawOf(it.r);
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const at = (lx, lz) => [it.x + lx * c + lz * s, it.z - lx * s + lz * c];
      for (const st of k.seats) {
        const [x, z] = at(st.lx, st.lz);
        const seat = { key: `f${id}:${st.key}`, x, z, y: ay + (st.lie ? st.h - 0.08 : 0), yaw: st.lie ? yaw + Math.PI / 2 : yaw, h: st.lie ? 0 : st.h, lie: !!st.lie, sideLie: !!st.side, item: id, sofa: !!k.sofa, blocks: (st.blocks || []).map((b) => `f${id}:${b}`) };
        if (st.lie) {
          const [sx, sz] = at(st.standLx ?? 0, st.standLz ?? 0.8);
          seat.standAt = { x: sx, z: sz, yaw };
        }
        out.push(seat);
      }
    }
    // to'siqlar ikki tomonlama
    for (const a of out) for (const b of out) if (a.blocks.includes(b.key) && !b.blocks.includes(a.key)) b.blocks.push(a.key);
    return out;
  }

  const byKind = (kind) => [...items.values()].filter((e) => e.data.kind === kind && e.obj);

  return {
    setItems,
    seats,
    byKind,
    get list() { return [...items.values()].map((e) => e.data); },
    entries: () => [...items.values()],
    objectOf: (id) => items.get(id)?.obj || null,
    /** Bezash rejimida jonli ko'chirish (saqlashdan oldin) */
    preview(id, x, z, r) {
      const e = items.get(id);
      if (!e?.obj) return;
      e.data.x = x;
      e.data.z = z;
      e.data.r = r;
      placeObj(e);
      changed.add(id);
    },
    onChange: (f) => (onChange = f),
  };
}
