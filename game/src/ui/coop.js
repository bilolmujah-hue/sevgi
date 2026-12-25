
// Birga o'ynash interfeysi: kutish banneri, ❤ juftlik harakatlari tugmasi va ro'yxati,
// "Qabul / Rad" so'rov oynasi, harakatni to'xtatish tugmasi.

const END_LABEL = { hold: "Qo'lni qo'yish", sit: 'Turish', dance: "Raqsni to'xtatish", hug: "To'xtatish", kiss: "To'xtatish" };

export function createCoopUi(hud) {
  const root = document.getElementById('hud');

  const banner = document.createElement('div');
  banner.className = 'coop-banner glass';
  banner.hidden = true;
  banner.setAttribute('role', 'status');
  root.appendChild(banner);
  let waitTimer = 0;

  const heart = document.createElement('button');
  heart.type = 'button';
  heart.className = 'hud-btn hud-heart';
  heart.setAttribute('aria-label', 'Juftlik harakatlari');
  heart.textContent = '❤';
  heart.hidden = true;
  root.appendChild(heart);

  const endBtn = document.createElement('button');
  endBtn.type = 'button';
  endBtn.className = 'coop-end';
  endBtn.hidden = true;
  root.appendChild(endBtn);

  const sheet = document.createElement('div');
  sheet.className = 'coop-sheet glass';
  sheet.hidden = true;
  sheet.setAttribute('role', 'menu');
  root.appendChild(sheet);

  const askBox = document.createElement('div');
  askBox.className = 'coop-ask glass';
  askBox.hidden = true;
  askBox.setAttribute('role', 'alertdialog');
  askBox.innerHTML = `<p class="coop-ask-text"></p><div class="coop-ask-btns"><button type="button" class="btn ghost" data-ok="0">Rad etish</button><button type="button" class="btn primary" data-ok="1">Qabul qilish</button></div>`;
  root.appendChild(askBox);
  let askCb = null;
  let askTimer = 0;

  let coop = null;
  let lastKey = '';

  heart.addEventListener('click', () => {
    if (!coop) return;
    const list = coop.availableActions();
    sheet.innerHTML = list.map((k) => `<button type="button" role="menuitem" data-act="${k}">${coop.labelOf(k)}</button>`).join('');
    sheet.hidden = !list.length || !sheet.hidden;
  });
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !coop) return;
    sheet.hidden = true;
    coop.request(b.dataset.act);
  });
  endBtn.addEventListener('click', () => coop?.stop());
  askBox.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    answer(b.dataset.ok === '1');
  });

  function answer(ok) {
    clearTimeout(askTimer);
    askBox.hidden = true;
    const cb = askCb;
    askCb = null;
    cb?.(ok);
  }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return {
    bind(c) {
      coop = c;
    },
    toast: (t, ms) => hud.toast(t, ms),
    showWaiting(name, seconds) {
      let left = Math.max(0, seconds | 0);
      banner.hidden = false;
      const tick = () => {
        banner.textContent = `💌 ${name} kutilmoqda…${left < 3600 ? ` ${fmt(left)}` : ''}  (bu vaqtda yura olasiz)`;
        if (left-- <= 0) clearInterval(waitTimer);
      };
      clearInterval(waitTimer);
      tick();
      waitTimer = setInterval(tick, 1000);
    },
    hideWaiting() {
      clearInterval(waitTimer);
      banner.hidden = true;
    },
    ask(text, timeout, cb) {
      if (askCb) answer(false);
      askCb = cb;
      askBox.querySelector('.coop-ask-text').textContent = text;
      askBox.hidden = false;
      askTimer = setTimeout(() => answer(false), timeout * 1000);
    },
    setActionActive(name, role, label) {
      endBtn.hidden = !name;
      if (name) endBtn.textContent = label || END_LABEL[name] || "To'xtatish";
      sheet.hidden = true;
    },
    /** Har kadr (arzon): ❤ tugmasi faqat harakat taklif qilsa bo'lganda */
    update() {
      if (!coop) return;
      const list = coop.availableActions();
      const key = list.join(',');
      if (key === lastKey) return;
      lastKey = key;
      heart.hidden = !list.length;
      if (!list.length) sheet.hidden = true;
    },
  };
}
