import * as THREE from 'three';

// Personaj qismlari kutubxonasi: asos (tana + skelet) darhol, soch/kiyim qismlari faqat kiyilganda
// yuklanadi. Qismlar bir xil skelet tartibida saqlangan (scripts/odam.mjs tekshiradi), shuning uchun
// har qanday qism shu jinsdagi istalgan nusxaning skeletiga to'g'ridan-to'g'ri ulanadi.

/** toliq=false: faqat piyodalar uchun yengil tana (juftlikning o'z modeli bor). loadGLTF(url) → Promise<gltf>; manifest: public/models/manifest.json */
export async function createAvatarLibrary(loadGLTF, manifest, toliq = true) {
  const chars = {};
  await Promise.all(
    Object.entries(manifest.characters).map(async ([g, meta]) => {
      const [full, lod] = await Promise.all([toliq && loadGLTF('models/' + meta.full), loadGLTF('models/' + meta.lod)]);
      chars[g] = { meta, full, lod, lodParts: splitLod(lod), items: new Map(), bits: Object.fromEntries(Object.entries(meta.items).map(([k, v]) => [k, v.bit === undefined ? 0 : 1 << v.bit])) };
    }),
  );

  /** Qismning mesh ma'lumotlari: [{geometry, map, name}] (yuklangan bo'lsa), aks holda undefined */
  const get = (g, id) => {
    const v = chars[g].items.get(id);
    return Array.isArray(v) ? v : undefined;
  };

  function load(g, id) {
    const c = chars[g];
    const v = c.items.get(id);
    if (v) return Promise.resolve(v);
    const p = loadGLTF('models/' + c.meta.dir + id + '.glb').then((gltf) => {
      const out = [];
      gltf.scene.traverse((o) => {
        if (o.isMesh) out.push({ geometry: o.geometry, map: o.material.map, name: o.material.name, morph: o.morphTargetDictionary });
      });
      c.items.set(id, out);
      return out;
    }).catch((e) => {
      c.items.delete(id); // keyingi urinishda qayta yuklansin
      throw e;
    });
    c.items.set(id, p);
    return p;
  }

  return { chars, manifest, genders: Object.keys(chars), get, load, preload: (g, ids) => Promise.all(ids.map((id) => load(g, id))) };
}

/** LOD fayli: 27 ta kichik mesh. Sahnada faqat "Tana" (skelet bilan) qoladi, qolgani ma'lumot sifatida olinadi */
function splitLod(gltf) {
  const parts = {};
  const drop = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    parts[o.name] = o.geometry;
    if (o.name !== 'Tana') drop.push(o);
    else parts.material = o.material;
  });
  for (const o of drop) o.parent.remove(o);
  return parts;
}

// ---------------------------------------------------------------- yopilgan joyni chizmaslik
const maskCache = new WeakMap(); // geometry → Map(mask → geometry)
/** mask bitlari yopgan uchburchaklarsiz geometriya (atributlar umumiy, faqat indeks yangi) */
export function maskedGeometry(geo, mask) {
  const h = geo.attributes._hide;
  if (!h || !mask) return geo;
  if (!maskCache.has(geo)) maskCache.set(geo, new Map());
  const cache = maskCache.get(geo);
  if (cache.has(mask)) return cache.get(mask);
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) if (k !== '_hide') out.setAttribute(k, a);
  for (const [k, a] of Object.entries(geo.morphAttributes)) out.morphAttributes[k] = a;
  out.morphTargetsRelative = geo.morphTargetsRelative;
  out.setIndex(maskedIndex(geo, mask));
  cache.set(mask, out);
  return out;
}

export function maskedIndex(geo, mask) {
  const h = geo.attributes._hide;
  const ix = geo.index.array;
  if (!h || !mask) return Array.from(ix);
  const hid = new Uint8Array(h.count);
  for (let i = 0; i < h.count; i++) hid[i] = h.getX(i) & mask ? 1 : 0;
  const keep = [];
  for (let i = 0; i < ix.length; i += 3) if (!(hid[ix[i]] && hid[ix[i + 1]] && hid[ix[i + 2]])) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  return keep;
}
