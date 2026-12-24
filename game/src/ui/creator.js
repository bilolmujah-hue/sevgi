import * as THREE from 'three';
import {
  SKIN, HAIR_COLOR, CLOTH, SHOES, HAIR_CHOICES, TOP_CHOICES, BOTTOM_CHOICES, BOTTOM_TYPES, SHOE_CHOICES, BEARDS, GLASSES, WATCHES, BAGS, ROMOL, ROMOL_COLORS,
  defaultAvatar, normalizeAvatar, juftlik, OBRAZ, MOYLOV,
} from '../player/avatar/options.js';
import { randomAvatar } from '../player/avatar/random.js';
import { findBone } from '../player/character.js';

// Personaj yaratish ekrani: "Siz kimsiz?", aylanib turgan 3D personaj va sozlamalar.
// Faqat shu jinsda haqiqatan farq qiladigan variantlar ko'rsatiladi (options.js, *_CHOICES).
//
// "Rasmdan yaratish" (Claude vision, GAME_SPEC 7.1) uchun .creator-photo-slot joyi qoldirilgan:
// tugma faqat funksiya ishlaganda qo'shiladi.

const GENDER_LABEL = { m: 'Yigit', f: 'Qiz' };

/** models: { f: {character, rig}, m: {...} } — modeli bor jinslar */
export function createCreator({ renderer, models, onSave }) {
  const genders = Object.keys(models);
  let character = null;
  let rig = null;
  // ---------------------------------------------------------------- 3D studiya
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1630');
  scene.add(new THREE.HemisphereLight('#c8d4ff', '#3a2a40', 1.6));
  const key = new THREE.DirectionalLight('#ffe6cc', 2.4);
  key.position.set(1.5, 3, 2.5);
  const rim = new THREE.DirectionalLight('#9fd8ff', 1.6);
  rim.position.set(-2, 2, -2.5);
  scene.add(key, rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48), new THREE.MeshStandardMaterial({ color: '#2a2440', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  const target = new THREE.Vector3();
  let framing = 'body';
  let yaw = 0;
  let autoSpin = true;
  let open = false;

  // Bosh balandligi (kadrlash uchun), har model uchun
  const headYOf = (character) => {
    const head = findBone(character.model, 'Head');
    if (!head) return 1.5;
    const p = character.root.position.clone();
    const s = character.root.quaternion.clone();
    character.root.position.set(0, 0, 0);
    character.root.quaternion.identity();
    character.root.updateMatrixWorld(true);
    const y = head.getWorldPosition(new THREE.Vector3()).y + 0.08;
    character.root.position.copy(p);
    character.root.quaternion.copy(s);
    return y;
  };
  let headY = 1.5;
  const homes = new Map(); // model → asl ota-ona (o'yin sahnasi)

  /** Ko'rsatiladigan modelni almashtirish (jins o'zgarganda) */
  function use(g) {
    const m = models[g];
    if (character === m.character) return;
    if (character) scene.remove(character.root);
    character = m.character;
    rig = m.rig;
    if (!homes.has(character)) homes.set(character, character.root.parent);
    headY = headYOf(character);
    scene.add(character.root);
    character.root.visible = true; // o'yinda tanlanmagan jins modeli yashirin turadi
    character.root.position.set(0, 0, 0);
  }

  function frame() {
    const w = innerWidth;
    const h = innerHeight;
    camera.aspect = w / h;
    const portrait = h > w;
    // Masofa: tik ekranda personaj panel ustidagi ~52% balandlikka, yotiqda ~85% ga sig'adi
    const t16 = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    if (framing === 'head') {
      target.set(0, headY, 0);
      camera.position.set(0, headY + 0.04, (portrait ? 0.6 : 0.34) / t16);
    } else {
      target.set(0, headY * 0.56, 0);
      camera.position.set(0, headY * 0.6, (portrait ? 2.05 : 1.1) / t16);
    }
    camera.lookAt(target);
    // Panel ekranning pastini (tik) yoki o'ngini (yotiq) egallaydi: personajni bo'sh joyga suramiz
    if (portrait) camera.setViewOffset(w, h, 0, h * 0.17, w, h); // sarlavha ~11%, panel ~44%
    else camera.setViewOffset(w, h, w * 0.2, 0, w, h);
    camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- holat
  let av = defaultAvatar(genders.includes('f') ? 'f' : genders[0]);
  let tab = 'tana';

  // ---------------------------------------------------------------- DOM
  const root = document.createElement('div');
  root.className = 'creator';
  root.hidden = true;
  root.innerHTML = `
    <header class="creator-head">
      <h1>Siz kimsiz?</h1>
      <div class="seg creator-gender" role="group" aria-label="Jins"></div>
      <p class="creator-note" hidden></p>
    </header>
    <div class="creator-drag" aria-hidden="true"></div>
    <section class="creator-panel glass" aria-label="Personaj sozlamalari">
      <nav class="creator-tabs" role="tablist"></nav>
      <div class="creator-body"></div>
      <div class="creator-photo-slot"></div>
      <p class="creator-msg" role="status" aria-live="polite"></p>
      <div class="creator-actions">
        <button type="button" class="btn ghost" data-act="random">🎲 Tasodifiy</button>
        <button type="button" class="btn primary" data-act="save">Boshlash</button>
      </div>
    </section>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const msg = $('.creator-msg');

  // Jins tanlash: faqat modeli bor jinslar
  const gBox = $('.creator-gender');
  for (const g of genders) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.g = g;
    b.textContent = GENDER_LABEL[g];
    gBox.appendChild(b);
  }
  if (genders.length < 2) {
    const n = $('.creator-note');
    n.hidden = false;
    n.textContent = `Hozircha faqat ${GENDER_LABEL[genders[0]].toLowerCase()} modeli bor. Ikkinchi model yuklanganda tanlov ochiladi.`;
  }
  gBox.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    use(b.dataset.g);
    const m = b.dataset.g === 'm';
    // Jinsga mos: yigitda yubka va ro'mol, qizda soqol bo'lmaydi; soch turi ham mosiga o'tadi
    set({
      gender: b.dataset.g,
      beard: m ? av.beard : 0,
      bottomType: m ? 'shim' : av.bottomType,
      romol: m ? 0 : av.romol,
      hairStyle: m && av.hairStyle >= 6 ? 2 : !m && av.hairStyle <= 3 ? 6 : av.hairStyle,
    });
    frame();
  });

  const TABS = [
    ['tana', 'Tana'],
    ['yuz', 'Yuz'],
    ['soch', 'Soch'],
    ['kiyim', 'Kiyim'],
    ['aks', 'Aksessuar'],
  ];
  const tabsEl = $('.creator-tabs');
  for (const [id, label] of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'tab';
    b.dataset.tab = id;
    b.textContent = label;
    tabsEl.appendChild(b);
  }
  tabsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    tab = b.dataset.tab;
    framing = tab === 'yuz' || tab === 'soch' ? 'head' : 'body';
    frame();
    render();
  });

  // ---------------------------------------------------------------- boshqaruv elementlari
  const slider = (field, label, left, right) => `
    <label class="ctl">
      <span class="ctl-label">${label}</span>
      <span class="ctl-range"><small>${left}</small><input type="range" min="-10" max="10" step="1" data-f="${field}" value="${av[field]}"><small>${right}</small></span>
    </label>`;
  const swatches = (field, label, colors) => `
    <div class="ctl"><span class="ctl-label">${label}</span><div class="swatches" role="radiogroup" aria-label="${label}">
      ${colors.map((c, i) => `<button type="button" class="sw${av[field] === i ? ' on' : ''}" style="--c:${c}" data-f="${field}" data-v="${i}" aria-label="${label} ${i + 1}" aria-pressed="${av[field] === i}"></button>`).join('')}
    </div></div>`;
  const chips = (field, label, names, { offset = 0, values = null } = {}) => `
    <div class="ctl"><span class="ctl-label">${label}</span><div class="chips">
      ${names.map((n, i) => {
        const v = values ? values[i] : i + offset;
        const on = av[field] === v;
        return `<button type="button" class="chip${on ? ' on' : ''}" data-f="${field}" data-v="${v}" aria-pressed="${on}">${n}</button>`;
      }).join('')}
    </div></div>`;

  let original = null;
  let isFirst = false;
  let priceOf = null; // (eski, yangi) → narx; berilsa iqtisod yoqilgan
  let mode = 'full'; // 'full' — personaj yaratish, 'shop' — kiyim do'koni (faqat kiyim va aksessuar)
  function render() {
    // do'konda faqat kiyim; keyingi tahrirlashda kiyim bo'limi yo'q (kiyim faqat do'kondan, pul bilan)
    const clothTab = (t) => ['kiyim', 'aks'].includes(t);
    const empty = (t) => juftlik.on && (t === 'soch' || t === 'aks' || (t === 'yuz' && av.gender === 'f')); // bu modelda tanlovi yo'q bo'lim
    if (empty(tab)) tab = mode === 'shop' ? 'kiyim' : 'tana';
    for (const b of tabsEl.children) b.hidden = empty(b.dataset.tab) || (mode === 'shop' ? !clothTab(b.dataset.tab) : !isFirst && !!priceOf && clothTab(b.dataset.tab));
    if (mode === 'shop' && priceOf) {
      const cost = priceOf(original, av);
      $('[data-act="save"]').textContent = cost ? `Sotib olish · ${cost.toLocaleString('ru-RU')} so'm` : 'Kiyib olish';
    }
    gBox.hidden = mode === 'shop';
    for (const b of gBox.children) {
      b.setAttribute('aria-pressed', String(b.dataset.g === av.gender));
    }
    for (const b of tabsEl.children) {
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
      b.classList.toggle('on', b.dataset.tab === tab);
    }
    const body = $('.creator-body');
    const g = av.gender;
    const pick = (f, label, list) => chips(f, label, list.map((x) => x[1]), { values: list.map((x) => x[0]) });
    let html = '';
    if (juftlik.on) {
      if (tab === 'tana') html += swatches('skin', 'Teri', SKIN.slice(0, 8));
      else if (tab === 'yuz') html += pick('moylov', "Mo'ylov", MOYLOV);
      else html += pick('obraz', 'Obraz', OBRAZ[g]);
    } else if (tab === 'tana') {
      html += slider('height', "Bo'y", 'past', 'baland');
      html += slider('shoulders', 'Yelka', 'tor', 'keng');
      html += slider('weight', "To'laligi", 'ozg\'in', "to'la");
      html += swatches('skin', 'Teri', SKIN);
    } else if (tab === 'yuz') {
      html += slider('faceWidth', 'Yuz eni', 'tor', 'keng');
      html += slider('faceLength', "Yuz cho'ziqligi", 'dumaloq', "cho'ziq");
      if (av.gender === 'm') html += chips('beard', "Soqol / mo'ylov", BEARDS);
    } else if (tab === 'soch') {
      html += pick('hairStyle', 'Soch turi', HAIR_CHOICES[g]);
      html += swatches('hairColor', 'Soch rangi', HAIR_COLOR);
      if (av.romol) html += `<p class="ctl-note">Ro'mol o'ralgan: soch ko'rinmaydi.</p>`;
    } else if (tab === 'kiyim') {
      const dress = av.bottomType === 'koylak';
      if (g === 'f') html += pick('bottomType', 'Turi', BOTTOM_TYPES);
      if (!dress) {
        html += pick('topStyle', 'Ust kiyim', TOP_CHOICES[g]);
        html += swatches('top', 'Ust kiyim rangi', CLOTH);
      }
      html += pick('bottomStyle', dress ? "Ko'ylak" : av.bottomType === 'yubka' ? 'Yubka' : 'Shim', BOTTOM_CHOICES[av.bottomType]);
      html += swatches('bottom', dress ? "Ko'ylak rangi" : av.bottomType === 'yubka' ? 'Yubka rangi' : 'Shim rangi', CLOTH);
      html += pick('shoeStyle', 'Oyoq kiyim', SHOE_CHOICES[g]);
      html += swatches('shoes', 'Oyoq kiyim rangi', SHOES);
      html += chips('outer', 'Ustki kiyim', ["Yo'q", 'Kurtka', 'Palto']);
      if (av.outer) html += swatches('outerColor', 'Ustki kiyim rangi', CLOTH);
    } else if (tab === 'aks') {
      html += chips('glasses', "Ko'zoynak", GLASSES);
      html += chips('watch', 'Soat', WATCHES);
      html += chips('bag', 'Sumka', BAGS);
      if (av.gender === 'm') html += chips('headwear', 'Bosh kiyimi', ["Yo'q", "Do'ppi"], { values: ['none', 'doppi'] });
      else html += chips('headwear', 'Bosh kiyimi', ["Yo'q", "Do'ppi", "Ro'mol"], { values: ['none', 'doppi', 'romol'] });
      if (av.romol) html += swatches('romol', "Ro'mol rangi", ROMOL_COLORS.slice(1).map((c) => (c === 'atlas' ? 'conic-gradient(#c8203a,#f2c230,#1d6fb0,#2e8a4a,#c8203a)' : c)).map((c, i) => c), 1);
    }
    body.innerHTML = html;
    // ro'mol swatchlari 1 dan boshlanadi
    body.querySelectorAll('.sw[data-f="romol"]').forEach((b) => {
      const v = Number(b.dataset.v) + 1;
      b.dataset.v = v;
      b.classList.toggle('on', av.romol === v);
      b.setAttribute('aria-pressed', String(av.romol === v));
      b.setAttribute('aria-label', `Ro'mol: ${ROMOL[v]}`);
    });
    body.querySelectorAll('.chip[data-f="headwear"]').forEach((b) => {
      const on = (b.dataset.v === 'doppi' && av.doppi) || (b.dataset.v === 'romol' && av.romol) || (b.dataset.v === 'none' && !av.doppi && !av.romol);
      b.classList.toggle('on', !!on);
      b.setAttribute('aria-pressed', String(!!on));
    });
  }

  function set(patch) {
    av = normalizeAvatar({ ...av, ...patch });
    rig.apply(av);
    msg.textContent = '';
    render();
  }

  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('input[type=range]')) set({ [el.dataset.f]: Number(el.value) });
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.f) {
      const f = b.dataset.f;
      const raw = b.dataset.v;
      if (f === 'headwear') set({ doppi: raw === 'doppi' ? 1 : 0, romol: raw === 'romol' ? av.romol || 1 : 0 });
      else set({ [f]: f === 'bottomType' ? raw : Number(raw) });
      return;
    }
    if (b.dataset.act === 'random') {
      if (mode === 'shop') {
        // do'konda: "Yopish" — o'zgarishlar bekor qilinadi
        av = original;
        rig.apply(av);
        close();
        return;
      }
      set(randomAvatar((Math.random() * 2 ** 31) | 0, genders));
      return;
    }
    if (b.dataset.act === 'save') {
      b.disabled = true;
      msg.textContent = 'Saqlanmoqda…';
      const res = await onSave(av, { shop: mode === 'shop' });
      b.disabled = false;
      if (res.ok) {
        msg.textContent = res.local ? 'Saqlandi (faqat shu qurilmada: o\'yin Telegram tashqarisida ochilgan).' : 'Saqlandi.';
        close();
      } else if (res.conflict) {
        msg.textContent = res.message || "Bu ko'rinish band. Biror narsani o'zgartiring.";
      } else {
        msg.textContent = res.error || "Saqlab bo'lmadi.";
      }
    }
  });

  // Barmoq/sichqoncha bilan aylantirish
  const drag = $('.creator-drag');
  let dragId = null;
  let lastX = 0;
  drag.addEventListener('pointerdown', (e) => {
    dragId = e.pointerId;
    lastX = e.clientX;
    autoSpin = false;
    drag.setPointerCapture(dragId);
  });
  drag.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    yaw += (e.clientX - lastX) * 0.01;
    lastX = e.clientX;
  });
  const up = (e) => {
    if (e.pointerId === dragId) dragId = null;
  };
  drag.addEventListener('pointerup', up);
  drag.addEventListener('pointercancel', up);
  addEventListener('resize', () => open && frame());

  // ---------------------------------------------------------------- ochish/yopish
  let onClose = null;
  function show(current, { firstRun = false, shop = false, price = null } = {}) {
    mode = shop ? 'shop' : 'full';
    isFirst = firstRun;
    priceOf = price;
    original = normalizeAvatar(current || av);
    $('[data-act="random"]').textContent = shop ? 'Yopish' : '🎲 Tasodifiy';
    av = normalizeAvatar(current || av);
    if (!models[av.gender]) av = normalizeAvatar({ ...av, gender: genders[0] });
    character = null;
    use(av.gender);
    rig.apply(av);
    yaw = 0.4;
    autoSpin = true;
    open = true;
    tab = shop ? 'kiyim' : 'tana';
    framing = 'body';
    $('.creator-head h1').textContent = shop ? "Kiyim do'koni" : firstRun ? 'Siz kimsiz?' : 'Personajingiz';
    $('[data-act="save"]').textContent = shop ? 'Kiyib olish' : firstRun ? 'Boshlash' : 'Saqlash';
    msg.textContent = '';
    root.hidden = false;
    frame();
    render();
    return new Promise((resolve) => (onClose = resolve));
  }

  function close() {
    open = false;
    root.hidden = true;
    // ko'rsatilgan modellarni o'yin sahnasiga qaytaramiz (tanlanmagan model yashirin turadi)
    for (const [ch, home] of homes) {
      home?.add(ch.root);
      ch.root.visible = ch === models[av.gender].character;
    }
    homes.clear();
    camera.clearViewOffset();
    onClose?.(av);
  }

  const idle = { position: new THREE.Vector3(), yaw: 0, grounded: true, airborne: 0, speed: 0 };
  function update(dt) {
    if (autoSpin) yaw += dt * 0.35;
    idle.yaw = yaw;
    character.update(dt, idle);
    character.applySit?.(0);
  }

  function draw() {
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.render(scene, camera);
    renderer.toneMapping = tm;
  }

  return { show, update, draw, get isOpen() { return open; }, get avatar() { return av; } };
}
