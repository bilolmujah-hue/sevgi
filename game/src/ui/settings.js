import { QUALITY, saveQuality } from '../core/quality.js';

// Sozlamalar (pauza) menyusi: personajni o'zgartirish, grafika rejimi, davom etish.
// Grafika rejimi o'zgarganda o'yin qayta yuklanadi (renderer, soya xaritasi va postprocessing
// ishga tushishda quriladi) — bu foydalanuvchiga yozib qo'yiladi.

export function createSettings({ quality, onEditAvatar, onOpenChange, onFoto }) {
  const gear = document.createElement('button');
  gear.type = 'button';
  gear.className = 'hud-gear';
  gear.setAttribute('aria-label', 'Sozlamalar');
  gear.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  document.getElementById('hud').appendChild(gear);

  const el = document.createElement('div');
  el.className = 'settings';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Sozlamalar');
  const tiers = import.meta.env.VITE_LOCAL_LOW ? [QUALITY.low] : Object.values(QUALITY);
  el.innerHTML = `
    <div class="settings-card glass">
      <h2>Sozlamalar</h2>
      <button type="button" class="btn ghost" data-act="avatar" style="width:100%">👤 Personajni o'zgartirish</button>
      <div class="ctl" style="margin-top:16px">
        <span class="ctl-label">Grafika (hozir: ${quality.label}${quality.auto ? ', avtomatik' : ''})</span>
        <div class="chips">
          <button type="button" class="chip${quality.auto ? ' on' : ''}" data-q="auto" ${import.meta.env.VITE_LOCAL_LOW ? 'hidden disabled' : ''}>Avto</button>
          ${tiers.map((t) => `<button type="button" class="chip${!quality.auto && t.id === quality.id ? ' on' : ''}" data-q="${t.id}">${t.label}</button>`).join('')}
        </div>
        <p class="ctl-note">Rejim o'zgarganda o'yin qayta yuklanadi. 4K — faqat kuchli videokarta uchun.</p>
        ${quality.integr ? `<p class="ctl-note">⚡ Brauzer protsessor ichidagi kuchsiz grafikada ishlayapti. Noutbukda alohida videokarta bo'lsa: Windows → Sozlamalar → Tizim → Displey → Grafika → brauzerni tanlang → "Yuqori unumdorlik", keyin brauzerni qayta oching.</p>` : ''}
      </div>
      <button type="button" class="btn ghost" data-act="foto">📷 4K foto olish (3840×2160)</button>
      <button type="button" class="btn primary" data-act="close">Davom etish</button>
    </div>`;
  document.body.appendChild(el);

  const setOpen = (v) => {
    el.hidden = !v;
    onOpenChange?.(v);
  };
  gear.addEventListener('click', () => setOpen(true));
  el.addEventListener('click', (e) => {
    if (e.target === el) return setOpen(false);
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'close') setOpen(false);
    if (b.dataset.act === 'foto') {
      setOpen(false);
      onFoto?.();
    }
    if (b.dataset.act === 'avatar') {
      setOpen(false);
      onEditAvatar();
    }
    if (b.dataset.q) {
      const isAuto = b.dataset.q === 'auto';
      if ((isAuto && quality.auto) || (!isAuto && !quality.auto && b.dataset.q === quality.id)) return;
      saveQuality(isAuto ? null : b.dataset.q);
      // ?q=... URL parametri saqlangan tanlovdan ustun turadi: uni olib tashlaymiz
      const url = new URL(location.href);
      url.searchParams.delete('q');
      location.replace(url.toString());
    }
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') setOpen(el.hidden);
  });

  return { open: () => setOpen(true), close: () => setOpen(false), get isOpen() { return !el.hidden; }, setVisible: (v) => (gear.hidden = !v) };
}
