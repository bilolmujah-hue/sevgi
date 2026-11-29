// Haydash paneli: spidometr va (telefonda) tugmalar. Rul va gaz — chapdagi joystik
// (chapga/o'ngga — rul, yuqoriga — gaz, pastga — tormoz/orqaga). Klaviaturada W/S/A/D.

export function createCarHud({ input, onLights, onCamera, onExit, onReset }) {
  const root = document.getElementById('hud');
  const el = document.createElement('div');
  el.className = 'car-hud';
  el.hidden = true;
  el.innerHTML = `
    <div class="car-speed glass"><b>0</b><small>km/soat</small><span class="car-name"></span></div>
    <div class="car-keys glass">W/S gaz/tormoz · A/D rul · Space qo'l tormozi · H signal · L fara · C kamera · R tiklash · E tushish</div>
    <div class="car-btns">
      <button type="button" class="car-btn" data-a="exit" aria-label="Mashinadan tushish">🚪<small>Tushish</small></button>
      <button type="button" class="car-btn" data-a="cam" aria-label="Kamerani almashtirish">🎥<small>Kamera</small></button>
      <button type="button" class="car-btn" data-a="lights" aria-label="Faralar">💡<small>Fara</small></button>
      <button type="button" class="car-btn hold" data-h="horn" aria-label="Signal">📯<small>Signal</small></button>
      <button type="button" class="car-btn hold big" data-h="handbrake" aria-label="Qo'l tormozi">🅿<small>Tormoz</small></button>
    </div>`;
  root.appendChild(el);
  const speedEl = el.querySelector('.car-speed b');
  const nameEl = el.querySelector('.car-name');
  const lightsBtn = el.querySelector('[data-a="lights"]');

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    if (b.dataset.a === 'exit') onExit();
    else if (b.dataset.a === 'cam') onCamera();
    else if (b.dataset.a === 'lights') onLights();
  });
  for (const b of el.querySelectorAll('button[data-h]')) {
    const name = b.dataset.h;
    const on = (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      b.classList.add('on');
      input.setHold(name, true);
    };
    const off = () => {
      b.classList.remove('on');
      input.setHold(name, false);
    };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
  }
  addEventListener('keydown', (e) => {
    if (el.hidden || e.repeat || e.defaultPrevented) return; // shu bosishda o'tirilgan bo'lsa (interact) darhol tushmasin
    if (e.code === 'KeyL') onLights();
    else if (e.code === 'KeyC') onCamera();
    else if (e.code === 'KeyR') onReset();
    else if (e.code === 'KeyE' || e.code === 'KeyF') onExit();
  });

  let lastSpeed = -1;
  return {
    show(name) {
      el.hidden = false;
      nameEl.textContent = name;
      root.classList.add('driving');
    },
    hide() {
      el.hidden = true;
      root.classList.remove('driving');
      input.setHold('handbrake', false);
      input.setHold('horn', false);
    },
    setSpeed(ms) {
      const k = Math.round(Math.abs(ms) * 3.6);
      if (k === lastSpeed) return;
      lastSpeed = k;
      speedEl.textContent = k;
    },
    setLights(on) {
      lightsBtn.classList.toggle('on', on);
    },
  };
}
