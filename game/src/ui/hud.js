// HUD: soat, xabarlar (toast) va tugmalar.
// Keyingi qadamlarda pul, mini-xarita va vaziyatga qarab chiqadigan tugmalar qo'shiladi.

export function createHud({ onJump }) {
  const hud = document.getElementById('hud');

  const clock = document.createElement('div');
  clock.className = 'hud-clock glass';
  clock.innerHTML = '<span class="t">--:--</span><small class="d"></small>';
  hud.appendChild(clock);
  const clockT = clock.querySelector('.t');
  const clockD = clock.querySelector('.d');

  const toast = document.createElement('div');
  toast.className = 'hud-toast glass';
  toast.setAttribute('role', 'status');
  hud.appendChild(toast);
  let toastTimer = 0;

  const jump = document.createElement('button');
  jump.className = 'hud-btn hud-jump';
  jump.type = 'button';
  jump.setAttribute('aria-label', 'Sakrash');
  jump.innerHTML =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  jump.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    onJump();
  });
  hud.appendChild(jump);

  let lastClock = '';

  return {
    setTouchMode(on) {
      hud.classList.toggle('touch', on);
    },
    setClock(text, label) {
      if (text === lastClock) return;
      lastClock = text;
      clockT.textContent = text;
      clockD.textContent = label;
    },
    toast(text, ms = 2600) {
      toast.textContent = text;
      toast.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
    },
  };
}
