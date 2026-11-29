import { LINES, EXTENT, MAIN_ROAD_W, ROAD_W } from '../world/city/layout.js';

// Hayot HUD'i: pul, ehtiyojlar (energiya, to'qlik), vazifa matni, mini-xarita va telefon tugmasi.

export function createLifeHud({ onPhone }) {
  const root = document.getElementById('hud');
  const el = document.createElement('div');
  el.className = 'life';
  el.innerHTML = `
    <div class="life-money glass" hidden><span>💰</span><b>0</b></div>
    <div class="life-needs glass" hidden>
      <span title="Energiya">⚡<i><u class="e"></u></i></span>
      <span title="To'qlik">🍽<i><u class="h"></u></i></span>
      <span title="Kayfiyat">💗<i><u class="m"></u></i></span>
    </div>
    <div class="life-task glass" hidden></div>
    <canvas class="life-map" width="300" height="300" aria-label="Mini-xarita"></canvas>
    <button type="button" class="life-phone" aria-label="Telefon">📱</button>`;
  root.appendChild(el);
  const moneyEl = el.querySelector('.life-money');
  const needsEl = el.querySelector('.life-needs');
  const taskEl = el.querySelector('.life-task');
  const map = el.querySelector('.life-map');
  const g = map.getContext('2d');
  el.querySelector('.life-phone').addEventListener('click', onPhone);

  let lastMoney = null;
  function setMoney(online, money, fmt) {
    moneyEl.hidden = !online;
    needsEl.hidden = !online;
    if (!online || money === lastMoney) return;
    if (lastMoney != null && money !== lastMoney) {
      moneyEl.classList.remove('flash', 'up', 'down');
      void moneyEl.offsetWidth;
      moneyEl.classList.add('flash', money > lastMoney ? 'up' : 'down');
    }
    lastMoney = money;
    moneyEl.querySelector('b').textContent = fmt(money);
  }
  function setNeeds(n) {
    el.querySelector('u.e').style.width = `${n.energy}%`;
    el.querySelector('u.h').style.width = `${n.hunger}%`;
    el.querySelector('u.e').classList.toggle('low', n.energy < 20);
    el.querySelector('u.h').classList.toggle('low', n.hunger < 20);
    el.querySelector('u.m').style.width = `${n.mood ?? 70}%`;
    el.querySelector('u.m').classList.toggle('low', (n.mood ?? 70) < 20);
  }
  function setTask(text) {
    taskEl.hidden = !text;
    if (text && taskEl.textContent !== text) taskEl.textContent = text;
  }

  // ---------------------------------------------------------------- mini-xarita
  const S = 150; // yarim o'lcham (px, canvas 2x)
  const SCALE = 1.15; // px / m
  let mapT = 0;
  /** markers: [{x, z, color, r, label}] */
  function drawMap(dt, { x, z, yaw, visible, markers }) {
    map.hidden = !visible;
    if (!visible || (mapT += dt) < 1 / 15) return;
    mapT = 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 300, 300);
    g.save();
    g.beginPath();
    g.arc(S, S, S - 4, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = 'rgba(14,20,40,0.82)';
    g.fillRect(0, 0, 300, 300);
    // xarita kamera yo'nalishi bo'yicha aylanadi (yuqori = oldinga)
    g.translate(S, S);
    g.rotate(yaw - Math.PI);
    g.scale(SCALE, SCALE);
    g.translate(-x, -z);
    // kvartallar (bloklar) fon
    g.fillStyle = 'rgba(70,80,110,0.55)';
    g.fillRect(-EXTENT, -EXTENT, EXTENT * 2, EXTENT * 2);
    g.fillStyle = '#c9cfdd';
    for (const L of LINES) {
      const wz = L === 0 ? MAIN_ROAD_W : ROAD_W;
      g.fillRect(-EXTENT, L - wz / 2, EXTENT * 2, wz);
      g.fillRect(L - ROAD_W / 2, -EXTENT, ROAD_W, EXTENT * 2);
    }
    for (const m of markers) {
      g.fillStyle = m.color;
      g.beginPath();
      g.arc(m.x, m.z, (m.r || 5) / SCALE * 1.6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // chegaradan tashqaridagi marker: chetida o'q
    for (const m of markers) {
      if (!m.edge) continue;
      const dx = m.x - x;
      const dz = m.z - z;
      const a = Math.atan2(dx, dz) - yaw;
      const d = Math.hypot(dx, dz) * SCALE;
      if (d < S - 14) continue;
      const px = S - Math.sin(a) * (S - 14);
      const py = S - Math.cos(a) * (S - 14);
      g.fillStyle = m.color;
      g.beginPath();
      g.arc(px, py, 9, 0, Math.PI * 2);
      g.fill();
    }
    // o'yinchi (o'rtada, yuqoriga qaragan o'q)
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(S, S - 12);
    g.lineTo(S + 8, S + 9);
    g.lineTo(S, S + 4);
    g.lineTo(S - 8, S + 9);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(S, S, S - 4, 0, Math.PI * 2);
    g.stroke();
  }

  return { setMoney, setNeeds, setTask, drawMap };
}
