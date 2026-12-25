// Umumiy tanlov oynasi (lift qavatlari, kafe menyusi, do'kon): sarlavha, ro'yxat, yopish.
// Qaytaradi: Promise<value|null>. Bir vaqtda bitta oyna.

let current = null;

export function showMenu({ title, note = '', items, cancel = 'Yopish', columns = 1, keyboard = false }) {
  current?.close(null);
  const root = document.getElementById('hud');
  const el = document.createElement('div');
  el.className = 'menu-modal glass';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `
    <h2>${title}</h2>
    ${note ? `<p class="menu-note">${note}</p>` : ''}
    <div class="menu-items" style="grid-template-columns:repeat(${columns},1fr)"></div>
    <button type="button" class="btn ghost menu-cancel">${cancel}</button>`;
  const list = el.querySelector('.menu-items');
  items.forEach((it, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-item' + (it.active ? ' on' : '');
    b.disabled = !!it.disabled;
    b.dataset.i = i;
    b.innerHTML = `<span>${it.label}</span>${it.sub ? `<small>${it.sub}</small>` : ''}`;
    list.appendChild(b);
  });
  root.appendChild(el);
  return new Promise((resolve) => {
    const close = (v) => {
      el.remove();
      removeEventListener('keydown', onKey);
      if (current?.el === el) current = null;
      resolve(v);
    };
    const onKey = (e) => {
      if (e.code === 'Escape') close(null);
      if (keyboard && !e.repeat) {
        const choice = items.find(it => it.key === e.code && !it.disabled);
        if (choice) { e.preventDefault(); close(choice.value); }
      }
    };
    addEventListener('keydown', onKey);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('menu-cancel')) return close(null);
      const it = items[Number(b.dataset.i)];
      if (it && !it.disabled) close(it.value);
    });
    current = { el, close };
  });
}

export const menuOpen = () => !!current;

/** Qorayish (interyerga kirish/chiqish, lift, uxlash) */
export function createFade() {
  const el = document.createElement('div');
  el.className = 'fade';
  document.body.appendChild(el);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    async out(ms = 320) {
      el.style.transitionDuration = ms + 'ms';
      el.classList.add('on');
      await wait(ms + 20);
    },
    async in(ms = 320) {
      el.style.transitionDuration = ms + 'ms';
      el.classList.remove('on');
      await wait(ms);
    },
    text(t) {
      el.textContent = t || '';
    },
  };
}
