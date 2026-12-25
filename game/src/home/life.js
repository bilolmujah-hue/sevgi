import { createRadio } from './radio.js';
import { homeHands } from './hands.js';
import { shoppingBag, produce } from './produce.js';
import plan from './products.json' with { type: 'json' };
import { reachPoint } from '../interiors/doors.js';
import { blocksPath } from './passages.js';
import * as THREE from 'three';
import { call } from '../economy/index.js';
import { getSession, saveAvatar } from '../net/api.js';
import { showMenu } from '../ui/menu.js';
import { CLOTH } from '../player/avatar/options.js';
import { wardrobePanel, cookingGame, decorPanel } from './ui.js';
import { KINDS, STARTER, yawOf } from './catalog.js';
import { TRACKS } from './media.js';

// Uy hayoti (bog'lovchi): server (mebel, shkaf, oshxona, sovg'a, selfi), sherik bilan sinxron
// holat, juftlik harakatlari (rozilik bilan), maxsus kamera (ko'zgu, bezash, balkon, selfi).

const APT = 'apt-5-18';
const CUDDLE_GAP = 0.27; // divanda bir-biriga yaqinlashish (m)

export function createHomeLife({ economy, interiors, player, coop, hud, tod, renderer, camera, postfx, fade, getAvatar, getMyAvatar, previewAvatar, setMyAvatar, quality, canvas }) {
  const hands=homeHands(player,getAvatar,coop,()=>interiors.inside==='home');
  const online = () => !!getSession() && !getSession().offline;
  const roomId = () => coop?.roomId || '';
  const myId = () => getSession()?.chatId || 0;
  const fail = (e) => hud.toast(e?.message || 'Xato', 3000);
  let home = null; // serverdagi uy
  let wardrobe = null; // {field: [values]}
  let giftInv = {};
  let catalog = null;
  let api = null; // home/index.js api (interyer qurilgach)
  const ensureApi = () => (api ??= interiors.ctxOf('home').home);

  const radio=createRadio({context:ensureApi,home:()=>home,room:roomId,fail,hud});
  // ---------------------------------------------------------------- server
  async function refresh() {
    ensureApi();
    if (!online()) {
      if (!api.furniture.list.length) await api.furniture.setItems(STARTER);
      return null;
    }
    try {
      const d = await call(`/api/game/home?room=${encodeURIComponent(roomId())}`);
      home = d.home;
      api.anchors.setStock(home.stock);
      wardrobe = d.wardrobe;
      giftInv = d.gift_inventory || {};
      catalog = d.catalog;
      economy.apply?.({ money: d.money, needs: d.needs });
      await api.furniture.setItems(home.items);
      api.setGifts(home.gifts || []);
      api.setPhotos(home.photos || []);
      api.setDish(d.dish);
      api.setHangers(ownedColors());
      return d;
    } catch (e) {
      console.warn('[uy]', e);
      if (!api.furniture.list.length) await api.furniture.setItems(STARTER);
      return null;
    }
  }
  const ownedColors = () => (wardrobe?.top || [0, 1, 4]).map((i) => CLOTH[i]).concat((wardrobe?.outerColor || []).map((i) => CLOTH[i]));

  // ---------------------------------------------------------------- uyda paydo bo'lish
  async function spawn(role = 'inviter', { fadeIn = false } = {}) {
    ensureApi();
    const def = interiors.defOf('home');
    const sp = def.homeSpawn[role === 'invitee' ? 1 : 0];
    await interiors.enterAt('home', sp, { fadeIn });
  }

  // ---------------------------------------------------------------- sinxron holat
  let partnerWasOnline = false;
  function bindSync() {
    ensureApi();
    api.onSend((patch) => coop?.sendHome({ k: 's', p: patch }));
  }
  function onHome(d) {
    ensureApi();
    if (!d) return;
    if (d.k === 'hand')return hands.receive(d);
    if (d.k === 's' || d.k === 'full') api.receive(d.p);
    else if (d.k === 'tod' && Number.isFinite(d.h)) tod.setHour(d.h);
    else if (d.k === 'photo') refreshPhotos();
  }
  function onServer(m) {
    ensureApi();
    if (m.t !== 'home') return false;
    if (m.ev === 'radio')radio.sync().catch(fail);
    else if (m.ev === 'layout') {
      if(home)home.items=m.items;
      api.furniture.setItems(m.items).then(() => api.setGifts(home?.gifts || []));
    }
    else if (m.ev === 'stock') {
      if(home)home.stock=m.stock;
      api.anchors.setStock(m.stock);
      partnerBag=!!m.carrying;
    }
    else if (m.ev === 'dish') api.setDish(m.dish);
    else if (m.ev === 'gift') {
      if (home) home.gifts = m.gifts;
      api.setGifts(m.gifts);
      hud.toast(`${m.gift.from} sizga ${m.gift.label.toLowerCase()} sovg'a qildi 💝 Stolga qo'yildi`, 4500);
    } else if (m.ev === 'photos') refreshPhotos();
    return true;
  }
  async function refreshPhotos() {
    if (!online()) return;
    try {
      const d = await call(`/api/game/home/photos?room=${encodeURIComponent(roomId())}`);
      api.setPhotos(d.photos);
    } catch {}
  }

  // ---------------------------------------------------------------- maxsus kamera
  let camMode = null; // {kind, t, ...}
  const _v = new THREE.Vector3();
  const _t = new THREE.Vector3();
  function updateCamera(dt, cam) {
    if (!camMode) return false;
    camMode.t += dt;
    const k = Math.min(1, dt * 4);
    if (camMode.kind === 'mirror' || camMode.kind === 'selfie') {
      _t.copy(camMode.look);
      _v.copy(camMode.pos);
    } else if (camMode.kind === 'decor') {
      _t.copy(camMode.look);
      _v.copy(camMode.pos);
    } else if (camMode.kind === 'sunset') {
      const p = player.state.position;
      const y = camMode.yaw;
      // balkon tor (1.8 m): kamera yelka ortida, balkonning o'zida qoladi
      _v.set(p.x - Math.sin(y) * 0.75 - Math.cos(y) * 0.35, p.y + 1.8, p.z - Math.cos(y) * 0.75 + Math.sin(y) * 0.35);
      _t.set(p.x + Math.sin(y) * 30, p.y + 1.6 + Math.sin(camMode.t * 0.1) * 0.5, p.z + Math.cos(y) * 30);
    }
    if (!camMode.init) {
      cam.position.copy(_v);
      camMode.lookCur = _t.clone();
      camMode.init = true;
    }
    cam.position.lerp(_v, k);
    camMode.lookCur.lerp(_t, k);
    cam.lookAt(camMode.lookCur);
    return true;
  }
  const worldOf = (p) => interiors.toWorld('home', p);

  // ---------------------------------------------------------------- shkaf va ko'zgu
  async function wardrobe_() {
    const a = getMyAvatar();
    if (!a) return;
    api.apply({ ward: true });
    api.setHangers(ownedColors());
    const res = await wardrobePanel({
      mode: 'wardrobe',
      avatar: a,
      owned: online() ? wardrobe : null,
      gender: a.gender,
      onPreview: (x) => previewAvatar(x),
      onSave: (x) => saveLook(x, false),
    });
    api.apply({ ward: false });
    if (res) hud.toast('👗 Yangi kiyim! Sherigingiz ham ko\'radi', 2500);
  }

  async function saveLook(a, mirror) {
    if (!online()) {
      const r = await saveAvatar(a);
      if (r.ok) setMyAvatar(a);
      return r.ok ? { ok: true } : { error: r.error || r.message };
    }
    try {
      const d = await call('/api/game/wardrobe', { method: 'POST', body: { avatar: a, mirror } });
      wardrobe = d.wardrobe;
      setMyAvatar(d.avatar);
      return { ok: true };
    } catch (e) {
      return { error: e.message };
    }
  }

  async function mirror(where) {
    const a = getMyAvatar();
    if (!a) return;
    const M = where === 'bed' ? api.anchors.mirrorBed : api.anchors.mirrorBath;
    const n = { x: Math.sin(M.yaw), z: Math.cos(M.yaw) }; // ko'zgudan xonaga
    // o'yinchi ko'zguga qaraydi; kamera ko'zgu o'rnida — personajni old tomondan ko'rsatadi
    interiors.teleportLocal({ x: M.x + n.x * 0.75, y: api.ay, z: M.z + n.z * 0.75, yaw: M.yaw + Math.PI });
    // Idle animatsiyada gavda/bosh yonga burilgan turadi: boshning haqiqiy yo'nalishini o'lchab,
    // yuz ko'zguga qaraydigan qilib buramiz
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    let headBone = null;
    getAvatar()?.model?.traverse((o) => {
      if (!headBone && /Head$/.test(o.name)) headBone = o;
    });
    if (headBone) {
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(headBone.getWorldQuaternion(new THREE.Quaternion()));
      const want = Math.atan2(-n.x, -n.z);
      const have = Math.atan2(f.x, f.z);
      player.setYaw(player.state.yaw + Math.atan2(Math.sin(want - have), Math.cos(want - have)));
    }
    const head = worldOf({ x: M.x + n.x * 0.75, y: api.ay + 1.55, z: M.z + n.z * 0.75 });
    camMode = { kind: 'mirror', t: 0, pos: worldOf({ x: M.x + n.x * 0.1, y: api.ay + 1.7, z: M.z + n.z * 0.1 }), look: head.clone().add(new THREE.Vector3(0, -0.12, 0)) };
    player.setEnabled(false);
    await wardrobePanel({ mode: 'hair', avatar: a, gender: a.gender, onPreview: (x) => previewAvatar(x), onSave: (x) => saveLook(x, true) });
    camMode = null;
    player.setEnabled(true);
  }

  // ---------------------------------------------------------------- oshxona
  const partnerAt = (room) => coop?.partnerOnline && api.roomAt(...localOf(coop.partnerState.position)) === room;
  const localOf = (w) => {
    const o = interiors.toWorld('home', { x: 0, y: 0, z: 0 });
    return [w.x - o.x, w.z - o.z];
  };
  const bagMesh=shoppingBag(),partnerMesh=shoppingBag();
  let partnerBag=false, fridgeReach=0;
  const hasBag=()=>Object.keys(home?.bag||{}).length>0;
  let cart={},order=null,pick=null,paying=false;
  const total=()=>Object.entries(cart).reduce((sum,[key,n])=>sum+n*plan.goods[key][1],0);
  function changeCart(key,n) {
    const count=(cart[key]||0)+n;
    if(count)cart[key]=count;
    else delete cart[key];
    order=null;
    hud.toast('Savat · '+economy.fmt(total()),1700);
  }
  async function store(command,target) {
    if(paying||pick)return;
    const [action,key]=command.split(':');
    const where=interiors.inside;
    try {
      if(action==='goods' && where==='market'){
        const [label,price]=plan.goods[key];
        const n=cart[key]||0;
        const act=await showMenu({title:label,note:economy.fmt(price)+' · Savatda '+n+' dona',items:[
          {label:'Savatga olish',value:'add',disabled:n>=20||Object.values(cart).reduce((a,b)=>a+b,0)>=50},
          {label:'Javonga qaytarish',value:'remove',disabled:!n}
        ]});
        if(interiors.inside!==where)return;
        if(act==='remove')changeCart(key,-1);
        if(act==='add'){
          const object=produce(key);
          object.position.copy(target);
          interiors.activeScene().add(object);
          pick={object,key,target,t:0,start:player.state.position.clone()};
        }
        return;
      }
      if(action==='checkout' && where==='market'){
        const items=Object.entries(cart).map(([k,n])=>({label:plan.goods[k][0]+' × '+n,sub:economy.fmt(n*plan.goods[k][1]),value:k,disabled:true}));
        if(!items.length)return hud.toast('Savat bo‘sh',1800);
        items.push({label:'To‘lash',value:'pay',disabled:!online()||!home});
        const note='Jami '+economy.fmt(total())+(!online()?' · To‘lov uchun server kerak':'');
        if(await showMenu({title:'Kassa',items,note})!=='pay'||paying||where!==interiors.inside)return;
        paying=true;
        order??=crypto.randomUUID();
        const d=await call('/api/game/shop/checkout',{method:'POST',body:{home_id:home.id,room_id:roomId()||null,order,cart}});
        updateStock(d);
        cart={};
        order=null;
        hud.toast('Xarid tayyor. Uyda paketni muzlatkichga joylang.',3300);
      }else if(action==='furniture'&&where==='mall'){
        const f=catalog?.furniture?.[key];
        if(!f||!home)return hud.toast('Mebel xaridi uchun server kerak',2200);
        const act=await showMenu({title:f.label,note:'Xarid uy omboriga yetkaziladi',items:[
          {label:'Sotib olish',sub:economy.fmt(f.price),value:'yes',disabled:f.price>economy.state.money||!home.editable}
        ]});
        if(act!=='yes'||paying||where!==interiors.inside)return;
        paying=true;
        const d=await call('/api/game/home/buy',{method:'POST',body:{home_id:home.id,kind:key,delivery:true,room_id:roomId()||null}});
        economy.apply?.({money:d.money,needs:d.needs});
        Object.assign(home,{items:d.items,level:d.level,comfort:d.comfort});
        hud.toast(f.label+' uyga yetkazildi · Bezash → Omborim',3300);
      }
    } catch(e){fail(e)} finally{paying=false}
  }
  function updateStock(d){
    Object.assign(home,{stock:d.stock,bag:d.bag});
    api.anchors.setStock(d.stock);
    economy.apply?.({money:d.money});
  }
  function carry(mesh,who,show){
    const hand=who?.alive?.b('LeftHand');
    mesh.visible=!!(hand && show && who.root.visible);
    if(!mesh.visible)return;
    const scene=interiors.activeScene();
    if(mesh.parent!==scene)scene.add(mesh);
    hand.getWorldPosition(mesh.position);
    mesh.rotation.y=who.root.rotation.y;
  }
  async function cook(together = false) {
    if(api.state.fridge)return;
    fridgeReach=.75;
    await new Promise(r=>setTimeout(r,240));
    api.apply({ fridge: true });
    await new Promise(r=>setTimeout(r,480));
    const stock=home?.stock || plan.initial;
    const dishes = catalog?.dishes || {};
    const entries=Object.entries(dishes).map(([k,d])=>{
      const recipe=Object.entries(d.recipe);
      const missing=recipe.find(([key,n])=>(stock[key]||0)<n);
      const sub=missing ? plan.goods[missing[0]][0]+" yetishmaydi, do'kondan oling" :
        recipe.map(([key,n])=>plan.goods[key][0]+' '+n).join(', ');
      return {label:d.label,sub,value:k,disabled:!!missing};
    });
    if(hasBag())entries.unshift({label:'Paketni muzlatkichga joylash',value:'unpack'});
    const list=Object.entries(stock).filter(([,n])=>n).map(([k,n])=>plan.goods[k][0]+' × '+n);
    const v = await showMenu({
      title: 'Muzlatkich',
      note: (list.join(' · ')||"Muzlatkich bo'sh")+(online()?'':" · Oflayn ko‘rish. Pishirish uchun lokal server kerak."),
      items: entries,
    });
    api.apply({ fridge: false });
    if(v==='unpack'){
      try {
        updateStock(await call('/api/game/home/unpack',{method:'POST',body:{home_id:home.id,room_id:roomId()||null}}));
        hud.toast('Mahsulotlar joylandi',2200);
      } catch(e){fail(e)}
      return;
    }
    if (!v) return;
    try {
      const st = await call('/api/game/home/cook/start', { method: 'POST', body: { dish: v, room_id: roomId() } });
      economy.apply?.({ money: st.money });
      const S = api.anchors.stove;
      interiors.teleportLocal({ x: S.x, y: api.ay, z: S.z + 0.75, yaw: Math.PI });
      api.apply({ cooking: { dish: v, by: myId() } });
      const with2 = together || partnerAt('kitchen');
      const q = await cookingGame(st.label, { together: with2 });
      if (q == null) {
        api.apply({ cooking: null });
        return hud.toast('Ovqat pishirish to\'xtatildi', 2000);
      }
      const d = await call('/api/game/home/cook/finish', { method: 'POST', body: { quality: q, together: with2, room_id: roomId() } });
      api.apply({ cooking: null });
      updateStock(d);
      api.setDish(d.dish);
      hud.toast(`🍽 ${d.dish.label} tayyor (${Math.round(d.dish.quality * 100)}%)! Stolga qo'yildi — 2 porsiya`, 3500);
    } catch (e) {
      api.apply({ cooking: null });
      fail(e);
    }
  }
  async function eat() {
    try {
      const d = await call('/api/game/home/eat', { method: 'POST', body: { room_id: roomId() } });
      economy.apply?.({ needs: d.needs });
      api.setDish(d.dish);
      getAvatar()?.gesture?.('eat');
      hud.toast(`😋 ${d.label} — yoqimli ishtaha! To'qlik ${d.needs.hunger}%`, 3000);
    } catch (e) {
      fail(e);
    }
  }
  let kettleT = 0;
  function tea() {
    if (kettleT > 0) return;
    kettleT = 4;
    interiors.updateExtra.kettleBoil = true;
    hud.toast('🍵 Choynak qaynayapti…', 2500);
  }
  async function drinkTea() {
    const together = coop?.partnerOnline && interiors.partnerSeat(coop.partnerState.a)?.seat?.dining;
    try {
      const d = online() ? await call('/api/game/home/act', { method: 'POST', body: { kind: 'tea', together: !!together, room_id: roomId() } }) : null;
      if (d) economy.apply?.({ needs: d.needs });
      getAvatar()?.gesture?.('tea');
      api.setTea(Math.max(0, api.state.tea - 1));
      hud.toast(d ? `🍵 Mazali choy! Kayfiyat ${d.needs.mood}%${together ? ' 💞' : ''}` : '🍵 Mazali choy!', 2800);
    } catch (e) {
      api.setTea(Math.max(0, api.state.tea - 1));
      if (e.status === 429) hud.toast('🍵 Choy ichdingiz', 2000);
      else fail(e);
    }
  }

  // ---------------------------------------------------------------- dush
  async function shower() {
    const S = api.anchors.shower;
    api.apply({ shower: true });
    interiors.teleportLocal({ x: S.x, y: api.ay, z: S.z, yaw: Math.PI });
    await fade.out(500);
    fade.text('🚿 Dush qabul qilyapsiz…');
    let msg = '🚿 Tetiklashdingiz!';
    try {
      if (online()) {
        const d = await call('/api/game/home/act', { method: 'POST', body: { kind: 'shower', room_id: roomId() } });
        economy.apply?.({ needs: d.needs });
        msg = `🚿 Tetiklashdingiz! Kayfiyat ${d.needs.mood}%`;
      }
    } catch (e) {
      msg = e.status === 429 ? 'Hozirgina dush qabul qildingiz' : e.message;
    }
    await new Promise((r) => setTimeout(r, 2200));
    fade.text('');
    api.apply({ shower: false });
    interiors.teleportLocal({ x: S.x + 1.1, y: api.ay, z: S.z - 0.4, yaw: -Math.PI / 2 });
    await fade.in(500);
    hud.toast(msg, 3000);
  }

  // ---------------------------------------------------------------- uxlash (ertalabgacha)
  async function sleep(together = false) {
    try {
      await fade.out(700);
      fade.text(together ? '💤 Birga uxlayapsizlar…' : '💤 Uxlayapsiz…');
      let d = null;
      if (online()) d = await call('/api/game/sleep', { method: 'POST', body: { key: APT, room_id: roomId() || null } });
      if (d) economy.apply?.({ needs: d.needs });
      tod.setHour(7.0);
      if (together) coop?.sendHome({ k: 'tod', h: 7.0 });
      await new Promise((r) => setTimeout(r, 1500));
      interiors.standUp();
      fade.text('☀️ Xayrli tong!');
      await new Promise((r) => setTimeout(r, 700));
      fade.text('');
      await fade.in(700);
      hud.toast(d ? `Yaxshi dam oldingiz: energiya ${d.needs.energy}%, kayfiyat ${d.needs.mood}%` : 'Xayrli tong!', 3500);
    } catch (e) {
      fade.text('');
      await fade.in(300);
      fail(e);
    }
  }

  // ---------------------------------------------------------------- balkon
  const isSunsetTime = () => tod.state.hour > 16.3 && tod.state.hour < 20.5;
  async function sunset(together = false) {
    const B = api.anchors.balcony;
    // balkon +X ga qaragan: quyosh orqada bo'lsa ham manzara balkon ro'parasida
    const yaw = THREE.MathUtils.clamp(api.view.sunYaw(), Math.PI / 2 - 0.9, Math.PI / 2 + 0.9);
    const side = together ? (coop.action?.role === 'lead' ? -0.4 : 0.4) : 0;
    interiors.teleportLocal({ x: B.x + 0.1 + Math.cos(yaw) * side, y: api.ay, z: B.z - Math.sin(yaw) * side, yaw });
    camMode = { kind: 'sunset', t: 0, yaw };
    player.setEnabled(false);
    hud.toast(isSunsetTime() ? '🌇 Quyosh botmoqda…' : '🏙 Shahar manzarasi', 2500);
    await new Promise((r) => setTimeout(r, 9000));
    camMode = null;
    player.setEnabled(true);
    if (!online()) return;
    try {
      const d = await call('/api/game/home/act', { method: 'POST', body: { kind: 'sunset', together, room_id: roomId() } });
      economy.apply?.({ needs: d.needs });
      hud.toast(`Go'zal manzara ✨ Kayfiyat ${d.needs.mood}%`, 2500);
    } catch {}
  }

  async function music() {
    if(online() && await radio.menu())return;
    if(api.state.music>=0)return api.apply({music:-1});
    const v = await showMenu({ title: '🎵 Musiqa markazi', note: "Kuylar o'yin uchun yaratilgan (litsenziya muammosi yo'q)", items: TRACKS.map((t, i) => ({ label: `♪ ${t.label}`, sub: t.sub, value: String(i) })) });
    if (v == null) return;
    api.apply({ music: Number(v) });
    if (online()) call('/api/game/home/act', { method: 'POST', body: { kind: 'music', room_id: roomId() } }).then((d) => economy.apply?.({ needs: d.needs })).catch(() => {});
  }

  // ---------------------------------------------------------------- sovg'a do'koni (Navro'z)
  async function giftShop() {
    if (!online()) return hud.toast("Xarid server bilan ishlaydi: o'yinni Telegram'dan oching", 3000);
    if (!catalog) await refresh();
    const g = catalog?.gifts || {};
    const v = await showMenu({ title: "🌹 Gul va shokolad", note: `Sovg'ani uyda sherigingizga bering (❤ menyusi). Sizda: 🌹 ${giftInv.gul || 0} · 🍫 ${giftInv.shokolad || 0}`, items: Object.entries(g).map(([k, it]) => ({ label: it.label, sub: economy.fmt(it.price), value: k, disabled: it.price > economy.state.money })) });
    if (!v) return;
    try {
      const d = await call('/api/game/gift/buy', { method: 'POST', body: { kind: v } });
      giftInv = d.inventory;
      economy.apply?.({ money: d.money });
      hud.toast(`🎁 ${d.label} olindi. Uyda sherigingizga sovg'a qiling`, 3000);
    } catch (e) {
      fail(e);
    }
  }

  // ---------------------------------------------------------------- bezash rejimi
  let decor = null;
  const DECOR_ROOMS = [['living', 'Mehmonxona'], ['bed', 'Yotoqxona'], ['hall', 'Dahliz']];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function decorView(room) {
    const [x0, x1, z0, z1] = api.rooms[room];
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const span = Math.max(x1 - x0, z1 - z0);
    camMode = { kind: 'decor', t: 0, pos: worldOf({ x: cx, y: api.ay + 2.9 - 0.05, z: cz + span * 0.18 }), look: worldOf({ x: cx, y: api.ay, z: cz - 0.2 }) };
    // shiftdan pastda (xona ichida), keng ko'rish
    camMode.pos = worldOf({ x: cx, y: api.ay + 2.75, z: z1 - 0.3 });
    camMode.look = worldOf({ x: cx, y: api.ay, z: cz - (z1 - z0) * 0.12 });
    camera.fov = 70;
    camera.updateProjectionMatrix();
  }
  function clampItem(it) {
    const k = KINDS[it.kind];
    const room = api.roomAt(it.x, it.z) || decor.room;
    const [x0, x1, z0, z1] = api.rooms[room === 'kitchen' || room === 'bath' || room === 'balcony' ? decor.room : room];
    if (k.wall) {
      // eng yaqin devorga yopishadi, xonaga qaraydi
      const d = [[it.x - x0, 'w'], [x1 - it.x, 'e'], [it.z - z0, 's'], [z1 - it.z, 'n']].sort((a, b) => a[0] - b[0])[0][1];
      if (d === 'w') Object.assign(it, { x: x0 + 0.07, r: 2, z: THREE.MathUtils.clamp(it.z, z0 + 0.6, z1 - 0.6) });
      if (d === 'e') Object.assign(it, { x: x1 - 0.07, r: 6, z: THREE.MathUtils.clamp(it.z, z0 + 0.6, z1 - 0.6) });
      if (d === 's') Object.assign(it, { z: z0 + 0.07, r: 0, x: THREE.MathUtils.clamp(it.x, x0 + 0.6, x1 - 0.6) });
      if (d === 'n') Object.assign(it, { z: z1 - 0.07, r: 4, x: THREE.MathUtils.clamp(it.x, x0 + 0.6, x1 - 0.6) });
      return it;
    }
    const [w, dd] = k.size || k.foot || [0.5, 0.5];
    const yaw = yawOf(it.r);
    const hx = (Math.abs(Math.cos(yaw)) * w + Math.abs(Math.sin(yaw)) * dd) / 2 + 0.06;
    const hz = (Math.abs(Math.sin(yaw)) * w + Math.abs(Math.cos(yaw)) * dd) / 2 + 0.06;
    it.x = THREE.MathUtils.clamp(it.x, x0 + hx, x1 - hx);
    it.z = THREE.MathUtils.clamp(it.z, z0 + hz, z1 - hz);
    return it;
  }
  /** Yangi olingan buyum joyi: devorga osiladigani — bo'sh devorga, qolgani xona o'rtasiga */
  const DEVOR = {
    living: [[11.2, 4], [17, 4], [10.4, 0], [13.4, 4], [14.4, 0]],
    bed: [[-9.2, 6], [-8.4, 6]],
    hall: [[6.6, 4], [8.4, 4]],
  };
  function yangiJoy(kind) {
    const [x0, x1, z0, z1] = api.rooms[decor.room];
    if (!KINDS[kind].wall) return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: 0 };
    const osilgan = api.furniture.list.filter((i) => KINDS[i.kind]?.wall);
    let eng = null;
    for (const [q, r] of DEVOR[decor.room]) {
      const n = r === 6 ? { x: x1 - 0.07, z: q, r } : { x: q, z: r === 4 ? z1 - 0.07 : z0 + 0.07, r };
      const d = Math.min(9, ...osilgan.map((i) => Math.hypot(i.x - n.x, i.z - n.z)));
      if (!eng || d > eng.d + 0.01) eng = { d, n };
      if (d > 2) break;
    }
    return eng.n;
  }
  let selBox = null;
  function select(id) {
    decor.sel = id;
    if (selBox) selBox.parent?.remove(selBox);
    selBox = null;
    const obj = id != null ? api.furniture.objectOf(id) : null;
    if (obj) {
      selBox = new THREE.BoxHelper(obj, '#ffb648');
      selBox.material.depthTest = false;
      selBox.renderOrder = 20;
      interiors.activeScene().add(selBox);
    }
    decor.ui.setSelected(obj ? KINDS[api.furniture.list.find((x) => x.id === id).kind].label : null);
  }
  function pickFurniture(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }
  function floorPoint() {
    plane.constant = -(interiors.toWorld('home', { x: 0, y: api.ay, z: 0 }).y);
    const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return null;
    const o = interiors.toWorld('home', { x: 0, y: 0, z: 0 });
    return { x: hit.x - o.x, z: hit.z - o.z };
  }
  function onDown(ev) {
    if (!decor || ev.target !== canvas) return;
    pickFurniture(ev);
    const objs = api.furniture.entries().filter((e) => e.obj).map((e) => e.obj);
    const hits = raycaster.intersectObjects(objs, true);
    let id = null;
    if (hits.length) {
      let o = hits[0].object;
      while (o && o.userData.itemId == null) o = o.parent;
      id = o?.userData.itemId ?? null;
    }
    select(id);
    decor.drag = id != null;
    ev.stopPropagation();
  }
  function onMove(ev) {
    if (!decor?.drag || decor.sel == null) return;
    pickFurniture(ev);
    const p = floorPoint();
    if (!p) return;
    const it = { ...api.furniture.list.find((x) => x.id === decor.sel) };
    it.x = p.x;
    it.z = p.z;
    clampItem(it);
    api.furniture.preview(it.id, it.x, it.z, it.r);
    selBox?.update();
    decor.dirty = true;
    ev.stopPropagation();
  }
  function onUp() {
    if (decor) decor.drag = false;
  }

  async function enterDecor() {
    if (decor) return;
    if (online() && home && !home.editable) return hud.toast('Bu uyni faqat egalari bezay oladi', 3000);
    interiors.standUp();
    player.setEnabled(false);
    decor = { room: 'living', sel: null, drag: false, dirty: false, ui: null };
    decor.ui = decorPanel({ onAction: decorAction });
    decor.ui.setRooms(DECOR_ROOMS, decor.room);
    decor.ui.setSelected(null);
    decorView(decor.room);
    canvas.addEventListener('pointerdown', onDown, true);
    addEventListener('pointermove', onMove, true);
    addEventListener('pointerup', onUp, true);
    hud.toast(home ? `🏠 Uy darajasi ${home.level}/5 · qulaylik ${home.comfort}` : '🛋 Bezash (server bilan aloqa yo\'q: saqlanmaydi)', 3000);
  }
  async function exitDecor(save) {
    if (!decor) return;
    if (save && decor.dirty) { if (!await saveLayout()) return; }
    else if (decor.dirty) await refresh();
    canvas.removeEventListener('pointerdown', onDown, true);
    removeEventListener('pointermove', onMove, true);
    removeEventListener('pointerup', onUp, true);
    select(null);
    decor.ui.close();
    decor = null;
    camMode = null;
    player.setEnabled(true);
  }
  async function saveLayout() {
    const blocked = api.furniture.list.find(blocksPath);
    if (blocked) {
      select(blocked.id);
      hud.toast(KINDS[blocked.kind].label + " eshik yo'lini to'smoqda. Boshqa joy tanlang.", 3500);
      return false;
    }
    if (!online()) {
      hud.toast("Server bilan aloqa yo'q: joylashuv faqat shu safar", 2500);
      return true;
    }
    try {
      const items = api.furniture.list.map(({ id, x, z, r }) => ({ id, x, z, r }));
      const saved=await call('/api/game/home/layout', { method: 'POST', body: { home_id: home.id, items, room_id: roomId() || null } });
      home.items=saved.items;
      decor.dirty = false;
      hud.toast('✔ Joylashuv saqlandi (sherigingizda ham)', 2500);
      return true;
    } catch (e) {
      fail(e);
    }
  }
  async function decorAction(a) {
    if (!decor) return;
    if (a.startsWith('room:')) {
      decor.room = a.slice(5);
      decor.ui.setRooms(DECOR_ROOMS, decor.room);
      select(null);
      return decorView(decor.room);
    }
    if (a === 'exit') return exitDecor(false);
    if (a === 'save') return exitDecor(true);
    const it = api.furniture.list.find((x) => x.id === decor.sel);
    if (a === 'rot' && it) {
      if (KINDS[it.kind].wall) return;
      const n = { ...it, r: (it.r + 1) % 8 };
      clampItem(n);
      api.furniture.preview(n.id, n.x, n.z, n.r);
      selBox?.update();
      decor.dirty = true;
    } else if (a === 'sell' && it) {
      if (!online()) return hud.toast("Sotish server bilan ishlaydi", 2500);
      const price = catalog?.furniture?.[it.kind]?.price || 0;
      const ok = await showMenu({ title: `${KINDS[it.kind].label}ni sotish`, note: it.paid ? `Qaytadigan pul: ${economy.fmt(Math.floor(price / 2))}` : "Boshlang'ich (bepul) mebel: pul qaytmaydi", items: [{ label: '🗑 Ha, sotish', value: 'y' }] });
      if (ok !== 'y') return;
      try {
        if (decor.dirty && !await saveLayout()) return;
        const d = await call('/api/game/home/sell', { method: 'POST', body: { home_id: home.id, item_id: it.id, room_id: roomId() || null } });
        economy.apply?.({ money: d.money });
        Object.assign(home, { items: d.items, level: d.level, comfort: d.comfort });
        select(null);
        await api.furniture.setItems(d.items);
        hud.toast(d.refund ? `Sotildi: +${economy.fmt(d.refund)}` : 'Olib tashlandi', 2500);
      } catch (e) {
        fail(e);
      }
    } else if (a === 'storage') {
      const placed=new Set(api.furniture.list.map(i=>i.id));
      const stock=(home?.items||[]).filter(i=>i.stored && !placed.has(i.id));
      if(!stock.length)return hud.toast("Ombor bo‘sh. Navro‘zning 2-qavatida mebel do‘koni bor.",3200);
      const id=await showMenu({title:'Omborim',note:'Xonaga joylash uchun tanlang',items:stock.map(i=>({label:KINDS[i.kind].label,value:String(i.id)}))});
      const item=stock.find(i=>String(i.id)===id);
      if(!item||!decor)return;
      const placedItem={...item,...yangiJoy(item.kind),stored:false};
      await api.furniture.setItems([...api.furniture.list,placedItem]);
      select(item.id);
      decor.dirty=true;
    }
  }

  // ---------------------------------------------------------------- juftlik harakatlari (uyda)
  const atHome = () => interiors.inside === 'home';
  const partnerSeat = () => (coop?.partnerOnline ? interiors.partnerSeat(String(coop.partnerState.a).split('|')[0]) : null);
  const mySeat = () => interiors.seat;
  const partnerNear = (d = 3) => coop?.partnerOnline && coop.partnerState.position.distanceTo(player.state.position) < d;
  const seatCode = () => interiors.actionCode();
  let cuddleW = 0;
  let cuddleDir = 1;
  let yostiqKalit = '';
  let pCuddleW = 0;
  let movieT = 0;

  function defineCouple() {
    if (!coop) return;
    coop.defineAction('cuddle', {
      label: "🤗 Bag'riga bosib o'tirish",
      ask: "divanda bag'ringizga bosib o'tirishni",
      endLabel: "Qo'yib yuborish",
      available: () => {
        const a = mySeat();
        const b = partnerSeat()?.seat;
        return atHome() && a?.sofa && b?.sofa && !a.lie && !b.lie && a.item === b.item;
      },
      code: () => `${seatCode()}|cuddle`,
      lock: true,
      start() {
        const me = interiors.myPose();
        const pp = partnerSeat();
        if (!me || !pp) return;
        const d = pp.position.clone().sub(me.position);
        d.y = 0;
        const len = d.length();
        const off = d.normalize().multiplyScalar(Math.max(0, len / 2 - CUDDLE_GAP));
        interiors.setSeatOffset(off);
        interiors.setPartnerOffset(off.clone().multiplyScalar(-1));
        // sherik qaysi tomonda (o'ng qo'l o'qi bo'yicha)
        const right = new THREE.Vector3(-Math.cos(me.yaw), 0, Math.sin(me.yaw));
        cuddleDir = right.dot(d) > 0 ? -1 : 1;
        call('/api/game/home/act', { method: 'POST', body: { kind: 'cuddle', together: true, room_id: roomId() } }).then((x) => economy.apply?.({ needs: x.needs })).catch(() => {});
      },
      stop() {
        interiors.setSeatOffset(null);
        interiors.setPartnerOffset(null);
      },
    });
    coop.defineAction('movie', {
      label: "🎬 Birga kino ko'rish",
      ask: "divanda birga kino ko'rishni",
      endLabel: 'Kinoni tugatish',
      available: () => atHome() && mySeat()?.sofa && partnerSeat()?.seat?.sofa && api.furniture.byKind('tv').length > 0,
      code: () => seatCode(),
      start(role) {
        movieT = 0;
        if (role === 'lead') api.apply({ tv: { on: true, ch: 3 }, dim: true, curtains: { living: 1 } });
        hud.toast('🎬 "Toshkent tunlari" boshlandi. Chiroqlar pasaydi', 3000);
      },
      stop(role) {
        if (role === 'lead') api.apply({ dim: false });
        else api.apply({ dim: false });
        if (movieT > 30 && online()) call('/api/game/home/act', { method: 'POST', body: { kind: 'movie', together: true, room_id: roomId() } }).then((x) => economy.apply?.({ needs: x.needs })).catch(() => {});
      },
    });
    coop.defineAction('sleep2', {
      label: '💤 Birga uxlash',
      ask: 'birga uxlashni (ertalabgacha)',
      available: () => atHome() && mySeat()?.bed && partnerSeat()?.seat?.bed,
      code: () => seatCode(),
      timed: 3,
      async start() {
        await sleep(true);
      },
    });
    coop.defineAction('cook2', {
      label: '🍳 Birga ovqat pishirish',
      ask: 'birga ovqat pishirishni',
      available: () => atHome() && !mySeat() && api.roomAt(...localOf(player.state.position)) === 'kitchen' && partnerAt('kitchen') && !api.state.cooking,
      code: () => '',
      timed: 1,
      start(role) {
        if (role === 'lead') cook(true);
        else {
          const S = api.anchors.stove;
          interiors.teleportLocal({ x: S.x + 0.7, y: api.ay, z: S.z + 0.7, yaw: Math.PI * 1.2 });
          hud.toast('🍳 Sherigingiz pishiryapti, siz yordam beryapsiz: ovqat mazaliroq chiqadi', 3500);
        }
      },
    });
    for (const [kind, label] of [['gul', '🌹 Gul sovg\'a qilish'], ['shokolad', '🍫 Shokolad sovg\'a qilish']]) {
      coop.defineAction('gift_' + kind, {
        label,
        ask: kind === 'gul' ? 'gul sovg\'asini qabul qilishni' : 'shokolad sovg\'asini qabul qilishni',
        available: () => atHome() && !mySeat() && (giftInv[kind] || 0) > 0 && partnerNear(3),
        code: () => '',
        timed: 1,
        async start(role) {
          if (role !== 'lead') return;
          try {
            const d = await call('/api/game/gift/give', { method: 'POST', body: { kind, room_id: roomId() } });
            giftInv = d.inventory;
            if (home) home.gifts = d.gifts;
            api.setGifts(d.gifts);
            hud.toast(`💝 ${d.gift.label} sovg'a qilindi — stolga qo'yildi`, 3500);
          } catch (e) {
            fail(e);
          }
        },
      });
    }
    coop.defineAction('selfie', {
      label: '🤳 Birga selfi',
      ask: 'birga selfi tushishni',
      available: () => atHome() && !mySeat() && partnerNear(2.5),
      code: (role) => (role === 'lead' ? 'hold:1' : 'hold:0'),
      lock: true,
      timed: 3.2,
      start(role) {
        const P = coop.partnerState;
        const me = player.state.position;
        if (role === 'follow') {
          // yetakchining o'ng yonida, bir tomonga qaraymiz
          const r = new THREE.Vector3(-Math.cos(P.yaw), 0, Math.sin(P.yaw));
          const t = P.position.clone().addScaledVector(r, 0.55);
          player.teleport({ x: t.x, y: P.position.y, z: t.z });
          player.setYaw(P.yaw);
          return;
        }
        const yaw = player.state.yaw;
        const r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
        const mid = me.clone().addScaledVector(r, 0.28);
        const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        camMode = { kind: 'selfie', t: 0, pos: mid.clone().addScaledVector(f, 1.25).add(new THREE.Vector3(0, 1.65, 0)), look: mid.clone().add(new THREE.Vector3(0, 1.45, 0)) };
        setTimeout(() => takeSelfie(), 1600);
      },
      stop() {
        if (camMode?.kind === 'selfie') camMode = null;
      },
    });
    coop.defineAction('sunset2', {
      label: '🌇 Birga quyosh botishini tomosha qilish',
      ask: "balkonda birga manzarani tomosha qilishni",
      available: () => atHome() && !mySeat() && api.roomAt(...localOf(player.state.position)) === 'balcony' && partnerAt('balcony'),
      code: () => 'hold:' + (coop.action?.role === 'lead' ? 1 : 0),
      lock: true,
      timed: 9.5,
      start() {
        sunset(true);
      },
    });
  }

  async function takeSelfie() {
    if (camMode?.kind !== 'selfie') return;
    // kadrni hozir chizib, darhol nusxa olamiz (preserveDrawingBuffer shart emas)
    postfx.render(0);
    const src = renderer.domElement;
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 270;
    const g = c.getContext('2d');
    const ar = src.width / src.height;
    const sw = ar > 4 / 3 ? src.height * (4 / 3) : src.width;
    const sh = ar > 4 / 3 ? src.height : src.width / (4 / 3);
    g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 360, 270);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = '600 14px system-ui';
    g.fillText(`💞 ${new Date().toLocaleDateString('uz')}`, 10, 260);
    const img = c.toDataURL('image/jpeg', 0.72);
    hud.toast('📸 Chik! Rasm ramkaga qo\'yildi', 2500);
    if (!online()) return;
    try {
      await call('/api/game/home/photo', { method: 'POST', body: { image: img, room_id: roomId() } });
      coop?.sendHome({ k: 'photo' });
      await refreshPhotos();
      call('/api/game/home/act', { method: 'POST', body: { kind: 'selfie', together: true, room_id: roomId() } }).then((x) => economy.apply?.({ needs: x.needs })).catch(() => {});
    } catch (e) {
      fail(e);
    }
  }

  /** Mening pozam (sit/lie dan keyin): divanda bag'riga bosish */
  function applyMyPose(character, dt) {
    const on = coop?.action?.name === 'cuddle';
    cuddleW += ((on ? 1 : 0) - cuddleW) * Math.min(1, dt * 4);
    character.applyCuddle?.(cuddleW, cuddleDir, coop?.partner?.character);
  }
  /** Yotgan yoki quchoqlashgan odam tanasiga kiradigan bezak yostiqlar olib qo'yiladi */
  function yostiqlar() {
    const band = [mySeat(), partnerSeat()?.seat].filter(Boolean);
    const quchoq = cuddleW > 0.2 || pCuddleW > 0.2;
    const kalit = `${quchoq}|${band.filter((s) => s.lie).map((s) => s.key).join()}|${api.furniture.entries().length}`;
    if (kalit === yostiqKalit) return;
    yostiqKalit = kalit;
    for (const e of api.furniture.entries()) {
      const yotgan = band.some((s) => s.lie && String(s.key).startsWith(`f${e.data.id}:`));
      e.obj?.traverse((o) => {
        if (o.name === 'yostiq') o.visible = !quchoq && !yotgan;
        else if (o.name === 'boshYostiq') o.visible = yotgan;
      });
    }
    const yon = band.filter((s) => s.bed).map((s) => s.side);
    for (const o of api.karavotYostiq) o.visible = o.userData.q ? yon.includes(o.userData.q) === !!o.userData.ez : !yon.length;
  }
  /** Karavotda kimdir yotsa, yopinchiq uning ustiga yopiladi. Poza o'zgarganda biroz vaqt qayta hisoblanadi, keyin tinch turadi */
  let yopKalit = '';
  let yopT = 0;
  function yopinchiqYop(dt) {
    const odam = [];
    const men = getAvatar(), u = coop?.partner?.character;
    if (mySeat()?.bed && men?.karavotda) odam.push(men);
    if (partnerSeat()?.seat?.bed && u?.karavotda && u.root.visible) odam.push(u);
    const { bosh, yotgan } = api.yopinchiq;
    bosh.visible = !odam.length;
    yotgan.visible = !!odam.length;
    const kalit = odam.map((c) => `${c.gender}${c.root.position.x.toFixed(2)}`).join();
    if (kalit !== yopKalit) {
      yopKalit = kalit;
      yopT = 0.6;
    }
    if (!odam.length || yopT <= 0) return;
    yopT -= dt;
    for (const c of odam) c.root.updateMatrixWorld(true);
    yotgan.userData.yop(odam.map((c) => ({ alive: c.alive, yubka: !!c.yubkada?.() })));
  }
  /** Sherik pozasi (coop chaqiradi): kod oxirida |cuddle */
  function partnerPose(character, code, dt) {
    const on = String(code).endsWith('|cuddle');
    pCuddleW += ((on ? 1 : 0) - pCuddleW) * Math.min(1, dt * 4);
    if (pCuddleW > 0.01) character.applyCuddle?.(pCuddleW, -cuddleDir, getAvatar());
  }

  // ---------------------------------------------------------------- har kadr
  function update(dt) {
    if (!api) return;
    hands.update(dt);
    if(online()&&home)radio.update(dt,atHome());
    carry(bagMesh,getAvatar(),hasBag() || (interiors.inside==='market' && Object.keys(cart).length>0));
    if(pick){
      const a=getAvatar(),p=player.state.position;
      const t=Math.min(1,pick.t+=dt/.86);
      if(pick.start.distanceTo(p)>.31 || interiors.inside!=='market'){
        pick.object.removeFromParent();
        pick=null;
      }else{
        const item=pick.object;
        const dest=bagMesh.visible?bagMesh.position.clone():a.alive?.b('LeftHand')?.getWorldPosition(new THREE.Vector3())||p.clone();
        const s=THREE.MathUtils.smoothstep(t,.22,.94);
        item.position.copy(pick.target).lerp(dest,s);
        item.position.y+=Math.sin(s*Math.PI)*.26;
        reachPoint(a,item.position,Math.min(1,t*5,(1-t)*8),'Right');
        if(t>=1){
          item.removeFromParent();
          changeCart(pick.key,1);
          pick=null;
        }
      }
    }
    carry(partnerMesh,coop?.partner?.character,partnerBag && coop?.partnerOnline);
    if(fridgeReach>0){
      fridgeReach=Math.max(0,fridgeReach-dt);
      reachPoint(getAvatar(),api.anchors.fridgeHandle.getWorldPosition(_v),Math.sin(Math.PI*fridgeReach/.75));
    }
    if (kettleT > 0) {
      kettleT -= dt;
      if (kettleT <= 0) {
        interiors.updateExtra.kettleBoil = false;
        api.setTea(2);
        hud.toast("🍵 Choy tayyor: 2 piyola ovqat stoliga qo'yildi", 3000);
      }
    }
    if (coop?.action?.name === 'movie') movieT += dt;
    yostiqlar();
    yopinchiqYop(dt);
    // sherik qaytib kirsa — mezbon uy holatini to'liq yuboradi
    const po = !!coop?.partnerOnline;
    if (po && !partnerWasOnline && coop.room?.role === 'inviter') coop.sendHome({ k: 'full', p: { ...api.state, cooking: api.state.cooking } });
    partnerWasOnline = po;
  }

  // home/index.js ga amallar
  function bindActions() {
    ensureApi();
    Object.assign(api.actions, {
      hand:hands.begin,
      radio,
      wardrobe: wardrobe_,
      mirror,
      cook: () => cook(false),
      eat,
      tea,
      drinkTea,
      shower,
      sleep: () => sleep(false),
      sunset: () => sunset(false),
      music,
      decor: enterDecor,
      canDecor: () => !online() || !!home?.editable,
      isSunsetTime,
      myId,
    });
  }

  return {
    async start(role) {
      ensureApi();
      bindSync();
      bindActions();
      defineCouple();
      await refresh();
    },
    spawn,
    refresh,
    onHome,
    onServer,
    update,
    updateCamera,
    applyMyPose,
    partnerPose,
    store,
    radio,
    hands,
    giftShop,
    enterDecor,
    /** Test va hujjat skrinshotlari uchun qo'zg'almas kamera (uy lokal koordinatalarida); null — o'chirish */
    debugView(pos, look) {
      camMode = pos ? { kind: 'decor', t: 0, pos: worldOf(pos), look: worldOf(look) } : null;
    },
    /** Ko'zgu, selfi, manzara: kamera boshqa joyda, taklif tugmasi kadrni bezovta qilmasin */
    get cameraBusy() { return !!camMode; },
    get decorActive() { return !!decor; },
    /** balkonda (ochiq havo) — ko'cha shovqini kuchliroq eshitiladi */
    openAir() {
      if (!api || interiors.inside !== 'home') return 0;
      const [x, z] = localOf(player.state.position);
      return api.roomAt(x, z) === 'balcony' ? 1 : 0;
    },
    get home() { return home; },
  };
}
