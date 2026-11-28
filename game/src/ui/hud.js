// HUD: ekrandagi tugmalar. Hozircha faqat "Sakrash" (telefonda).
// Keyingi qadamlarda soat, pul, mini-xarita va vaziyatga qarab chiqadigan tugmalar qo'shiladi.

export function createHud({ onJump }) {
  const hud = document.getElementById('hud');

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

  return {
    setTouchMode(on) {
      hud.classList.toggle('touch', on);
    },
  };
}
