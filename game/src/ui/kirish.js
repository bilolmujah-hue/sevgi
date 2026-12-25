// Brauzerda birga o'ynash: parol → "Siz kimsiz?" → o'yin. Yuklash ekrani ustida chiqadi, fayllar orqada yuklanaveradi.

/**
 * api: { parol(parol) → {ok, ticket, ismlar} | {error}, ism(ticket, kim) → {ok, data} | {error, band?} }
 * Qaytaradi: server javobi (token, ism, ...) yoki null — "Yolg'iz o'ynash" tanlandi.
 */
export function askLogin(api, note = '') {
  const root = document.createElement('div');
  root.className = 'kirish';
  root.innerHTML = `
    <form class="kirish-card glass" novalidate>
      <div class="logo">Sevgi <span>Shahri</span></div>
      <div class="kirish-body"></div>
      <p class="kirish-msg" role="alert"></p>
      <button type="button" class="kirish-solo">Yolg'iz o'ynash</button>
    </form>`;
  document.body.appendChild(root);
  const form = root.querySelector('form');
  const body = root.querySelector('.kirish-body');
  const msg = root.querySelector('.kirish-msg');
  msg.textContent = note;

  return new Promise((resolve) => {
    const done = (v) => {
      root.remove();
      resolve(v);
    };
    let step = null;
    async function run(fn) {
      const btns = [...form.querySelectorAll('button')];
      btns.forEach((b) => (b.disabled = true));
      msg.textContent = 'Tekshirilmoqda…';
      const r = await fn();
      btns.forEach((b) => (b.disabled = b.dataset.band === '1'));
      msg.textContent = r.error || '';
      return r;
    }
    function parolStep() {
      body.innerHTML = `
        <label for="kirish-parol">Xona paroli</label>
        <input id="kirish-parol" class="kirish-input" type="text" inputmode="text" maxlength="12" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="········">
        <p class="kirish-hint">Parol bot xabarida va messenjerdagi taklifda yozilgan.</p>
        <button type="submit" class="btn primary">Kirish</button>`;
      const inp = body.querySelector('input');
      inp.focus();
      step = async () => {
        if (!inp.value.trim()) {
          msg.textContent = 'Parolni kiriting';
          return;
        }
        const r = await run(() => api.parol(inp.value));
        if (r.ok) ismStep(r.ticket, r.ismlar);
        else inp.select();
      };
    }
    function ismStep(ticket, ismlar) {
      step = null;
      body.innerHTML = '<h1>Siz kimsiz?</h1><div class="kirish-names"></div>';
      const box = body.querySelector('.kirish-names');
      for (const x of ismlar) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kirish-name';
        const n = document.createElement('b');
        n.textContent = x.ism;
        const s = document.createElement('small');
        s.textContent = x.band ? 'boshqa qurilmada kirilgan' : "shu nom bilan kirish";
        b.append(n, s);
        b.disabled = x.band;
        b.dataset.band = x.band ? '1' : '';
        b.addEventListener('click', async () => {
          const r = await run(() => api.ism(ticket, x.kim));
          if (r.ok) return done(r.data);
          if (r.band) {
            b.disabled = true;
            b.dataset.band = '1';
            s.textContent = 'boshqa qurilmada kirilgan';
          } else if (r.qayta) parolStep();
        });
        box.appendChild(b);
      }
      box.querySelector('button:not(:disabled)')?.focus();
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      step?.();
    });
    root.querySelector('.kirish-solo').addEventListener('click', () => done(null));
    parolStep();
  });
}
