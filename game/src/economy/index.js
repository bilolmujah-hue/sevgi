import { API_URL, getSession } from '../net/api.js';

// Iqtisod (klient tomoni): faqat server bilan gaplashadi. Pul, ehtiyojlar, mulk va mashinalar
// serverdagi qiymat; klient o'zi hech narsa hisoblamaydi (ko'rsatadi xolos).
// Server bilan aloqa bo'lmasa (o'yin Telegram tashqarisida ochilgan) iqtisod o'chiq va bu aytiladi.

export async function call(path, { method = "GET", body } = {}) {
  const s = getSession();
  const r = await fetch(API_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await r.json();
  } catch {}
  if (!r.ok) {
    const e = new Error(data?.detail || `Xato ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return data;
}

export function createEconomy({ getRoomId }) {
  const listeners = new Set();
  const st = {
    online: false,
    money: 0,
    needs: { energy: 100, hunger: 80 },
    properties: [],
    partnerProperties: [],
    vehicles: [],
    job: null,
    catalog: null,
  };
  const emit = () => listeners.forEach((f) => f(st));

  function apply(d) {
    if (d.money != null) st.money = d.money;
    if (d.needs) st.needs = d.needs;
    emit();
  }

  async function refresh() {
    const s = getSession();
    if (!s || s.offline) {
      st.online = false;
      emit();
      return st;
    }
    try {
      const room = getRoomId() || '';
      const d = await call(`/api/game/state${room ? `?room=${encodeURIComponent(room)}` : ''}`);
      Object.assign(st, {
        online: true,
        money: d.money,
        needs: d.needs,
        properties: d.properties,
        partnerProperties: d.partner_properties,
        vehicles: d.vehicles,
        job: d.job,
        catalog: d.catalog,
      });
    } catch (e) {
      console.warn('iqtisod holati olinmadi', e);
    }
    emit();
    return st;
  }

  const fmt = (n) => `${Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`;

  return {
    state: st,
    fmt,
    refresh,
    onChange: (f) => listeners.add(f),
    /** Shu kvartiraga kira olamanmi (o'zim yoki xonadagi sherigim egasi) */
    /** Boshqa modullar (uy) serverdan olgan pul/ehtiyojlarni ko'rsatish uchun */
    apply,
    canEnter: (key) => st.properties.some((p) => p.key === key) || st.partnerProperties.some((p) => p.key === key),
    owns: (key) => st.properties.some((p) => p.key === key),
    async buyFood(place, item) {
      const d = await call('/api/game/food', { method: 'POST', body: { place, item } });
      apply(d);
      return d;
    },
    async buyCar(model, color) {
      const d = await call('/api/game/car/buy', { method: 'POST', body: { model, color } });
      st.vehicles.push(d.vehicle);
      apply(d);
      return d;
    },
    async buyProperty(key, withPartner) {
      const d = await call('/api/game/property/buy', { method: 'POST', body: { key, with_partner: withPartner, room_id: getRoomId() || null } });
      if (d.done) await refresh();
      return d;
    },
    async answerOffer(offerId, accept) {
      const d = await call('/api/game/property/offer', { method: 'POST', body: { offer_id: offerId, accept } });
      if (d.done) await refresh();
      return d;
    },
    async sleep(key) {
      const d = await call('/api/game/sleep', { method: 'POST', body: { key, room_id: getRoomId() || null } });
      apply(d);
      return d;
    },
    async buyClothes(avatar) {
      const d = await call('/api/game/shop/clothes', { method: 'POST', body: { avatar } });
      apply(d);
      return d;
    },
    async startJob(type) {
      const d = await call('/api/game/jobs/start', { method: 'POST', body: { type } });
      st.job = d;
      emit();
      return d;
    },
    async finishJob() {
      const id = st.job?.id;
      const d = await call('/api/game/jobs/finish', { method: 'POST', body: { job_id: id } });
      st.job = null;
      apply(d);
      return d;
    },
    async cancelJob() {
      const id = st.job?.id;
      st.job = null;
      emit();
      if (id) await call('/api/game/jobs/cancel', { method: 'POST', body: { job_id: id } }).catch(() => {});
    },
    /** Kiyim narxi (katalog bo'yicha, ko'rsatish uchun; haqiqiy hisob serverda) */
    clothCost(oldA, newA) {
      const prices = st.catalog?.cloth || {};
      return Object.keys(prices).reduce((s, k) => s + (oldA[k] !== newA[k] ? prices[k] : 0), 0);
    },
  };
}
