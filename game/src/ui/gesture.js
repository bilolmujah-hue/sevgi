// "👋" tugmasi: qo'l silkitish va telefonga qarash (sherik ham ko'radi).
// Ovqatlanish va choy ichish uyda, haqiqiy ovqat/choy bilan boshlanadi (home/life.js).

export function createGestureUi(play) {
  const root = document.getElementById('hud');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hud-btn hud-gesture';
  btn.textContent = '👋';
  btn.setAttribute('aria-label', 'Harakatlar');
  btn.setAttribute('aria-expanded', 'false');
  const sheet = document.createElement('div');
  sheet.className = 'coop-sheet glass gesture-sheet';
  sheet.setAttribute('role', 'menu');
  sheet.hidden = true;
  root.append(btn, sheet);
  let current = null;
  const show = (v) => {
    sheet.hidden = !v;
    btn.setAttribute('aria-expanded', String(v));
  };
  btn.addEventListener('click', () => {
    sheet.innerHTML = `<button type="button" role="menuitem" data-g="wave">👋 Qo'l silkitish</button><button type="button" role="menuitem" data-g="phone">${current === 'phone' ? "📱 Telefonni qo'yish" : '📱 Telefonga qarash'}</button>`;
    show(sheet.hidden);
  });
  sheet.addEventListener('click', (e) => {
    const g = e.target.closest('button')?.dataset.g;
    if (!g) return;
    show(false);
    play(g === current ? null : g);
  });
  return { update: (name) => (current = name ?? null) };
}
