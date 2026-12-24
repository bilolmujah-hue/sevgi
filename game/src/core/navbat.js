import * as THREE from 'three';

// Yuklash navbati: avval uy (o'yin shu yerda boshlanadi), shahar fayllari uy ochilgandan keyin fonda.
// Shu bois sekin internetda o'yin shaharni kutmaydi; ko'chaga chiqishda `shaharTayyor()` kutiladi.

let och;
const fon = new Promise((r) => (och = r));
const vazifalar = [];
let ochiq = false;

/** Uy tayyor: fondagi yuklashlar boshlansin */
export function fonniOch() {
  ochiq = true;
  och();
}

/** Ishni fonga qoldirish; natijasi — fn qaytargan promise */
export function keyin(fn) {
  const p = fon.then(fn);
  vazifalar.push(p.catch(() => {}));
  return p;
}

/** Darhol (bo'sh) tekstura qaytaradi, rasmi fonda keladi */
export function kechTex(url, done, fail) {
  const t = new THREE.Texture();
  keyin(() => new THREE.TextureLoader().loadAsync(url)).then(
    (x) => {
      t.image = x.image;
      t.needsUpdate = true;
      done?.(t);
    },
    (e) => {
      console.warn('[fon] ' + url, e);
      fail?.(e);
    },
  );
  return t;
}

let _sekin = null;
/** Internet sekinmi: hozirgacha kelgan skriptlar tezligidan (25 Mbit/s dan past); keshdan ochilsa — tez */
export function sekin() {
  if (_sekin !== null) return _sekin;
  const r = performance.getEntriesByType('resource').filter((e) => e.transferSize > 100000);
  if (!r.length) return (_sekin = !!navigator.connection?.saveData);
  const ms = Math.max(...r.map((e) => e.responseEnd)) - Math.min(...r.map((e) => e.requestStart || e.startTime));
  const mbit = (r.reduce((a, e) => a + e.transferSize, 0) * 8) / 1000 / Math.max(1, ms);
  return (_sekin = mbit < 25);
}

/** Tekstura: tez internetda darhol aniq varianti; sekinda avval yengili, aniq rasmi fonda almashadi */
export async function sifatliTex(aniq, yengil) {
  const tl = new THREE.TextureLoader();
  if (!yengil || yengil === aniq || !sekin()) return tl.loadAsync(aniq);
  const t = await tl.loadAsync(yengil);
  const nusxalar = [t]; // nusxalar rasmni bo'lishadi: hammasining GPU xotirasi qayta ochiladi
  t.clone = () => {
    const c = THREE.Texture.prototype.clone.call(t);
    nusxalar.push(c);
    return c;
  };
  keyin(() => tl.loadAsync(aniq)).then(
    (x) => {
      for (const n of nusxalar) n.dispose();
      t.source.data = x.image;
      for (const n of nusxalar) n.needsUpdate = true;
    },
    (e) => console.warn('[fon] ' + aniq, e),
  );
  return t;
}

let tayyor = false;
/** Hamma fon ishlari tugaganda (yangi qo'shilganlari bilan) bajariladi */
export async function shaharTayyor() {
  if (!ochiq) fonniOch();
  for (let n = -1; n !== vazifalar.length; ) {
    n = vazifalar.length;
    await Promise.all(vazifalar);
  }
  tayyor = true;
}
export const shaharYuklandi = () => tayyor;
