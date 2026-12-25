import * as THREE from 'three';
import { coupleLean, coupleArms, kissCheek, holdHands, GESTURES } from '../player/alive.js';
import { API_URL, getSession, forgetRoom, sessionAlive } from './api.js';

// Birga o'ynash: xona, WebSocket, sherikni ko'rsatish (interpolyatsiya) va rozilik bilan
// juftlik harakatlari.
//
// Protokol (server faqat uzatadi, xona a'zoligini tekshiradi):
//   {t:'s', p:[x,y,z], r:yaw, v:tezlik, g:yerda(1/0), a:harakat}   — 15 Hz holat
//   {t:'act', k:'req'|'res'|'end', id, act, ok, data}                — juftlik harakati
//   {t:'act', k:'home', d}                                           — uy holati (chiroq, TV, parda...)
//   serverdan: presence / accepted / declined / expired / pong / avatar (sherik kiyimi) / home

const SEND_HZ = 15;
const INTERP_DELAY = 0.12; // s: sherik shu kechikish bilan silliq ko'rsatiladi
const REQUEST_TIMEOUT = 15;

export const ACTIONS = {
  hold: { label: "🤝 Qo'l ushlash", ask: "qo'l ushlashni" },
  hug: { label: '🤗 Quchoqlash', ask: 'quchoqlashishni' },
  kiss: { label: "😘 Yonoqdan o'pish", ask: "yonoqdan o'pishni" },
  sit: { label: "🪑 Birga o'tirish", ask: "skameykada birga o'tirishni" },
  dance: { label: '💃 Raqs', ask: 'birga raqsga tushishni' },
};
const TIMED = { hug: 3.6, kiss: 3.2, dance: 14 };

async function post(path, body) {
  const s = getSession();
  const r = await fetch(API_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` },
    body: JSON.stringify(body),
  });
  let data = null;
  try {
    data = await r.json();
  } catch {}
  return { ok: r.ok, status: r.status, data };
}

const HOLD_SIDE = 0.56; // qo'l ushlaganda ikki tana orasi (m)

/**
 * deps: { player, followCam, ui, createPartner(avatar) → {character, rig}, benches, loadDance() → Promise<gltf>,
 *         getMyCharacter() }
 */
export function createCoop(deps) {
  const { player, ui } = deps;
  let room = null; // join natijasi
  let ws = null;
  let closedForGood = false;
  let retry = 0;
  let sendAcc = 0;
  let partner = null; // { character, rig, tag }
  let partnerOnline = false;
  const buffer = []; // {t, p:Vector3, r, v, a}
  const pState = { position: new THREE.Vector3(), yaw: 0, speed: 0, grounded: true, airborne: 0, a: '' };
  let haveState = false;
  let clock = 0;

  // ---------------------------------------------------------------- harakatlar holati
  let action = null; // {name, role:'lead'|'follow', t, data}
  let reqId = 0;
  const pending = new Map(); // id → {act, t}
  const weights = { hug: 0, kiss: 0, hold: 0, sit: 0 };
  const pWeights = { hug: 0, kiss: 0, hold: 0, sit: 0 };
  let dancePromise = null;
  /** Raqs animatsiyasi bir marta yuklanadi va ikkala personajga qo'shiladi */
  const ensureDance = () =>
    (dancePromise ??= deps.loadDance().then((g) => {
      deps.addDanceTo(g);
      return true;
    }));

  // ---------------------------------------------------------------- xonaga kirish
  async function join(roomId) {
    const r = await post('/api/game/room/join', { room_id: roomId });
    if (!r.ok) {
      ui.toast(r.data?.detail || "Xonaga kirib bo'lmadi", 5000);
      return false;
    }
    room = r.data;
    if (room.role === 'invitee' && !deps.placesPartner) {
      // Ikkalasi bir nuqtada paydo bo'lmasin: taklif qilingan odam 1.6 m yonda
      const p = player.state.position;
      player.teleport({ x: p.x, y: p.y, z: p.z + 1.6 });
    }
    if (room.role === 'inviter' && room.status === 'waiting') ui.showWaiting(room.partner.ism, room.expires_in);
    else ui.toast(`💞 ${room.partner.ism} bilan bitta dunyodasiz`, 4000);
    ensurePartner();
    connect();
    return true;
  }

  function ensurePartner() {
    if (partner || !room) return;
    partner = deps.createPartner(room.partner.avatar, room.partner.ism);
    partner.character.root.visible = false;
  }

  // ---------------------------------------------------------------- WebSocket
  function connect() {
    if (!room || closedForGood) return;
    const s = getSession();
    const url = `${API_URL.replace(/^http/, 'ws')}/api/game/ws?room=${encodeURIComponent(room.room_id)}`;
    ws = new WebSocket(url, ['sevgi', s.token]); // token manzilda emas: server logiga tushmasin
    ws.onopen = () => {
      retry = 0;
    };
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      onMessage(m);
    };
    ws.onclose = async (e) => {
      ws = null;
      setPartnerOnline(false);
      if (closedForGood) return;
      // seans bekor qilingan ("Bu men emas") yoki xona yopilgan: ulanish rad etilsa brauzer faqat 1006 ko'rsatadi
      if (s.room && (e.code === 4010 || (e.code !== 4009 && (await sessionAlive()) === false))) {
        closedForGood = true;
        forgetRoom();
        ui.toast(e.code === 4010 ? 'Bu qurilma o\'yindan chiqarildi' : 'Xona yopilgan: yangi taklif yuborilgan yoki muddati tugagan', 4000);
        setTimeout(() => location.reload(), 2500);
        return;
      }
      if (e.code === 4001 || e.code === 4003) {
        closedForGood = true;
        ui.toast("Xona yopilgan. Yolg'iz davom etasiz", 4000);
        return;
      }
      if (e.code === 4009 || closedForGood) return; // boshqa oynada qayta ulandi
      const delay = Math.min(10000, 1000 * 2 ** retry++);
      setTimeout(connect, delay); // uzilganda qayta ulanish
    };
  }

  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function setPartnerOnline(v) {
    if (partnerOnline === v) return;
    partnerOnline = v;
    if (partner) partner.character.root.visible = v && haveState;
    if (!v && action) stopAction(false);
    if (!v) deps.vehicles?.clearRemote();
    if (room) ui.toast(v ? `💞 ${room.partner.ism} o'yinga kirdi` : `${room.partner.ism} o'yindan chiqdi. Yolg'iz davom etasiz`, 4000);
    if (!v) {
      buffer.length = 0;
      haveState = false;
    }
  }

  function onMessage(m) {
    switch (m.t) {
      case 'presence':
        setPartnerOnline(m.online);
        if (m.online) ui.hideWaiting();
        break;
      case 'accepted':
        ui.hideWaiting();
        ui.toast(`💞 ${room.partner.ism} taklifni qabul qildi!`, 4000);
        break;
      case 'declined':
        ui.hideWaiting();
        closedForGood = true;
        ui.toast(`${room.partner.ism} taklifni rad etdi. Yolg'iz davom etasiz`, 5000);
        break;
      case 'expired':
        ui.hideWaiting();
        closedForGood = true;
        ui.toast("Taklif muddati tugadi. Yolg'iz davom etasiz", 5000);
        break;
      case 's':
        if (Array.isArray(m.p) && m.p.length === 3) {
          buffer.push({ t: clock, p: new THREE.Vector3(m.p[0], m.p[1], m.p[2]), r: +m.r || 0, v: +m.v || 0, g: m.g !== 0, a: String(m.a || ''), e: Object.hasOwn(GESTURES, m.e) ? m.e : '' });
          if (buffer.length > 30) buffer.shift();
          if (!haveState) {
            haveState = true;
            if (partner) partner.character.root.visible = true;
          }
          if (!partnerOnline) setPartnerOnline(true); // holat kelyapti = sherik o'yinda
          if (m.c) deps.vehicles?.applyRemote(m.c); // sherik mashinasi
        }
        break;
      case 'act':
        onAct(m);
        break;
      case 'avatar':
        // sherik kiyimini (yoki sochini) almashtirdi: server tekshirgan avatar
        if (m.avatar && room) {
          room.partner.avatar = m.avatar;
          if (partner) partner.rig.apply({ ...m.avatar, gender: partner.gender || m.avatar.gender });
          deps.onPartnerAvatar?.(m.avatar);
        }
        break;
      default:
        deps.onServer?.(m); // masalan birga sotib olish taklifi (offer)
    }
  }

  // ---------------------------------------------------------------- juftlik harakatlari
  const partnerName = () => room?.partner?.ism || 'Sherigingiz';

  function nearestBench(max = 4) {
    let best = null;
    let bd = max;
    const p = player.state.position;
    for (const [x, y, z, yaw] of deps.benches) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd) {
        bd = d;
        best = { x, y, z, yaw };
      }
    }
    return best;
  }

  /** Hozir qaysi harakatlarni taklif qilsa bo'ladi (soxta variant ko'rsatilmaydi) */
  /** Uy (va boshqa modullar) qo'shadigan harakatlar: {label, ask, available(), data(), start(role, data), stop(), timed, code(role), endLabel} */
  const custom = new Map();
  const defOf = (name) => ACTIONS[name] || custom.get(name);

  function availableActions() {
    if (!partnerOnline || !haveState || action) return [];
    const extra = [...custom.entries()].filter(([, d]) => d.available()).map(([k]) => k);
    if (deps.vehicles?.occupied || deps.interiors?.seated) return extra;
    if (pState.a.startsWith('drv:') || pState.a.startsWith('pas:')) return []; // sherik mashinada
    const d = pState.position.distanceTo(player.state.position);
    if (d > 3.5) return [];
    const list = ['hold', 'hug', 'kiss', 'dance'];
    if (nearestBench()) list.splice(3, 0, 'sit');
    return [...list, ...extra.filter((k) => !list.includes(k))];
  }

  function request(act) {
    const id = ++reqId;
    const data = act === 'sit' ? { bench: nearestBench() } : custom.get(act)?.data?.() ?? null;
    pending.set(id, { act, t: clock, data });
    send({ t: 'act', k: 'req', id, act, data });
    ui.toast(`${partnerName()} javobi kutilmoqda…`, 3000);
  }

  function onAct(m) {
    if (m.k === 'home') {
      deps.onHome?.(m.d);
    } else if (m.k === 'req' && defOf(m.act)) {
      if (action) return send({ t: 'act', k: 'res', id: m.id, ok: false });
      ui.ask(`${partnerName()} sizni ${defOf(m.act).ask} taklif qilmoqda`, REQUEST_TIMEOUT, (ok) => {
        send({ t: 'act', k: 'res', id: m.id, ok });
        if (ok) startAction(m.act, 'follow', m.data);
      });
    } else if (m.k === 'res') {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.ok) startAction(p.act, 'lead', p.data);
      else ui.toast(`${partnerName()} hozir xohlamadi`, 3000);
    } else if (m.k === 'end') {
      if (action) stopAction(false);
    }
  }

  async function startAction(name, role, data) {
    action = { name, role, t: 0, data };
    const c = custom.get(name);
    if (c) {
      ui.setActionActive(name, role, c.endLabel);
      try {
        await c.start(role, data);
      } catch (e) {
        console.warn('[coop] harakat', name, e);
        stopAction(true);
      }
      return;
    }
    const me = player.state.position;
    const them = pState.position;
    if (name === 'hug' || name === 'kiss' || name === 'dance') {
      // Uchrashuv nuqtasi ikkala tomonda bir xil hisoblanadi (o'rtadan teng masofada)
      const gap = name === 'dance' ? 1.1 : name === 'hug' ? (deps.getMyCharacter().hugGap ?? 0.28) : 0.3; // tanalar tegib turadi, kesishmaydi
      const dir = new THREE.Vector3().subVectors(them, me).setY(0);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      dir.normalize();
      const mid = new THREE.Vector3().addVectors(me, them).multiplyScalar(0.5);
      const target = mid.clone().addScaledVector(dir, -gap / 2);
      if (name !== 'dance') target.add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(name === 'hug' && deps.getMyCharacter().hugGap ? 0.015 : (deps.getMyCharacter().hugSide ?? 0.045))); // har kim o'z o'ngiga: boshlar yonma-yon
      player.teleport({ x: target.x, y: me.y, z: target.z });
      player.setYaw(Math.atan2(dir.x, dir.z));
      if (name === 'dance') {
        try {
          await ensureDance();
        } catch {
          dancePromise = null;
          ui.toast('Raqs animatsiyasi yuklanmadi', 3000);
          return stopAction(true);
        }
        if (action?.name === 'dance') deps.getMyCharacter().setForced('Dance');
      }
    } else if (name === 'sit' && data?.bench) {
      const b = data.bench;
      const side = role === 'lead' ? -0.45 : 0.45;
      const rx = Math.cos(b.yaw);
      const rz = -Math.sin(b.yaw);
      player.teleport({ x: b.x + rx * side + Math.sin(b.yaw) * 0.08, y: b.y, z: b.z + rz * side + Math.cos(b.yaw) * 0.08 });
      player.setYaw(b.yaw);
    }
    ui.setActionActive(name, role);
  }

  function stopAction(notify = true) {
    if (!action) return;
    if (notify) send({ t: 'act', k: 'end' });
    const c = custom.get(action.name);
    if (c) {
      const a = action;
      action = null;
      ui.setActionActive(null);
      c.stop?.(a.role, a.data);
      return;
    }
    if (action.name === 'dance') deps.getMyCharacter().setForced(null);
    if (action.name === 'sit') {
      // skameykadan oldinga turish
      const y = player.state.yaw;
      const p = player.state.position;
      player.teleport({ x: p.x + Math.sin(y) * 0.7, y: p.y, z: p.z + Math.cos(y) * 0.7 });
    }
    action = null;
    ui.setActionActive(null);
  }

  /** O'yinchi kiritishi bloklanganmi (harakat paytida) */
  const inputLocked = () => !!action && (custom.has(action.name) ? !!custom.get(action.name).lock : action.name !== 'hold' || action.role === 'follow');

  // ---------------------------------------------------------------- har kadr
  function myActionCode() {
    if (!action) return '';
    const c = custom.get(action.name);
    if (c) return c.code ? c.code(action.role, action.data) : '';
    return action.name === 'hold' ? `hold:${action.role === 'lead' ? 1 : 0}` : action.name;
  }

  function interpolate() {
    if (!buffer.length) return;
    const rt = clock - INTERP_DELAY;
    let a = buffer[0];
    let b = buffer[buffer.length - 1];
    for (let i = 0; i < buffer.length - 1; i++) {
      if (buffer[i].t <= rt && buffer[i + 1].t >= rt) {
        a = buffer[i];
        b = buffer[i + 1];
        break;
      }
    }
    const span = b.t - a.t;
    const k = span > 1e-4 ? THREE.MathUtils.clamp((rt - a.t) / span, 0, 1.5) : 1;
    pState.position.lerpVectors(a.p, b.p, k);
    let dr = b.r - a.r;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    pState.yaw = a.r + dr * Math.min(1, k);
    pState.speed = b.v;
    pState.grounded = b.g;
    pState.a = b.a;
    pState.e = b.e;
  }

  const lerpW = (w, target, dt) => {
    for (const key of Object.keys(w)) w[key] += ((target[key] || 0) - w[key]) * Math.min(1, dt * 7);
  };

  function update(dt) {
    clock += dt;
    if (!room) return;
    // so'rovlar muddati
    for (const [id, p] of pending) {
      if (clock - p.t > REQUEST_TIMEOUT) {
        pending.delete(id);
        ui.toast(`${partnerName()} javob bermadi`, 3000);
      }
    }
    interpolate();

    // qo'l ushlab yurish: ergashuvchi yetakchining o'ng yonida
    if (action?.name === 'hold' && action.role === 'follow' && haveState) {
      const r = new THREE.Vector3(-Math.cos(pState.yaw), 0, Math.sin(pState.yaw));
      const t = pState.position.clone().addScaledVector(r, HOLD_SIDE);
      player.teleport({ x: t.x, y: pState.position.y, z: t.z });
      player.setYaw(pState.yaw);
    }
    const timed = TIMED[action?.name] ?? custom.get(action?.name)?.timed;
    if (action && timed) {
      action.t += dt;
      if (action.t > timed) stopAction(action.role === 'lead');
    }

    // holat yuborish (15 Hz)
    sendAcc += dt;
    if (sendAcc >= 1 / SEND_HZ) {
      sendAcc = 0;
      const p = player.state.position;
      const msg = { t: 's', p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], r: +player.state.yaw.toFixed(3), v: +player.state.speed.toFixed(2), g: player.state.grounded ? 1 : 0, a: myActionCode() || deps.vehicles?.actionCode() || deps.interiors?.actionCode() || '' };
      const car = deps.vehicles?.netState();
      if (car) msg.c = car;
      const e = deps.getMyCharacter()?.alive?.gestureName;
      if (e) msg.e = e;
      send(msg);
    }

    // sherik
    if (partner && haveState) {
      const pa = pState.a;
      if (pa === 'dance' && !partner.character.actions.Dance) ensureDance().catch(() => {});
      partner.character.setForced(pa === 'dance' && partner.character.actions.Dance ? 'Dance' : null);
      deps.interiors?.setPartnerCode(pa);
      // sherik mashinada yoki o'rindiqda/karavotda: o'sha joyga joylashtiramiz
      const seat = deps.vehicles?.partnerSeat(pa) || deps.interiors?.partnerSeat(pa);
      if (seat) {
        partner.character.update(dt, { position: seat.position, yaw: seat.yaw, speed: 0, grounded: true, airborne: 0 });
        partner.character.applySit(seat.lie ? 0 : 1, seat.seatY);
        partner.character.applyLie(seat.lie ? 1 : 0, seat.sideLie, !!seat.seat?.bed);
        deps.partnerPose?.(partner.character, pa, dt);
        return;
      }
      partner.character.applyLie(0);
      partner.character.update(dt, pState);
      lerpW(pWeights, { hug: pa === 'hug' ? 1 : 0, kiss: pa === 'kiss' ? 1 : 0, hold: pa.startsWith('hold') ? 1 : 0, sit: pa === 'sit' ? 1 : 0 }, dt);
      partner.character.applySit(pWeights.sit);
    }
  }

  /** O'yinchining o'z pozasi (avatar.update dan keyin chaqiriladi) */
  function applyMyPose(dt, character) {
    const n = action?.name;
    const hold = myActionCode().startsWith('hold');
    lerpW(weights, { hug: n === 'hug' ? 1 : 0, kiss: n === 'kiss' ? 1 : 0, hold: hold ? 1 : 0, sit: n === 'sit' ? 1 : 0 }, dt);
    character.applySit?.(weights.sit);
  }

  const _head = new THREE.Vector3();
  const _head2 = new THREE.Vector3();
  let tall = true;
  let lead = true;
  let pGesture = '';
  /**
   * Ikkala tana joyiga qo'yilgach (kadr oxirida): quchish/o'pish/qo'l ushlash IK bilan aniq tegadi,
   * boshlar bir-biriga qaraydi, harakatlar (ovqat, choy, qo'l silkitish, telefon).
   */
  function finishPoses(dt, character) {
    const me = character.alive;
    const pc = partner?.character;
    const visible = !!(me && pc?.alive && pc.root.visible && partnerOnline && haveState);
    let look = false;
    if (visible) {
      const other = pc.alive;
      const d = pc.root.position.distanceTo(character.root.position);
      if (action) lead = action.role === 'lead';
      tall = character.gender !== pc.gender ? character.gender === 'm' : lead;
      const near = d < 0.75;
      const mine = { hug: near ? weights.hug : 0, kiss: near ? weights.kiss : 0 };
      const theirs = { hug: near ? pWeights.hug : 0, kiss: near ? pWeights.kiss : 0 };
      character.root.updateMatrixWorld(true);
      pc.root.updateMatrixWorld(true);
      coupleLean(me, { ...mine, tall });
      coupleLean(other, { ...theirs, tall: !tall });
      if (tall) kissCheek(me, other, mine.kiss);
      else kissCheek(other, me, theirs.kiss);
      // avval belidan quchgan, keyin ikkinchisi: kafti uning (endi joyida turgan) bilagiga qo'yiladi
      if (!tall) coupleArms(other, me, { ...theirs, low: true });
      coupleArms(me, other, { ...mine, low: tall });
      if (tall) coupleArms(other, me, { ...theirs, low: false });
      const hold = Math.min(weights.hold, pWeights.hold);
      if (hold > 0.01) holdHands(me, other, hold, lead);
      const faceHug = me.thick && other.thick; // yuzma-yuz quchoq: bir-biriga qarab turadi
      look = d < 4.5 && Math.max(faceHug ? 0 : mine.hug, mine.kiss, faceHug ? 0 : theirs.hug, theirs.kiss) < 0.1 && !deps.vehicles?.occupied && !character.karavotda && !pc.karavotda;
      if (look) {
        other.pos('Head', _head).y += 0.06;
        me.pos('Head', _head2).y += 0.06;
        if (action?.name === 'selfie') { // ikkalasi ham telefon kamerasiga qaraydi: yetakchining o'ngida, 1.25 m oldinda
          const L = lead ? character.root : pc.root;
          const y = L.rotation.y;
          _head.set(Math.sin(y) * 1.25 - Math.cos(y) * 0.28, 1.65, Math.cos(y) * 1.25 + Math.sin(y) * 0.28).add(L.position);
          _head2.copy(_head);
        }
      }
      const e = pState.e || '';
      if (e !== pGesture) {
        pGesture = e;
        pc.gesture(e || null);
      }
      pc.applyGesture(dt);
      pc.setLook(look && !e ? _head2 : null);
    }
    character.setLook?.(look && !me.gestureName ? _head : null);
    character.applyGesture?.(dt);
    stowBag(character, weights);
    if (pc) stowBag(pc, pWeights);
  }
  /** Qo'l sumkasi quchoqlashda va o'ng qo'l band bo'lganda ko'rinmaydi (sherikning ichiga kirmasin) */
  function stowBag(c, w) {
    if (c.handbag) c.handbag.visible = !(c.alive?.gestureName || Math.abs(c.holder.quaternion.w) < 0.95 /* yotibdi */ || Math.max(w.hug, w.kiss) > 0.3 || (w.hold > 0.3 && (c === partner?.character) !== lead));
  }

  return {
    join,
    update,
    applyMyPose,
    finishPoses,
    request,
    availableActions,
    stop: () => stopAction(true),
    defineAction: (name, def) => custom.set(name, def),
    labelOf: (name) => defOf(name)?.label || name,
    /** Uy holatini sherikka yuborish (oxirgisi yutadi) */
    sendLift: (building,op,floor) => send({t:'lift',building,op,floor}),
    sendHome: (d) => send({ t: 'act', k: 'home', d }),
    inputLocked,
    ask: (text, cb) => ui.ask(text, 40, cb),
    get roomId() { return room?.room_id || ''; },
    /** Qo'l ushlab ergashganda animatsiya tezligi sherikniki bo'ladi (o'zi teleport qilinadi) */
    followSpeed: () => (action?.name === 'hold' && action.role === 'follow' ? pState.speed : null),
    get partnerOnline() { return partnerOnline; },
    get partnerState() { return pState; },
    get action() { return action; },
    get room() { return room; },
    get partner() { return partner; },
  };
}
