import { chal } from '../audio/tovush.js';
import * as THREE from 'three';
import { homeMaterials, instance, loadModel } from './assets.js';
import { buildShell, ROOMS, roomAt, H } from './shell.js';
import { createFurniture } from './furniture.js';
import { createCityView } from './view.js';
import { createTvMedia, createMusicPlayer, CHANNELS, TRACKS } from './media.js';
import { KINDS, MODEL_FILES, yawOf } from './catalog.js';
import { taom, piyola } from './buyum.js';
import { buyumMatlari, meshlar } from './mato.js';
import { Yigma } from '../world/city/jihoz.js';
import { nurUniform } from '../interiors/nurHajm.js';

// O'yinchining uyi (podyezd interyeri ichida, 5-qavat): qo'zg'almas qism (shell), mebel
// (furniture, serverdan), derazadan shahar (view), uy tizimlari: chiroqlar, pardalar, TV,
// musiqa, muzlatgich, plita, choynak, dush, balkon. Holat sherik bilan sinxron (coop.sendHome).
//
// buildHome() — interyer quruvchisi chaqiradi; tashqi bog'lanish (server, UI, coop) home/life.js da.

const LIGHTS = {
  living: { at: [13.5, -1.5], i: 9, d: 12 },
  kitchen: { at: [14.5, -8], i: 8, d: 9 },
  bed: { at: [8.5, -8], i: 6.5, d: 8 },
  bath: { at: [7.5, 0.5], i: 5, d: 6 },
  hall: { at: [7.5, -3], i: 4, d: 6 },
};

/** Xona ichi aksi (equirect): yorug' shift va devorlar, deraza, iliq pol — jez, chinni, lak shu bilan jonlanadi */
function xonaAksi() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const q = g.createLinearGradient(0, 0, 0, 128);
  for (const [t, r] of [[0, '#f6e6cc'], [0.3, '#cdb391'], [0.5, '#a88c6c'], [0.62, '#7a5a3c'], [1, '#5a3c24']]) q.addColorStop(t, r);
  g.fillStyle = q;
  g.fillRect(0, 0, 256, 128);
  g.filter = 'blur(3px)';
  g.fillStyle = '#ffffff';
  for (const [x, y, w, h] of [[20, 30, 16, 12], [118, 12, 26, 10], [200, 26, 14, 14]]) g.fillRect(x, y, w, h);
  g.fillStyle = '#3a4668';
  g.fillRect(60, 44, 34, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function buildHome(scene, b, ctx, ay, { quality, origin, physics }) {
  const m = homeMaterials(quality);
  const shell = buildShell(scene, b, m, ay, quality);
  const A = shell.anchors;
  const content = shell.group;
  const streams=[[8.68,.93,.37],[12.3,1.016,-10.66]].map(([x,y,z])=>{
    const water=new THREE.Mesh(new THREE.CylinderGeometry(.007,.011,.23,8),new THREE.MeshBasicMaterial({color:0xa7e4ff,transparent:true,opacity:.69}));
    water.position.set(x,ay+y,z);
    water.visible=false;
    content.add(water);
    return water;
  });
  MODEL_FILES.forEach((f) => loadModel(f).catch(() => {})); // fonda oldindan

  // ---------------- TV ekrani (bitta kanvas: hamma televizorlar uchun)
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 512;
  tvCanvas.height = 288;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  const tvMat = new THREE.MeshBasicMaterial({ color: '#05070a', toneMapped: false });
  const tv = createTvMedia(tvCanvas);
  const music = createMusicPlayer();

  const furniture = createFurniture({ group: content, physics, origin, ay, mats: m, quality, tvScreen: { material: tvMat } });
  const view = createCityView(scene, { center: new THREE.Vector3(13, 0, -4.5), floorY: ay, quality });

  // ---------------- yorug'lik
  // Mantiqiy chiroqlar (xonalar, torsher, TV nuri) ko'p, haqiqiy PointLight esa POOL ta: har kadr
  // o'yinchiga eng ko'p ta'sir qiladiganlari shu nurlarga beriladi. Nurlar soni o'zgarmaydi —
  // shader qayta kompilyatsiya qilinmaydi, har piksel 9 emas, POOL ta nurni hisoblaydi.
  const POOL = (quality.rank ?? 0) >= 3 ? 5 : 4;
  const pool = Array.from({ length: POOL }, () => {
    const l = new THREE.PointLight('#ffd8a8', 0, 8, 1.6);
    scene.add(l);
    return l;
  });
  const lights = {};
  for (const [k, L] of Object.entries(LIGHTS)) {
    const l = { intensity: L.i, position: new THREE.Vector3(L.at[0], ay + H - 0.35, L.at[1]), distance: L.d };
    // qandil/fonus/stol chiroqlari shell'da; hammom va dahlizda oddiy shift chirog'i
    const guruh = A.chiroqlar[k];
    let shade = null;
    if (!guruh) {
      shade = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.1, 20), m.lampShade.clone());
      shade.position.set(L.at[0], ay + H - 0.06, L.at[1]);
      content.add(shade);
    }
    lights[k] = { light: l, base: L.i, shade, guruh };
  }
  const tvGlow = { intensity: 0, position: new THREE.Vector3(), color: new THREE.Color('#5a7ad0'), distance: 5 };
  const BALKON = new THREE.Vector3(18.42, ay + 2.35, 1.3);
  const cands = [];
  const _c = new THREE.Color();
  const _iliq = new THREE.Color();
  function updatePool(p, cam) {
    cands.length = 0;
    const add = (pos, i, d, color) => {
      if (i < 0.02) return;
      // o'yinchi yoki kamera turgan joyga eng yaqin chiroqlar (kamera boshqa xonaga qarasa ham)
      let dist = Math.hypot(pos.x - p.x, pos.z - p.z, (pos.y - ay - 1.5) * 0.5);
      if (cam) dist = Math.min(dist, Math.hypot(pos.x - cam.x, pos.z - cam.z) * 1.15);
      cands.push({ pos, i, d, color, score: i / (1 + dist * dist * 0.12) });
    };
    for (const L of Object.values(lights)) add(L.light.position, L.light.intensity, L.light.distance, _iliq);
    for (const e of furniture.byKind('lamp')) if (e.obj.userData.lightPos) add(e.obj.userData.lightPos, lampI, 6, '#ffcf94');
    if (roomAt(p.x, p.z) === 'balcony' || cam?.x > 17.9) add(BALKON, 3.2, 6, '#ffb868'); // devor fonari
    add(tvGlow.position, tvGlow.intensity, tvGlow.distance, tvGlow.color);
    cands.sort((a, b) => b.score - a.score);
    for (let i = 0; i < POOL; i++) {
      const c = cands[i];
      const l = pool[i];
      if (!c) {
        l.intensity = 0;
        continue;
      }
      l.position.copy(c.pos);
      l.intensity = c.i;
      l.distance = c.d;
      l.color.copy(typeof c.color === 'string' ? _c.set(c.color) : c.color);
    }
  }
  let lampI = 5;
  // quyosh nuri derazalardan (soyalar bilan — devorlar to'sadi). Past rejimda soyasiz bo'lsa
  // devordan o'tib ketardi: shuning uchun faqat soya bor rejimlarda yoqiladi.
  const shadows = (quality.rank ?? 0) >= 3; // faqat Ultra: soya namunasi har pikselda qimmat
  const sun = new THREE.DirectionalLight('#ffe2b8', 0);
  sun.castShadow = shadows;
  if (shadows) {
    sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera;
    c.left = c.bottom = -12;
    c.right = c.top = 12;
    c.near = 1;
    c.far = 80;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    // soya xaritasi har kadr emas: quyosh sekin siljiydi — 1.5 s da bir marta, tunda umuman yo'q
    sun.shadow.autoUpdate = false;
  }
  let shadowT = 0;
  sun.target.position.set(13, ay, -4.5);
  scene.add(sun, sun.target);

  // ---------------- pardalar (mehmonxona va yotoqxona derazalari)
  const curtains = {};
  // Shiftdan polgacha: qalin mato (ochilib-yopiladi) va yonlarida oq tyul (27, 49)
  const TOP = ay + H - 0.17;
  const parda = (w, h, n, chuq) => {
    const geo = new THREE.PlaneGeometry(w, h, n * 8, 6);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / w + 0.5, y = p.getY(i) / h + 0.5;
      p.setZ(i, Math.sin(x * n * Math.PI * 2 + Math.sin(y * 2 + x * 9) * 0.35) * chuq * (0.75 + 0.25 * (1 - y)));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const mkCurtain = (key, W, ish, h0 = 0.02) => { // ish: xona ichi tomoni (x bo'yicha ±1)
    const panels = [];
    const bot = ay + h0, h = TOP - bot, w = W.w;
    const pivot = new THREE.Group();
    pivot.position.set(W.x + ish * 0.46, bot + h / 2, W.z);
    pivot.rotation.y = -Math.PI / 2;
    pivot.userData.nurOtkaz = true;
    content.add(pivot);
    for (const side of [-1, 1]) {
      // ikki yarmi o'rtada 7 sm ustma-ust tushadi: yopilganda tirqish qolmaydi
      const geo = parda(w / 2 + 0.22, h, 9, 0.045);
      geo.translate(side * (w / 4 + 0.04), 0, side * 0.022);
      const mesh = new THREE.Mesh(geo, m.curtain);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      panels.push({ mesh, side, w });
      const t = new THREE.Mesh(parda(0.5, h - 0.02, 8, 0.02), m.tyul);
      t.position.set(side * (w / 2 - 0.42), 0, ish * 0.09);
      t.renderOrder = 3;
      pivot.add(t);
    }
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, w + 0.7), m.karniz);
    rod.position.set(W.x + ish * 0.46, TOP + 0.01, W.z);
    content.add(rod);
    curtains[key] = { panels, t: 0 };
  };
  mkCurtain('living', A.livingWindow, -1);
  mkCurtain('bed', A.bedWindow, 1);
  mkCurtain('oshxona', A.kitchenWindow, -1, 0.95);

  // ---------------- dush suvi (zarrachalar)
  const dropN = 260;
  const dropGeo = new THREE.BufferGeometry();
  const dropPos = new Float32Array(dropN * 3);
  const dropV = new Float32Array(dropN);
  for (let i = 0; i < dropN; i++) {
    dropPos[i * 3] = A.shower.x + (Math.random() - 0.5) * 0.35;
    dropPos[i * 3 + 1] = ay + Math.random() * 2;
    dropPos[i * 3 + 2] = A.shower.z + (Math.random() - 0.5) * 0.35;
    dropV[i] = 3 + Math.random() * 2;
  }
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: '#bfe4ff', size: 0.025, transparent: true, opacity: 0.75, depthWrite: false }));
  drops.visible = false;
  drops.frustumCulled = false;
  content.add(drops);
  // bug' (plita, choynak)
  const steamN = 60;
  const steamGeo = new THREE.BufferGeometry();
  const steamPos = new Float32Array(steamN * 3);
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.35, depthWrite: false });
  const steam = new THREE.Points(steamGeo, steamMat);
  steam.visible = false;
  steam.frustumCulled = false;
  content.add(steam);
  const steamAt = new THREE.Vector3();
  let steamT = Array.from({ length: steamN }, () => Math.random());

  // ---------------- stoldagi narsalar: ovqat, choy, sovg'alar, rasmlar
  const tableGroup = new THREE.Group();
  content.add(tableGroup);
  const giftGroup = new THREE.Group();
  content.add(giftGroup);
  const photoGroup = new THREE.Group();
  content.add(photoGroup);
  let pot = null;
  A.potP?.then((o) => {
    pot = o;
    if (pot) pot.visible = false;
  });

  // ---------------- sinxron holat
  const state = {
    lights: { living: true, kitchen: true, bed: true, bath: true, hall: true },
    lamp: true,
    tv: { on: false, ch: 0 },
    curtains: { living: 0, bed: 0 }, // 0 ochiq, 1 yopiq
    music: -1,
    dim: false, // birga kino: chiroq pasayadi
    fridge: false,
    ward: false,
    cooking: null, // {dish, by}
    tea: 0, // stoldagi choy piyolalari soni
    shower: false,
    tap: -1,
    doors: { apt: 0, bath: 0, bed: 0, balcony: 0 },
  };
  let sendHook = null; // (patch) → sherikka
  const local = { fridgeT: 0, wardT: 0, tvTime: 0 };

  function apply(patch, fromNet = false) {
    for (const [k, v] of Object.entries(patch)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && state[k] && typeof state[k] === 'object') Object.assign(state[k], v);
      else state[k] = v;
    }
    if ('tap' in patch) streams.forEach((s,i)=>s.visible=state.tap===i);
    if ('tv' in patch) {
      if (state.tv.on) {
        tvMat.map = tvTex;
        tvMat.color.set('#ffffff');
        tv.setChannel(state.tv.ch);
      } else {
        tvMat.map = null;
        tvMat.color.set('#05070a');
        tv.stop();
      }
      tvMat.needsUpdate = true;
    }
    if ('music' in patch && !actions.radio?.enabled) {
      if (state.music >= 0) music.play(state.music);
      else music.stop();
    }
    if (!fromNet) sendHook?.(patch);
  }

  // ---------------- o'zaro ta'sir (provider): har kadr eng yaqin amallar
  const near = (lx, lz, x, z, r) => Math.hypot(lx - x, lz - z) < r;
  const actions = {}; // tashqi (life.js) beradi: wardrobe(), mirror(where), cook(), eat(), tea(), drinkTea(), shower(), sleep(), sunset(), decor()
  const ui = {}; // toast
  function provider(p, inside, seat) {
    if (inside !== 'home' || Math.abs(p.y - ay) > 1.5) return [];
    const out = [];
    const tvs = furniture.byKind('tv');
    const tvNear = tvs.some((e) => near(p.x, p.z, e.data.x, e.data.z, 3.6));
    if (seat) {
      if (seat.sofa || seat.item) {
        if (tvs.length && tvNear) {
          out.push({ id: 'tv-pow', label: state.tv.on ? "📺 TV o'chirish" : '📺 TV yoqish', run: () => apply({ tv: { on: !state.tv.on, ch: state.tv.ch } }) });
          if (state.tv.on) out.push({ id: 'tv-ch', label: `📺 Kanal: ${CHANNELS[(state.tv.ch + 1) % CHANNELS.length].label}`, run: () => apply({ tv: { on: true, ch: (state.tv.ch + 1) % CHANNELS.length } }) });
        }
      }
      if (seat.dining) {
        if (dish) out.push({ id: 'eat', label: `🍽 Ovqatlanish: ${dish.label}`, run: () => actions.eat?.() });
        if (state.tea > 0) out.push({ id: 'tea-d', label: '🍵 Choy ichish', run: () => actions.drinkTea?.() });
      }
      if (seat.bed) out.push({ id: 'sleep', label: '💤 Uxlash (ertalabgacha)', run: () => actions.sleep?.() });
      return out;
    }
    const room = roomAt(p.x, p.z);
    for (const [k, s] of Object.entries(A.switches)) {
      if (near(p.x, p.z, s.x, s.z, 1.0)) out.push({ id: 'sw-' + k, label: state.lights[k] ? "💡 Chiroqni o'chirish" : '💡 Chiroqni yoqish', run: () => apply({ lights: { [k]: !state.lights[k] }, dim: false }) });
    }
    for (const e of furniture.byKind('lamp')) if (near(p.x, p.z, e.data.x, e.data.z, 1.1)) out.push({ id: 'lamp', label: state.lamp ? "💡 Torsherni o'chirish" : '💡 Torsherni yoqish', run: () => apply({ lamp: !state.lamp }) });
    for (const e of tvs) {
      const f = yawOf(e.data.r);
      const fx = e.data.x + Math.sin(f) * 1.2;
      const fz = e.data.z + Math.cos(f) * 1.2;
      if (near(p.x, p.z, fx, fz, 1.4)) {
        out.push({ id: 'tv-pow', label: state.tv.on ? "📺 TV o'chirish" : '📺 TV yoqish', run: () => apply({ tv: { on: !state.tv.on, ch: state.tv.ch } }) });
        if (state.tv.on) out.push({ id: 'tv-ch', label: '📺 Keyingi kanal', run: () => apply({ tv: { on: true, ch: (state.tv.ch + 1) % CHANNELS.length } }) });
        break;
      }
    }
    for (const e of furniture.byKind('boombox')) {
      if (near(p.x, p.z, e.data.x, e.data.z, 1.4)) out.push({id:'music',label:state.music>=0?'Musiqani to‘xtatish':'Radio',run:()=>actions.music?.()});
    }
    const lw = A.livingWindow;
    if (near(p.x, p.z, lw.x - 0.6, lw.z, 1.6)) out.push({ id: 'cur-l', label: state.curtains.living ? '🪟 Pardani ochish' : '🪟 Pardani yopish', run: () => apply({ curtains: { living: state.curtains.living ? 0 : 1 } }) });
    const bw = A.bedWindow;
    if (near(p.x, p.z, bw.x + 0.7, bw.z + 0.6, 1.4)) out.push({ id: 'cur-b', label: state.curtains.bed ? '🪟 Pardani ochish' : '🪟 Pardani yopish', run: () => apply({ curtains: { bed: state.curtains.bed ? 0 : 1 } }) });
    if (near(p.x, p.z, A.ward.x - 0.9, A.ward.z, 1.0)) out.push({ id: 'ward', label: '👗 Shkaf: kiyim almashtirish', run: () => actions.wardrobe?.() });
    if (near(p.x, p.z, A.mirrorBed.x + 0.9, A.mirrorBed.z, 0.9)) out.push({ id: 'mir-b', label: "🪞 Ko'zguga qarash (soch)", run: () => actions.mirror?.('bed') });
    if (near(p.x, p.z, A.mirrorBath.x - 0.8, A.mirrorBath.z, 0.8)) out.push({ id: 'mir-h', label: "🪞 Ko'zguga qarash (soch)", run: () => actions.mirror?.('bath') });
    if (!state.fridge && near(p.x, p.z, A.fridge.x - 0.2, A.fridge.z + 0.95, 1.0)) out.push({ id: 'fridge', label: state.cooking ? '🍳 Ovqat pishmoqda…' : 'Muzlatkichni ochish', run: () => !state.cooking && actions.cook?.() });
    if (near(p.x, p.z, A.stove.x, A.stove.z + 0.8, 0.9) && state.cooking && state.cooking.by === actions.myId?.()) out.push({ id: 'stove', label: '🍳 Plitaga qaytish', run: () => actions.resumeCook?.() });
    if (near(p.x, p.z, A.kettle.x, A.kettle.z + 0.8, 0.8)) out.push({ id: 'kettle', label: state.tea > 0 ? `🍵 Choy tayyor (${state.tea} piyola)` : '🍵 Choy damlash', run: () => state.tea <= 0 && actions.tea?.() });
    if (near(p.x, p.z, A.shower.x, A.shower.z - 0.7, 0.68) || near(p.x, p.z, A.shower.x, A.shower.z, 0.6)) out.push({ id: 'shower', label: state.shower ? '🚿 Dush band' : '🚿 Dush qabul qilish', run: () => !state.shower && actions.shower?.() });
    if (room === 'balcony') out.push({ id: 'sunset', label: actions.isSunsetTime?.() ? '🌇 Quyosh botishini tomosha qilish' : '🏙 Shahar manzarasini tomosha qilish', run: () => actions.sunset?.() });
    if (room === 'living' && actions.canDecor?.() && near(p.x, p.z, 13, -0.6, 1.5)) out.push({ id: 'decor', label: '🛋 Uyni bezash', run: () => actions.decor?.() });
    for (const [i,s] of streams.entries()){
      const v=s.position;
      if(near(p.x,p.z,v.x,v.z,1.2))out.push({id:'tap'+i,label:state.tap===i?'Suvni yopish':'Jo‘mrakni ochish',run:()=>apply({tap:state.tap===i?-1:i})});
    }
    if(!out.length)return out;
    const target=(id)=>{
      if(id.startsWith('sw-'))return [A.switches[id.slice(3)],1.16];
      if(id==='tap0'||id==='tap1')return [streams[Number(id.slice(-1))].position,1.06];
      if(id==='music'||id==='lamp'||id.startsWith('tv-')){
        const key=id==='lamp'?'lamp':id==='music'?'boombox':'tv';
        const closest=furniture.byKind(key).map(e=>e.data).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
        return [closest,id==='music'?.8:1.15];
      }
      return {fridge:[{x:A.fridge.x+.31,z:A.fridge.z+.41},1.1],ward:[{x:A.ward.x-.33,z:A.ward.z},1.13],
        stove:[{x:A.stove.x,z:A.stove.z+.31},.92],kettle:[A.kettle,1.05],
        'cur-b':[{x:6.46,z:-9.5},1.39],'cur-l':[{x:17.54,z:lw.z},1.39]}[id];
    };
    return out.filter((o)=>{
      const info=target(o.id);
      if(!info)return true;
      const [v,h]=info;
      if(roomAt(v.x,v.z)!==room)return false; // devor ortidagi buyum taklif qilinmaydi
      const run=o.run;
      o.point=new THREE.Vector3(v.x,ay+h,v.z).add(origin);
      o.run=()=>actions.hand?.(o.point,run,o.id.startsWith('cur-'));
      return true;
    });
  }

  // ---------------- ovqat, choy, sovg'a, rasm ko'rinishlari
  let dish = null;
  function setDish(d) {
    dish = d && d.portions > 0 ? d : null;
    for (const c of [...tableGroup.children]) if (c.userData.dish) tableGroup.remove(c);
    if (!dish) return;
    const map = taom(dish.dish);
    for (let i = 0; i < dish.portions; i++) {
      const g = meshlar(map, buyumMatlari(quality));
      g.position.set(A.dining.x, ay + A.dining.top + 0.002, A.dining.z + (i ? -0.42 : 0.42));
      g.userData.dish = true;
      tableGroup.add(g);
    }
  }
  const piyolaMap = (() => { const Y = new Yigma(); piyola(Y, 0, 0, 0); return Y.tayyor(); })();
  function setTea(n) {
    for (const c of [...tableGroup.children]) if (c.userData.tea) tableGroup.remove(c);
    for (let i = 0; i < n; i++) {
      const cup = meshlar(piyolaMap, buyumMatlari(quality));
      cup.position.set(A.dining.x + 0.24, ay + A.dining.top + 0.002, A.dining.z + (i ? -0.3 : 0.3));
      cup.userData.tea = true;
      tableGroup.add(cup);
    }
  }
  async function setGifts(list) {
    giftGroup.clear();
    // jurnal stolida (bo'lmasa ovqat stolida)
    const ct = furniture.byKind('coffee_round')[0] || furniture.byKind('coffee_modern')[0];
    const base = ct ? { x: ct.data.x, z: ct.data.z, y: ay + KINDS[ct.data.kind].top * (KINDS[ct.data.kind].scale || 1) } : { x: A.dining.x, z: A.dining.z, y: ay + A.dining.top };
    const shown = list.slice(-6);
    for (let i = 0; i < shown.length; i++) {
      const g = shown[i];
      const a = (i / Math.max(1, shown.length)) * Math.PI * 2 + 0.4;
      const x = base.x + Math.cos(a) * 0.28;
      const z = base.z + Math.sin(a) * 0.22;
      if (g.kind === 'gul') {
        const vase = await instance('ceramic_vase_01').catch(() => null);
        const grp = new THREE.Group();
        if (vase) {
          vase.scale.setScalar(0.8);
          grp.add(vase);
        }
        for (let k = 0; k < 7; k++) {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 4), new THREE.MeshStandardMaterial({ color: '#3d7a3a' }));
          const ang = (k / 7) * Math.PI * 2;
          stem.position.set(Math.cos(ang) * 0.03, 0.42, Math.sin(ang) * 0.03);
          stem.rotation.set(Math.sin(ang) * 0.2, 0, -Math.cos(ang) * 0.2);
          const rose = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 1), new THREE.MeshStandardMaterial({ color: k % 3 ? '#c8102e' : '#e0305a', roughness: 0.6 }));
          rose.position.set(Math.cos(ang) * 0.06, 0.58, Math.sin(ang) * 0.06);
          grp.add(stem, rose);
        }
        grp.position.set(x, base.y, z);
        giftGroup.add(grp);
      } else {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.16), new THREE.MeshStandardMaterial({ color: '#5a1f2a', roughness: 0.4 }));
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.052, 0.165), new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.6, roughness: 0.3 }));
        box.add(ribbon);
        box.position.set(x, base.y + 0.025, z);
        box.rotation.y = a;
        box.castShadow = true;
        giftGroup.add(box);
      }
    }
  }
  const photoTex = new Map();
  async function setPhotos(list) {
    photoGroup.clear();
    // TV tumbasi ustida (bo'lmasa tumbochkalarda) turgan ramkalar
    const st = furniture.byKind('tv_stand')[0];
    const spots = [];
    if (st) {
      const yaw = yawOf(st.data.r);
      for (let i = 0; i < 4; i++) {
        const lx = [-0.79, 0.79, -0.5, 0.5][i];
        const lz = i < 2 ? 0.04 : 0.15; // televizor oldida ko'rinib tursin
        spots.push({ x: st.data.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z: st.data.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz, y: ay + KINDS.tv_stand.top, yaw });
      }
    }
    spots.push({ x: 7.4, z: -10.5, y: ay + 0.62, yaw: 0 }, { x: 9.8, z: -10.5, y: ay + 0.62, yaw: 0 });
    for (let i = 0; i < Math.min(list.length, spots.length); i++) {
      const ph = list[list.length - 1 - i];
      const sp = spots[i];
      const fr = await instance('standing_picture_frame_01').catch(() => null);
      if (!fr) continue;
      let tex = photoTex.get(ph.id);
      if (!tex) {
        tex = new THREE.TextureLoader().load(ph.image);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.flipY = false; // glTF uv
        // rasm 4:3, ramka tik (1:1.41): cho'zilmasin, o'rtasi olinadi
        const k = 270 / 1.41 / 360;
        tex.repeat.x = k;
        tex.offset.x = (1 - k) / 2;
        photoTex.set(ph.id, tex);
      }
      fr.traverse((o) => {
        if (o.isMesh && /artwork/i.test(o.material.name)) {
          o.material = o.material.clone();
          o.material.map = tex;
          o.material.color.set('#ffffff');
          o.material.needsUpdate = true;
        }
      });
      fr.scale.setScalar(1.05);
      fr.position.set(sp.x, sp.y, sp.z);
      fr.rotation.y = sp.yaw - Math.PI / 2; // model old tomoni +X
      photoGroup.add(fr);
    }
  }

  // ---------------- shkaf ichidagi kiyimlar (shkafdagi ranglar)
  let koylak = null;
  function setHangers(colors) {
    const hg = A.hangers;
    koylak ??= (() => {
      const s = new THREE.Shape([[-0.05, 0.4], [-0.2, 0.34], [-0.25, -0.12], [-0.18, -0.13], [-0.155, 0.16], [-0.165, -0.42], [0.165, -0.42], [0.155, 0.16], [0.18, -0.13], [0.25, -0.12], [0.2, 0.34], [0.05, 0.4], [0, 0.37]].map(([a, b]) => new THREE.Vector2(a, b)));
      return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0, -0.017);
    })();
    hg.clear();
    const n = Math.min(colors.length, 9);
    for (let i = 0; i < n; i++) {
      const z = A.ward.z - A.ward.w / 2 + 0.15 + (i * (A.ward.w - 0.3)) / Math.max(1, n - 1);
      const cloth = new THREE.Mesh(koylak, new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.9 }));
      cloth.position.set(A.ward.x + 0.02, ay + 1.43, z);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 4, 10, Math.PI), m.steel);
      hook.position.set(cloth.position.x, ay + 1.86, z);
      hg.add(cloth, hook);
    }
  }

  // ---------------- har kadr
  let elapsed = 0;
  const aks = xonaAksi();
  let ildiz = null;
  let yoniq = 1;
  const KUN = new THREE.Color(0.86, 0.95, 1.08).multiplyScalar(15), SHOM = new THREE.Color(1.25, 0.72, 0.5).multiplyScalar(19), OY = new THREE.Color(0.34, 0.5, 1).multiplyScalar(1.5), _n = new THREE.Color();
  function update(dt, p, tod, extra = {}) {
    elapsed += dt;
    const s = tod.state;
    view.update(s);
    const day = 1 - s.night;
    if (!ildiz) {
      ildiz = scene;
      while (ildiz.parent) ildiz = ildiz.parent;
      ildiz.environment = aks;
    }
    // tarqoq yorug'lik: kunduzi derazadan, kechqurun yoqilgan chiroqlardan (shift va devordan qaytgan nur)
    const shu = lights[roomAt(p.x, p.z)];
    const yq = shu ? shu.light.intensity / shu.base : 0.5;
    yoniq += (Math.max(yq, state.lamp && !state.dim ? 0.35 : 0.1) - yoniq) * Math.min(1, dt * 4);
    ildiz.environmentIntensity = 0.07 + yoniq * 0.22 + day * 0.3;
    // chiroqlar: tunda iliqroq (sham rangiga yaqin)
    _iliq.set('#ffdcb0').lerp(_n.set('#ffbe78'), s.night);
    for (const [k, L] of Object.entries(lights)) {
      const on = state.lights[k];
      const dimmed = k === 'living' && state.dim ? 0.12 : 1;
      const target = on ? L.base * dimmed * (1 - 0.5 * day * (1 - s.dusk * 0.7)) : 0; // kunduzi deraza nuri ustun
      L.light.intensity += (target - L.light.intensity) * Math.min(1, dt * 6);
      if (L.shade) L.shade.material.emissiveIntensity = on ? 1.2 * dimmed : 0.02;
      if (L.guruh) for (const o of L.guruh) {
        const q = o.userData.alohida;
        q.soya.emissiveIntensity = on ? 1.35 * dimmed : 0.02;
        q.oymaJ.emissiveIntensity = on ? 0.7 * dimmed : 0;
        q.nur?.color.setRGB(2.4, 2.0, 1.5).multiplyScalar(on ? dimmed : 0.08);
      }
    }
    lampI += ((state.lamp ? (state.dim ? 1.4 : 5) : 0) - lampI) * Math.min(1, dt * 6);
    for (const e of furniture.byKind('lamp')) {
      if (!e.obj.userData.lightPos) e.obj.userData.lightPos = e.obj.position.clone().add(new THREE.Vector3(0, 1.45, 0));
      else e.obj.userData.lightPos.copy(e.obj.position).y += 1.45;
      if (e.obj.userData.shade) e.obj.userData.shade.material.emissiveIntensity = state.lamp ? 1.2 : 0.05;
    }
    // pardalar (silliq ochiladi/yopiladi)
    for (const [k, c] of Object.entries(curtains)) {
      c.t += ((state.curtains[k] || 0) - c.t) * Math.min(1, dt * 2.5);
      for (const pn of c.panels) {
        const sc = 0.22 + 0.78 * c.t;
        pn.mesh.scale.x = sc;
        pn.mesh.position.x = pn.side * (pn.w / 2 + 0.15) * (1 - sc); // yon tomonga yig'iladi
      }
    }
    // quyosh nuri derazadan (parda yopilsa so'nadi)
    const open = 1 - curtains.living.t * 0.85;
    sun.intensity = shadows ? s.sunIntensity * day * open * 1.6 : 0;
    if (shadows && (shadowT -= dt) <= 0) {
      shadowT = 1.5;
      if (sun.intensity > 0.02) sun.shadow.needsUpdate = true;
    }
    sun.visible = sun.intensity > 0.005;
    sun.color.copy(s.sunColor);
    sun.position.set(13 + view.sunDir.x * 40, ay + Math.max(6, view.sunDir.y * 40), -4.5 + view.sunDir.z * 40);
    extra.hemi?.groundColor.set('#8c7359');
    extra.hemi && (extra.hemi.intensity = 0.09 + yoniq * 0.17 + day * 0.49);
    // derazadan: kunduzi oqish osmon nuri va polda quyosh dog'i, shomda past zarg'aldoq nur, tunda ko'kimtir
    {
      const c = extra.cam || p, xona = roomAt(c.x, c.z), och = 1 - (curtains[xona === 'kitchen' ? 'oshxona' : xona]?.t ?? 0) * 0.93;
      const U = nurUniform, sh = s.dusk;
      U.uNurKun.value.copy(KUN).multiplyScalar(day * (1 - sh)).add(_n.copy(SHOM).multiplyScalar(sh * 0.62)).add(_n.copy(OY).multiplyScalar(s.night * (1 - sh))).multiplyScalar(och);
      U.uNurQY.value.set(Math.max(0.25, view.sunDir.x), 0, view.sunDir.z * 0.9);
      U.uNurQY.value.y = Math.max(0.13, Math.min(0.62, view.sunDir.y)) * (0.35 + 0.65 * day);
      U.uNurQY.value.normalize();
      U.uNurQ.value.copy(s.sunColor).multiplyScalar(view.sunDir.x > 0 && !shadows ? (s.sunIntensity * 2.1 + sh * 5) * och : 0);
    }
    // TV
    const tvE = furniture.byKind('tv')[0];
    if (state.tv.on && tvE) {
      const d = Math.hypot(p.x - tvE.data.x, p.z - tvE.data.z);
      const sameRoom = roomAt(p.x, p.z) === roomAt(tvE.data.x, tvE.data.z);
      if (tv.update(dt, Math.max(0, 1 - d / 9) * (sameRoom ? 1 : 0.35))) tvTex.needsUpdate = true;
      const f = yawOf(tvE.data.r);
      tvGlow.position.set(tvE.data.x + Math.sin(f) * 0.9, ay + 1.0, tvE.data.z + Math.cos(f) * 0.9);
      tvGlow.color.set(tv.glow());
      tvGlow.intensity = (state.dim ? 3.2 : 1.2) * (0.8 + Math.sin(elapsed * 7) * 0.12 + Math.sin(elapsed * 2.3) * 0.08);
    } else {
      tvGlow.intensity = 0;
      if (state.tv.on && !tvE) apply({ tv: { on: false, ch: state.tv.ch } }, true);
    }
    updatePool(p, extra.cam);
    // musiqa ovozi masofaga qarab
    const bb = furniture.byKind('boombox')[0];
    if(actions.radio?.enabled) {
      const d=bb?Math.hypot(p.x-bb.data.x,p.z-bb.data.z):100;
      actions.radio.attenuation(Math.max(0,1-d/14),bb&&roomAt(p.x,p.z)!==roomAt(bb.data.x,bb.data.z));
    } else if (state.music >= 0) {
      if (!bb) apply({ music: -1 }, true);
      else music.setVolume(Math.max(0.15, 1 - Math.hypot(p.x - bb.data.x, p.z - bb.data.z) / 10));
    }
    // muzlatgich va shkaf eshiklari
    if (oldMuz !== !!state.fridge) { chal((oldMuz = !!state.fridge) ? 'muzOch' : 'muzYop', 0.5, tovushJoy(A.fridge)); }
    if (oldShkaf !== !!state.ward) { chal((oldShkaf = !!state.ward) ? 'ochil' : 'yopil', 0.32, tovushJoy(A.ward)); }
    local.fridgeT += ((state.fridge ? 1 : 0) - local.fridgeT) * Math.min(1, dt * 5);
    A.fridgeDoor.rotation.y = -local.fridgeT * 1.73;
    A.fInside.visible = local.fridgeT > .01;
    A.fridgeLight.emissiveIntensity = local.fridgeT * 0.14;
    local.wardT += ((state.ward ? 1 : 0) - local.wardT) * Math.min(1, dt * 5);
    for (const d of A.wardDoors) d.rotation.y = -d.userData.sgn * local.wardT * 1.6;
    // plita
    A.burnerMat.emissiveIntensity = state.cooking ? 1.6 + Math.sin(elapsed * 9) * 0.2 : 0;
    if (pot) pot.visible = !!state.cooking;
    // bug'
    const steamOn = !!state.cooking || extra.kettleBoil;
    steam.visible = steamOn;
    if (steamOn) {
      if (state.cooking) steamAt.set(A.stove.x - 0.15, A.stove.y + 0.18, A.stove.z + 0.13);
      else steamAt.set(A.kettle.x, A.kettle.y + 0.3, A.kettle.z);
      for (let i = 0; i < steamN; i++) {
        steamT[i] = (steamT[i] + dt * 0.5) % 1;
        const t = steamT[i];
        steamPos[i * 3] = steamAt.x + Math.sin(i * 12.9 + elapsed) * 0.05 * (1 + t * 2);
        steamPos[i * 3 + 1] = steamAt.y + t * 0.7;
        steamPos[i * 3 + 2] = steamAt.z + Math.cos(i * 7.1 + elapsed) * 0.05 * (1 + t * 2);
      }
      steamGeo.attributes.position.needsUpdate = true;
    }
    // dush
    drops.visible = state.shower;
    if (state.shower) {
      for (let i = 0; i < dropN; i++) {
        let y = dropPos[i * 3 + 1] - dropV[i] * dt;
        if (y < ay) y = ay + 2.0;
        dropPos[i * 3 + 1] = y;
      }
      dropGeo.attributes.position.needsUpdate = true;
    }
  }

  let oldMuz = false, oldShkaf = false;
  const tovushJoy = (o) => ({ x: origin.x + o.x, y: origin.y + ay + 1, z: origin.z + o.z });

  // tashqi API (life.js ulaydi)
  const api = {
    karavotYostiq: shell.karavotYostiq,
    yopinchiq: shell.yopinchiq,
    state,
    apply,
    furniture,
    anchors: A,
    view,
    ay,
    rooms: ROOMS,
    roomAt,
    setDish,
    setTea: (n) => {
      apply({ tea: n });
      setTea(n);
    },
    setGifts,
    setPhotos,
    setHangers,
    onSend: (f) => (sendHook = f),
    actions,
    ui,
    /** sherikdan kelgan holat */
    receive(patch) {
      apply(patch, true);
      if ('tea' in patch) setTea(state.tea);
    },
    stopMedia() {
      tv.stop();
      music.stop();
    },
    music,
  };
  ctx.home = api;
  // yorug'lik hajmi: xona chiroqlari (har biri 5 nuqtali yumshoq manba) va derazalar
  const chir = (r, x, z, y = ay + H - 0.42, q = 0.24) => ({ r, p: [[x, y, z], [x + q, y, z], [x - q, y, z], [x, y, z + q], [x, y, z - q]] });
  const oynaP = (W, n) => { const p = []; for (const u of [-0.38, -0.13, 0.13, 0.38]) for (const v of [0.2, 0.5, 0.8]) p.push([W.x + n * 0.12, W.y + W.h * v, W.z + W.w * u]); return p; };
  const kirish = { x: 18, z: -3.2, w: 0.9, y: ay + 0.1, h: 2.1 };
  const XL = [9, 18, -5, 2], XO = [11, 18, -11, -5], XY = [6, 11, -11, -5];
  const nur = {
    min: [-6.3, ay - 0.1, -11.3], max: [20.1, ay + 3.1, 2.3], vox: 0.1, takror: [5.95, 3], soya: 0.26,
    chiroq: [
      ...[['living', XL], ['kitchen', XO], ['bed', XY], ['bath', [6, 9, -1, 2]], ['hall', [6, 9, -5, -1]]].map(([k, r]) => chir(r, ...LIGHTS[k].at)),
      chir([-2.8, 6, -8, 0], 0, -4), chir([-6.3, -2.8, -8, 0], -2.5, -4),
    ],
    oyna: [
      { r: XL, p: oynaP(A.livingWindow, -1), n: [-1, 0, 0], k: 6.7 },
      { r: XL, p: oynaP(kirish, -1), n: [-1, 0, 0], k: 1.9 },
      { r: XO, p: oynaP(A.kitchenWindow, -1), n: [-1, 0, 0], k: 4.2 },
      { r: XY, p: oynaP(A.bedWindow, 1), n: [1, 0, 0], k: 4.5 },
      { r: [-6.3, 6, -8, 0], p: oynaP({ x: -6, z: -5.86, w: 1.43, y: ay + 1.22, h: 1.56 }, 1), n: [1, 0, 0], k: 2.6 },
    ],
    quyosh: [[A.livingWindow, XL], [kirish, XL], [A.kitchenWindow, XO]].map(([W, xona]) => ({ x: W.x, z0: W.z - W.w / 2, z1: W.z + W.w / 2, y0: W.y, y1: W.y + W.h, xona })),
  };
  return { api, provider, update, fixedSeats: shell.fixedSeats, nur };
}
