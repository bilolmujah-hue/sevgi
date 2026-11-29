// Vaziyatga qarab chiqadigan o'zaro ta'sir tugmalari: "Mashinaga o'tirish", "Kirish", "O'tirish"...
// Faqat haqiqatan bajarsa bo'ladigan amallar ko'rsatiladi (har kadr tizimlar o'zi taklif qiladi).
// Klaviaturada: E — birinchi amal, F — ikkinchi, G — uchinchi.

const KEYS = ['KeyE', 'KeyF', 'KeyG', 'KeyH'];
const KEY_LABEL = ['E', 'F', 'G', 'H'];

export function createInteract() {
  const root = document.getElementById('hud');
  const box = document.createElement('div');
  box.className = 'interact';
  root.appendChild(box);
  let current = [];
  let sig = '';

  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    current[Number(b.dataset.i)]?.run();
  });
  addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.matches?.('input, textarea')) return;
    const i = KEYS.indexOf(e.code);
    if (i >= 0 && current[i]) {
      e.preventDefault();
      current[i].run();
    }
  });

  return {
    /** list: [{id, label, run}] — har kadr chaqiriladi, o'zgarganda qayta chiziladi */
    set(list) {
      const s = list.map((o) => o.id + o.label).join('|');
      current = list.slice(0, 4);
      if (s === sig) return;
      sig = s;
      box.innerHTML = current
        .map((o, i) => `<button type="button" class="interact-btn" data-i="${i}"><kbd>${KEY_LABEL[i]}</kbd>${o.label}</button>`)
        .join('');
    },
    get options() { return current; },
  };
}
