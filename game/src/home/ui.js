import { CLOTH, SHOES, HAIR_COLOR, HAIR_CHOICES, TOP_CHOICES, BOTTOM_CHOICES, BOTTOM_TYPES, SHOE_CHOICES, GLASSES, WATCHES, BAGS, ROMOL, juftlik, OBRAZ, MOYLOV } from '../player/avatar/options.js';

// Uy oynalari: shkaf (kiyim almashtirish), ko'zgu (soch), ovqat pishirish mini-o'yini,
// bezash rejimi paneli. Hammasi o'zbekcha, faqat haqiqatan ishlaydigan tugmalar.

export const OUTER = ["Yo'q", 'Kurtka', 'Palto'];

function el(html, cls) {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  document.getElementById('hud').appendChild(d);
  return d;
}

// ---------------------------------------------------------------- shkaf va ko'zgu
/**
 * mode 'wardrobe' | 'hair'. owned: {field: [values]} (hair uchun cheklov yo'q).
 * onPreview(avatar) — personajda darhol ko'rsatish; qaytaradi Promise<avatar|null> (saqlanganini).
 */
export function wardrobePanel({ mode, avatar, owned, gender, onPreview, onSave }) {
  const a = { ...avatar };
  const start = { ...avatar };
  const tabs = juftlik.on
    ? [mode === 'hair' ? ['moylov', "Mo'ylov"] : ['obraz', 'Obraz']]
    : mode === 'hair'
    ? [['hair', "Soch turmagi"], ['hairColor', 'Soch rangi']]
    : [['top', 'Ust kiyim'], ['bottom', gender === 'f' ? "Shim / yubka / ko'ylak" : 'Shim'], ['shoes', 'Oyoq kiyim'], ['outer', 'Ustki kiyim'], ['acc', 'Aksessuar']];
  let tab = tabs[0][0];
  const box = el(`<h2>${mode === 'hair' ? (juftlik.on ? "🪞 Ko'zgu" : "🪞 Ko'zgu: soch") : '👗 Shkaf: kiyim almashtirish'}</h2>
    <div class="wr-tabs"></div><div class="wr-body"></div><p class="menu-note wr-note"></p>
    <div class="wr-btns"><button type="button" class="btn ghost" data-a="cancel">Bekor qilish</button><button type="button" class="btn primary" data-a="save">Kiyish</button></div>`, 'menu-modal glass wr-panel');
  const has = (f, v) => mode === 'hair' || !owned || (owned[f] || []).includes(v) || start[f] === v;
  const sw = (field, colors, label) => `<div class="ctl"><span class="ctl-label">${label}</span><div class="swatches">${colors
    .map((c, i) => `<button type="button" class="sw${a[field] === i ? ' on' : ''}${has(field, i) ? '' : ' lock'}" data-f="${field}" data-v="${i}" style="background:${c}" aria-label="${label} ${i + 1}"${has(field, i) ? '' : ' title="Do\'konda sotiladi"'}></button>`)
    .join('')}</div></div>`;
  const chips = (field, names, label, values = null) => `<div class="ctl"><span class="ctl-label">${label}</span><div class="chips">${names
    .map((n, i) => {
      const v = values ? values[i] : i;
      return `<button type="button" class="chip${a[field] === v ? ' on' : ''}${has(field, v) ? '' : ' lock'}" data-f="${field}" data-v="${v}">${has(field, v) ? '' : '🔒 '}${n}</button>`;
    })
    .join('')}</div></div>`;
  const pick = (field, list, label) => chips(field, list.map((x) => x[1]), label, list.map((x) => x[0]));
  function render() {
    box.querySelector('.wr-tabs').innerHTML = tabs.map(([k, l]) => `<button type="button" class="chip${k === tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('');
    let h = '';
    if (tab === 'obraz') h = pick('obraz', OBRAZ[gender], 'Kiyim');
    else if (tab === 'moylov') h = gender === 'm' ? pick('moylov', MOYLOV, "Mo'ylov") : `<p class="menu-note">Bugun juda chiroylisiz 💛</p>`;
    else if (tab === 'hair') h = pick('hairStyle', HAIR_CHOICES[gender], 'Turmak');
    else if (tab === 'hairColor') h = sw('hairColor', HAIR_COLOR, 'Rang');
    else if (tab === 'top') h = a.bottomType === 'koylak' ? `<p class="menu-note">Ko'ylak kiyilgan: "Shim / yubka" bo'limidan almashtiring.</p>` : pick('topStyle', TOP_CHOICES[gender], 'Turi') + sw('top', CLOTH, 'Rang');
    else if (tab === 'bottom') {
      if (gender === 'f') h += pick('bottomType', BOTTOM_TYPES, 'Turi');
      h += pick('bottomStyle', BOTTOM_CHOICES[a.bottomType], 'Bichimi') + sw('bottom', CLOTH, 'Rangi');
    } else if (tab === 'shoes') h = pick('shoeStyle', SHOE_CHOICES[gender], 'Turi') + sw('shoes', SHOES, 'Rang');
    else if (tab === 'outer') {
      h = chips('outer', OUTER, 'Kurtka yoki palto');
      if (a.outer) h += sw('outerColor', CLOTH, 'Rangi');
    } else if (tab === 'acc') {
      h = chips('glasses', GLASSES, "Ko'zoynak") + chips('watch', WATCHES, 'Soat') + chips('bag', BAGS, 'Sumka');
      h += chips('doppi', ["Yo'q", "Do'ppi"], "Do'ppi");
      if (gender === 'f') h += chips('romol', ROMOL, "Ro'mol");
    }
    box.querySelector('.wr-body').innerHTML = h;
    const locked = mode !== 'hair' && Object.keys(a).some((k) => a[k] !== start[k] && !has(k, a[k]));
    box.querySelector('.wr-note').textContent = juftlik.on ? (mode === 'hair' ? '' : 'Shkafdagi obrazlar bepul.') : mode === 'hair' ? 'Soch turmagi va rangi bepul.' : locked ? "🔒 belgili kiyim shkafda yo'q — Navro'z savdo markazidagi do'kondan oling" : 'Shkafdagi kiyimlar bepul. Yangilarini Navro\'z savdo markazidan olasiz.';
    box.querySelector('[data-a="save"]').disabled = locked;
  }
  render();
  return new Promise((resolve) => {
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tab) {
        tab = b.dataset.tab;
        return render();
      }
      if (b.dataset.f) {
        const f = b.dataset.f;
        const v = f === 'bottomType' ? b.dataset.v : Number(b.dataset.v);
        a[f] = v;
        if (f === 'doppi' && v) a.romol = 0;
        if (f === 'romol' && v) a.doppi = 0;
        onPreview(a);
        return render();
      }
      if (b.dataset.a === 'cancel') {
        onPreview(start);
        box.remove();
        resolve(null);
      } else if (b.dataset.a === 'save') {
        b.disabled = true;
        const r = await onSave(a);
        if (r?.error) {
          box.querySelector('.wr-note').textContent = r.error;
          b.disabled = false;
          return;
        }
        box.remove();
        resolve(a);
      }
    });
  });
}

// ---------------------------------------------------------------- ovqat pishirish mini-o'yini
/** 3 bosqich: marker yashil zonada bo'lganda "Hozir!" bosiladi. Qaytaradi sifat 0..1 (yoki null) */
export function cookingGame(dishLabel, { together = false } = {}) {
  const steps = ["🔪 To'g'rash", '🔥 Qovurish', '⏲ Damlash'];
  const box = el(`<h2>🍳 ${dishLabel}</h2><p class="menu-note ck-step"></p>
    <div class="ck-bar"><i class="ck-zone"></i><b class="ck-mark"></b></div>
    <p class="menu-note ck-res">${together ? "💞 Sherigingiz bilan birga pishiryapsiz: mazaliroq chiqadi" : ''}</p>
    <div class="wr-btns"><button type="button" class="btn ghost" data-a="cancel">Bekor qilish</button><button type="button" class="btn primary" data-a="hit">Hozir!</button></div>`, 'menu-modal glass ck-panel');
  const mark = box.querySelector('.ck-mark');
  const zone = box.querySelector('.ck-zone');
  let step = 0;
  let pos = 0;
  let dir = 1;
  const scores = [];
  let zc = 0.5;
  const zw = 0.18;
  const setZone = () => {
    zc = 0.2 + Math.random() * 0.6;
    zone.style.left = `${(zc - zw / 2) * 100}%`;
    zone.style.width = `${zw * 100}%`;
    box.querySelector('.ck-step').textContent = `${step + 1}/3 · ${steps[step]}: marker yashil joyda bo'lganda bosing`;
  };
  setZone();
  let last = performance.now();
  let raf = 0;
  let waitUntil = 0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now > waitUntil) {
      pos += dir * dt * (0.55 + step * 0.2);
      if (pos > 1) (pos = 1), (dir = -1);
      if (pos < 0) (pos = 0), (dir = 1);
      mark.style.left = `${pos * 100}%`;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const t0 = performance.now();
  return new Promise((resolve) => {
    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        hit();
      }
    };
    addEventListener('keydown', onKey);
    const done = (v) => {
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      box.remove();
      resolve(v);
    };
    function hit() {
      if (performance.now() < waitUntil || step >= 3) return;
      const sc = Math.max(0, 1 - Math.abs(pos - zc) / (zw * 1.6));
      scores.push(sc);
      box.querySelector('.ck-res').textContent = sc > 0.75 ? 'Zo\'r! 👌' : sc > 0.35 ? 'Yomon emas' : 'Biroz shoshildingiz…';
      step++;
      if (step >= 3) {
        const q = scores.reduce((a, b) => a + b, 0) / 3;
        // server pishirish vaqtini tekshiradi: juda tez bo'lsa biroz kutamiz (ovqat "damlanadi")
        const left = Math.max(0, 9500 - (performance.now() - t0));
        box.querySelector('.ck-step').textContent = '⏲ Damlanmoqda…';
        box.querySelector('[data-a="hit"]').disabled = true;
        setTimeout(() => done(q), left + 300);
        return;
      }
      waitUntil = performance.now() + 700;
      setZone();
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.a === 'hit') hit();
      else if (b.dataset.a === 'cancel') done(null);
    });
  });
}

// ---------------------------------------------------------------- bezash rejimi paneli
// Bir uslubdagi chiziqli belgilar (24×24, qalinligi 2): har tugmada belgi va aniq yozuv
const IK = {
  uy: 'M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5',
  ombor: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  burish: 'M19 12a7 7 0 1 1-2-4.9M19 4v4h-4',
  sotish: 'M4 12V5h7l9 9-7 7zM8.5 8.5h.01',
  saqlash: 'M5 12.5l4.5 4.5L19 7.5',
  chiqish: 'M14 5H6v14h8M11 12h9M17 9l3 3-3 3',
  living: 'M5 12V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 12h3v3h12v-3h3v6H3zM6 18v2M18 18v2',
  bed: 'M3 19V7M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6M6.5 12.5h.01',
  hall: 'M6 20V4h12v16M4 20h16M14.5 12h.01',
};
const ikon = (k) => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${IK[k]}"/></svg>`;

export function decorPanel({ onAction }) {
  const box = el(`<div class="dc-top"><b>${ikon('uy')}Uyni bezash</b><span class="dc-info"></span></div>
    <div class="dc-rooms"></div>
    <div class="dc-btns">
      <button type="button" class="btn" data-a="storage">${ikon('ombor')}Omborim</button>
      <button type="button" class="btn" data-a="rot" disabled>${ikon('burish')}Burish</button>
      <button type="button" class="btn" data-a="sell" disabled>${ikon('sotish')}Sotish</button>
      <button type="button" class="btn primary" data-a="save">${ikon('saqlash')}Saqlash</button>
      <button type="button" class="btn ghost" data-a="exit">${ikon('chiqish')}Saqlamay chiqish</button>
    </div>`, 'decor-panel glass');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) onAction(b.dataset.a || 'room:' + b.dataset.room);
  });
  return {
    setRooms(list, cur) {
      box.querySelector('.dc-rooms').innerHTML = list.map(([k, l]) => `<button type="button" class="chip${k === cur ? ' on' : ''}" data-room="${k}" aria-pressed="${k === cur}">${ikon(k)}${l}</button>`).join('');
    },
    setSelected(label) {
      box.querySelector('[data-a="rot"]').disabled = !label;
      box.querySelector('[data-a="sell"]').disabled = !label;
      box.querySelector('.dc-info').textContent = label ? `Tanlandi: ${label}. Sudrab ko'chiring` : "Mebelni bosing va sudrab ko'chiring";
    },
    setInfo(t) {
      box.querySelector('.dc-info').textContent = t;
    },
    close: () => box.remove(),
  };
}
