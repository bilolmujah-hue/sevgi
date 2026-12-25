import * as THREE from 'three';
import { showMenu } from '../ui/menu.js';
import { createLifeHud } from '../ui/lifeHud.js';
import { SPECS } from '../vehicles/specs.js';

// Hayot va pul: telefon menyusi, ishlar (taksi, kuryer, ofitsiant), ovqat, kvartira, uxlash,
// avtosalon. Hamma pul amallari serverda (economy/index.js), bu yerda faqat o'yin jarayoni.

const APT = 'apt-5-18';
const CAR_COLORS = [['#f2f2ee', 'Oq'], ['#1b1d21', 'Qora'], ['#c9ccd0', 'Kumush'], ['#1f3d6b', "To'q ko'k"], ['#7a1c1c', 'Qizil'], ['#2f5a43', 'Yashil'], ['#4f86b8', "Ko'k"], ['#5a1424', 'Olcha']];
const CAFE_TABLES = [[-5, -3.2], [-5, -6.6], [0, -3.2], [0, -6.6], [5, -3.2], [5, -6.6]]; // defs.js bilan bir xil tartib

export function createLife({ economy, world, player, vehicles, interiors, hud, coop, makeNpc, fade, getRoomId }) {
  const lifeHud = createLifeHud({ onPhone: () => phone() });
  let homeRef = null;
  economy.onChange((s) => {
    lifeHud.setMoney(s.online, s.money, economy.fmt);
    lifeHud.setNeeds(s.needs);
    interiors.setAptAccess(!s.online || economy.canEnter(APT)); // server yo'q bo'lsa ham o'z uyiga kira oladi
  });
  const offline = () => hud.toast("Pul va xaridlar server bilan ishlaydi: o'yinni Telegram'dan oching", 4000);
  const fail = (e) => hud.toast(e.message || 'Xato', 3000);

  // ---------------------------------------------------------------- vazifa belgisi (dunyoda)
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 60, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.25), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beacon.visible = false;
  world.scene.add(beacon);
  let target = null; // {x, z, label}
  const setTarget = (t) => {
    target = t;
    beacon.visible = !!t;
    if (t) beacon.position.set(t.x, 30, t.z);
  };

  // ---------------------------------------------------------------- ishlar
  let job = null; // {type, phase, data, passenger, orders, carrying}
  function jobText() {
    if (!job) return '';
    const d = job.data;
    const dist = target ? Math.round(Math.hypot(target.x - pos().x, target.z - pos().z)) : 0;
    if (job.type === 'taxi') return job.phase === 'pickup' ? `🚕 Yo'lovchini oling: ${d.from.name} · ${dist} m` : `🚕 Manzil: ${d.to.name} · ${dist} m · ${economy.fmt(d.reward)}`;
    if (job.type === 'courier') return job.phase === 'pickup' ? `📦 Buyurtmani oling: ${d.from.name} · ${dist} m` : `📦 Yetkazing: ${d.to.name} · ${dist} m · ${economy.fmt(d.reward)}`;
    if (job.type === 'waiter') return job.carrying != null ? `🍽 Ovqatni ${job.carrying + 1}-stolga olib boring` : `🍽 Barda buyurtmani oling (${job.done}/${d.orders.length})`;
    return '';
  }
  const pos = () => vehicles.focus || player.state.position;

  async function startJob(type) {
    if (!economy.state.online) return offline();
    if (type === 'taxi' && vehicles.driving?.model !== 'taxi') {
      // eng yaqin to'xtab turgan taksini ko'rsatamiz
      const p = player.state.position;
      let best = null;
      let bd = 1e9;
      for (const s of world.parked.spots) {
        if (s.model !== 'taxi' || s.taken) continue;
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      if (best) setTarget({ x: best.x, z: best.z, label: 'Taksi' });
      hud.toast("Taksi ishi uchun sariq taksiga o'tiring (xaritada belgilandi)", 4000);
      return;
    }
    if (type === 'waiter' && interiors.inside !== 'cafe') {
      hud.toast('Ofitsiant ishi "Oqshom" kafesida', 3000);
      return;
    }
    try {
      const d = await economy.startJob(type);
      job = { type, phase: 'pickup', data: d, done: 0, carrying: null, passenger: null };
      if (type === 'waiter') {
        setTarget(null);
        markTables();
      } else setTarget({ x: d.from.x, z: d.from.z });
      hud.toast(`${d.label}: ish boshlandi`, 2000);
    } catch (e) {
      fail(e);
    }
  }

  async function finishJob() {
    try {
      const d = await economy.finishJob();
      hud.toast(`✅ Ish bajarildi: +${economy.fmt(d.reward)}`, 3500);
    } catch (e) {
      fail(e);
      await economy.cancelJob();
    }
    clearJob();
  }

  function clearJob() {
    if (job?.passenger) {
      job.passenger.root.parent?.remove(job.passenger.root);
    }
    job = null;
    setTarget(null);
    markTables();
  }

  async function cancelJob() {
    await economy.cancelJob();
    clearJob();
    hud.toast('Ish bekor qilindi', 2000);
  }

  // ofitsiant: stollar ustida "!" belgisi
  const marks = [];
  function markTables() {
    const sc = interiors.sceneOf('cafe');
    if (!sc) return;
    if (!marks.length) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = '#ffb648';
      g.beginPath();
      g.arc(32, 32, 28, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1a1630';
      g.font = 'bold 44px system-ui';
      g.textAlign = 'center';
      g.fillText('!', 32, 48);
      const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false });
      for (const [x, z] of CAFE_TABLES) {
        const s = new THREE.Sprite(mat);
        s.scale.setScalar(0.5);
        s.position.set(x, 1.6, z);
        s.visible = false;
        sc.children[0].add(s); // interyer guruhi (origin bo'yicha siljigan)
        marks.push(s);
      }
    }
    marks.forEach((s, i) => (s.visible = job?.type === 'waiter' && (job.carrying === i || (job.carrying == null && job.data.orders.slice(job.done).includes(i)))));
  }

  /** Har kadr: ish bosqichlari */
  function updateJob(dt) {
    if (!job) return;
    const p = pos();
    if (job.type === 'taxi') {
      const car = vehicles.driving;
      const t = target;
      const d = t ? Math.hypot(t.x - p.x, t.z - p.z) : 1e9;
      const slow = car && Math.abs(car.drv.speed) < 2;
      if (job.phase === 'pickup' && car && d < 8 && slow) {
        job.phase = 'dropoff';
        job.passenger = makeNpc((Math.random() * 1e6) | 0);
        if (job.passenger) world.scene.add(job.passenger.root);
        setTarget({ x: job.data.to.x, z: job.data.to.z });
        hud.toast("Yo'lovchi o'tirdi. Manzilga olib boring", 2500);
      } else if (job.phase === 'dropoff' && car && d < 8 && slow) {
        job.phase = 'done';
        finishJob();
      }
      // yo'lovchi orqa o'rindiqda
      if (job?.passenger && car) {
        const s = car.spec.seats[1];
        const q = car.drv.pose.quaternion;
        const wp = new THREE.Vector3(-s.x, car.spec.floor, s.z - 0.85).applyQuaternion(q).add(car.drv.pose.position);
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
        job.passenger.update(dt, { position: wp, yaw: Math.atan2(f.x, f.z), speed: 0, grounded: true, airborne: 0 });
        job.passenger.applySit(1, s.y);
      }
    } else if (job.type === 'courier') {
      const d = target ? Math.hypot(target.x - p.x, target.z - p.z) : 1e9;
      if (d < 5) {
        if (job.phase === 'pickup') {
          job.phase = 'deliver';
          setTarget({ x: job.data.to.x, z: job.data.to.z });
          hud.toast('📦 Buyurtma olindi. Manzilga yetkazing', 2500);
        } else if (job.phase === 'deliver') {
          job.phase = 'done';
          finishJob();
        }
      }
    }
  }

  /** Interyerdagi qo'shimcha amallar (interiors provayderi) */
  function interiorActions(local, inside, seat) {
    const list = [];
    if (inside === 'cafe' && !seat) {
      const atBar = Math.hypot(local.x + 2, local.z + 9.3) < 1.8;
      if (job?.type === 'waiter') {
        if (atBar && job.carrying == null && job.done < job.data.orders.length) list.push({ id: 'w-take', label: 'Buyurtmani olish', run: () => { job.carrying = job.data.orders[job.done]; markTables(); } });
        if (job.carrying != null) {
          const [tx, tz] = CAFE_TABLES[job.carrying];
          if (Math.hypot(local.x - tx, local.z - tz) < 1.8) {
            list.push({ id: 'w-give', label: 'Ovqatni berish', run: () => {
              job.carrying = null;
              job.done++;
              markTables();
              if (job.done >= job.data.orders.length) finishJob();
              else hud.toast(`Yana ${job.data.orders.length - job.done} ta buyurtma`, 1800);
            } });
          }
        }
      } else if (atBar && economy.state.online) list.push({ id: 'w-start', label: "Ofitsiant bo'lib ishlash", run: () => startJob('waiter') });
    }
    // kvartira eshigi (5-qavat yo'lagi): egasi bo'lmasa — sotib olish
    if (inside === 'home' && economy.state.online && !seat && Math.abs(local.y - 12) < 1.5 && Math.hypot(local.x - 5.2, local.z + 3) < 1.6 && !economy.canEnter(APT)) {
      const pr = economy.state.catalog?.properties?.[APT];
      if (pr) {
        list.push({ id: 'buy-apt', label: `Kvartirani sotib olish · ${economy.fmt(pr.price)}`, run: () => buyApartment(false) });
        if (coop?.partnerOnline) list.push({ id: 'buy-apt2', label: `Sherigim bilan birga · har biri ${economy.fmt(pr.price / 2)}`, run: () => buyApartment(true) });
      } else list.push({ id: 'apt-off', label: 'Kvartira sotuvda (server bilan aloqa kerak)', run: offline });
    }
    return list;
  }

  async function buyApartment(withPartner) {
    try {
      const d = await economy.buyProperty(APT, withPartner);
      if (d.done) hud.toast('🏠 Kvartira sizniki! Eshik ochildi', 3500);
      else hud.toast('Sherigingizga taklif yuborildi…', 3000);
    } catch (e) {
      fail(e);
    }
  }

  async function sleep() {
    try {
      await fade.out(600);
      fade.text('💤 Uxlayapsiz…');
      const d = await economy.sleep(APT);
      await new Promise((r) => setTimeout(r, 1400));
      fade.text('');
      await fade.in(600);
      hud.toast(`Yaxshi dam oldingiz: energiya ${d.needs.energy}%`, 3000);
    } catch (e) {
      fade.text('');
      await fade.in(200);
      fail(e);
    }
  }

  // ---------------------------------------------------------------- ovqat menyusi
  async function openMenu(kind) {
    if (!economy.state.online) return offline();
    const items = economy.state.catalog?.food?.[kind] || {};
    const v = await showMenu({
      title: kind === 'cafe' ? '"Oqshom" menyusi' : 'Food court',
      note: `Hisobingiz: ${economy.fmt(economy.state.money)} · to'qlik ${economy.state.needs.hunger}%`,
      items: Object.entries(items).map(([k, it]) => ({ label: it.label, sub: economy.fmt(it.price), value: k, disabled: it.price > economy.state.money })),
    });
    if (!v) return;
    try {
      const d = await economy.buyFood(kind, v);
      hud.toast(`😋 ${d.label} — yoqimli ishtaha! To'qlik ${d.needs.hunger}%`, 2800);
    } catch (e) {
      fail(e);
    }
  }

  // ---------------------------------------------------------------- telefon
  async function phone() {
    if (!economy.state.online) await economy.refresh();
    const st = economy.state;
    const items = [
      { label: '💼 Ishlar', value: 'jobs', sub: job ? 'faol ish bor' : '' },
      { label: '🚗 Avtosalon', value: 'cars' },
      { label: '🔑 Mening mashinalarim', value: 'garage', sub: `${st.vehicles.length} ta` },
      { label: "🏠 Mening uyim", value: 'home' },
    ];
    const v = await showMenu({ title: '📱 Telefon', note: st.online ? `Hisob: ${economy.fmt(st.money)} · ⚡${st.needs.energy}% · 🍽${st.needs.hunger}%` : "Server bilan aloqa yo'q: pul amallari ishlamaydi", items });
    if (v === 'jobs') jobsMenu();
    else if (v === 'cars') carsMenu();
    else if (v === 'garage') garageMenu();
    else if (v === 'home') homeMenu();
  }

  async function jobsMenu() {
    if (job) {
      const v = await showMenu({ title: 'Faol ish', note: jobText(), items: [{ label: 'Ishni bekor qilish', value: 'cancel' }] });
      if (v === 'cancel') cancelJob();
      return;
    }
    const v = await showMenu({
      title: '💼 Ishlar',
      note: "Mukofot masofaga qarab. Charchagan yoki och bo'lsangiz kamroq to'lanadi.",
      items: [
        { label: '🚕 Taksi', sub: "sariq taksida yo'lovchi tashish", value: 'taxi' },
        { label: '📦 Kuryer', sub: 'ovqat yetkazish (piyoda yoki mashinada)', value: 'courier' },
        { label: '🍽 Ofitsiant', sub: '"Oqshom" kafesida', value: 'waiter' },
      ],
    });
    if (v) startJob(v);
  }

  async function carsMenu() {
    if (!economy.state.online) return offline();
    const cars = economy.state.catalog?.cars || {};
    const model = await showMenu({
      title: '🚗 Avtosalon',
      note: `Hisob: ${economy.fmt(economy.state.money)}`,
      items: Object.entries(cars).map(([m, p]) => ({ label: SPECS[m].label, sub: economy.fmt(p), value: m, disabled: p > economy.state.money })),
    });
    if (!model) return;
    const color = await showMenu({ title: `${SPECS[model].label}: rang`, columns: 2, items: CAR_COLORS.map(([c, n]) => ({ label: `<i class="dot" style="background:${c}"></i> ${n}`, value: c })) });
    if (!color) return;
    try {
      const d = await economy.buyCar(model, color);
      hud.toast(`🎉 ${SPECS[model].label} sizniki! Yoningizga keltirildi`, 3500);
      vehicles.spawnOwned(d.vehicle);
    } catch (e) {
      fail(e);
    }
  }

  async function garageMenu() {
    const list = economy.state.vehicles;
    if (!list.length) return hud.toast("Hali mashinangiz yo'q: Avtosalondan oling", 3000);
    const id = await showMenu({ title: '🔑 Mening mashinalarim', items: list.map((v) => ({ label: `${SPECS[v.model].label}`, sub: 'chaqirish', value: v.id })) });
    const v = list.find((x) => x.id === id);
    if (!v) return;
    if (interiors.inside) return hud.toast('Avval tashqariga chiqing', 2500);
    vehicles.spawnOwned(v);
    hud.toast(`${SPECS[v.model].label} yoningizga keltirildi`, 2500);
  }

  async function homeMenu() {
    const pr = economy.state.catalog?.properties?.[APT];
    const own = economy.owns(APT);
    const co = economy.canEnter(APT) && !own;
    const home = world.city.doors.find((d) => d.id === 'home');
    const h = homeRef?.home;
    const v = await showMenu({
      title: '🏠 Mening uyim',
      note: own || co || !economy.state.online ? `Kvartira: podyezd, lift → 5-qavat, 18-xonadon${h ? ` · uy darajasi ${h.level}/5` : ''}` : pr ? `${pr.label}` : '',
      items: [
        { label: "📍 Xaritada ko'rsatish", value: 'show' },
        { label: '🛋 Uyni bezash', sub: interiors.inside === 'home' ? 'mebelni ko\'chirish, sotib olish' : 'avval uyga kiring', value: 'decor', disabled: interiors.inside !== 'home' },
      ],
    });
    if (v === 'show' && home) setTarget({ x: home.x, z: home.z });
    if (v === 'decor') homeRef?.enterDecor();
  }

  // ---------------------------------------------------------------- server xabarlari (sherik taklifi)
  function onServer(m) {
    if (m.t === 'offer' && m.kind === 'property') {
      coop?.ask?.(`${m.from_ism || 'Sherigingiz'} ${m.label} ni birga sotib olishni taklif qilmoqda (sizning ulushingiz ${economy.fmt(m.share)})`, async (ok) => {
        try {
          const d = await economy.answerOffer(m.offer_id, ok);
          if (d.done) hud.toast('🏠 Kvartira endi ikkalangizniki!', 3500);
        } catch (e) {
          fail(e);
        }
      });
    } else if (m.t === 'offer_result') {
      if (m.ok) {
        economy.refresh();
        hud.toast('🏠 Sherigingiz rozi bo\'ldi: kvartira ikkalangizniki!', 3500);
      } else hud.toast(m.reason || 'Sherigingiz rad etdi', 3000);
    }
  }

  // ---------------------------------------------------------------- har kadr
  let refreshT = 0;
  function update(dt, camYaw) {
    if ((refreshT += dt) > 60) {
      refreshT = 0;
      economy.refresh();
    }
    updateJob(dt);
    // belgiga yetganda (ish bo'lmasa) o'chadi
    if (target && !job && Math.hypot(target.x - pos().x, target.z - pos().z) < 6) setTarget(null);
    lifeHud.setTask(jobText());
    beacon.visible = !!target && !interiors.inside;
    const p = pos();
    const markers = [];
    const store = world.city.doors.find(d=>d.id==='market');
    if(store)markers.push({x:store.x,z:store.z,color:'#43da91',r:5,edge:true});
    if (target) markers.push({ x: target.x, z: target.z, color: '#ffb648', r: 6, edge: true });
    if (coop?.partnerOnline && coop.partnerState) markers.push({ x: coop.partnerState.position.x, z: coop.partnerState.position.z, color: '#ff5c8a', r: 5, edge: true });
    for (const c of vehicles.mine) if (c !== vehicles.driving) markers.push({ x: c.h.position.x, z: c.h.position.z, color: '#7fd0ff', r: 4 });
    lifeHud.drawMap(dt, { x: p.x, z: p.z, yaw: camYaw, visible: !interiors.inside, markers });
  }

  return { update, interiorActions, openMenu, onServer, phone, get job() { return job; }, setTarget, setHome: (h) => (homeRef = h) };
}
