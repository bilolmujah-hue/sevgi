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
    if (document.querySelector('.menu-modal') || e.repeat || box.hidden || e.target?.matches?.('input, textarea')) return;
    const i = KEYS.indexOf(e.code);
    if (i >= 0 && current[i]) {
      e.preventDefault();
      current[i].run();
    }
  });

  return {
    /** list: [{id, label, run}] — har kadr chaqiriladi, o'zgarganda qayta chiziladi */
    set(list,camera,hidden=false) {
      box.hidden=hidden;
      const point=list.length===1&&(list[0].point||list[0].anchor);
      const v=point && camera ? point.clone().project(camera) : null;
      if(v && v.z>0 && v.z<1 && Math.abs(v.x)<1 && Math.abs(v.y)<1){
        box.style.left=Math.max(10,Math.min(innerWidth-230,(1+v.x)*innerWidth/2-85))+'px';
        box.style.top=Math.max(70,Math.min(innerHeight-140,(1-v.y)*innerHeight/2-64))+'px';
        box.style.right=box.style.bottom='auto';
      }else if(box.style.top)box.removeAttribute('style');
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
