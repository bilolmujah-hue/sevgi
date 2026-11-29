// Yagona kiritish holati: telefon (joystik + barmoq bilan kamera) va klaviatura/sichqoncha.
//
// Ekranning chap yarmi: suzuvchi joystik (barmoq qo'yilgan joyda paydo bo'ladi).
// O'ng yarmi: kamerani aylantirish. Tugmalar (sakrash va h.k.) o'z hodisalarini o'zi beradi.

import { createJoystickView } from '../ui/joystick.js';

const RUN_THRESHOLD = 0.85; // joystik shu darajadan ko'p surilsa: yugurish

export function createInput(canvas) {
  const state = {
    move: { x: 0, y: 0 }, // -1..1, y>0 = oldinga
    run: false,
    jump: false, // bir kadrlik
    look: { dx: 0, dy: 0 }, // shu kadrdagi kamera surilishi (piksel)
    lookActive: false, // barmoq/sichqoncha kamerani aylantiryaptimi
    usingTouch: false,
    handbrake: false, // bosib turiladi (Space yoki tugma)
    horn: false, // bosib turiladi (H yoki tugma)
  };
  const hold = { handbrake: false, horn: false }; // ekrandagi tugmalardan

  const keys = new Set();
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const look = { id: null, lx: 0, ly: 0 };
  const view = createJoystickView();
  const RADIUS = 56;

  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') state.jump = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType !== 'mouse';
    state.usingTouch = touch;
    if (touch && e.clientX < innerWidth * 0.5 && joy.id === null) {
      joy.id = e.pointerId;
      joy.ox = e.clientX;
      joy.oy = e.clientY;
      joy.x = joy.y = 0;
      view.show(joy.ox, joy.oy);
    } else if (look.id === null) {
      look.id = e.pointerId;
      look.lx = e.clientX;
      look.ly = e.clientY;
      state.lookActive = true;
    } else return;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.ox;
      let dy = e.clientY - joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS) {
        dx *= RADIUS / d;
        dy *= RADIUS / d;
      }
      joy.x = dx / RADIUS;
      joy.y = -dy / RADIUS;
      view.move(dx, dy);
    } else if (e.pointerId === look.id) {
      state.look.dx += e.clientX - look.lx;
      state.look.dy += e.clientY - look.ly;
      look.lx = e.clientX;
      look.ly = e.clientY;
    }
  });

  const release = (e) => {
    if (e.pointerId === joy.id) {
      joy.id = null;
      joy.x = joy.y = 0;
      view.hide();
    } else if (e.pointerId === look.id) {
      look.id = null;
      state.lookActive = false;
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  /** Har kadr boshida chaqiriladi: klaviatura + joystikni birlashtiradi */
  function poll() {
    let x = joy.x;
    let y = joy.y;
    let run = Math.hypot(x, y) > RUN_THRESHOLD;
    const k = (...c) => c.some((code) => keys.has(code));
    if (k('KeyW', 'ArrowUp')) y = 1;
    if (k('KeyS', 'ArrowDown')) y = -1;
    if (k('KeyA', 'ArrowLeft')) x = -1;
    if (k('KeyD', 'ArrowRight')) x = 1;
    if (keys.size) {
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      run = run || k('ShiftLeft', 'ShiftRight');
    }
    state.move.x = x;
    state.move.y = y;
    state.run = run;
    state.handbrake = hold.handbrake || keys.has('Space');
    state.horn = hold.horn || keys.has('KeyH');
    return state;
  }

  /** Kadr oxirida: bir martalik qiymatlarni tozalash */
  function endFrame() {
    state.jump = false;
    state.look.dx = 0;
    state.look.dy = 0;
  }

  return {
    state,
    poll,
    endFrame,
    pressJump: () => (state.jump = true),
    setHold: (name, v) => (hold[name] = v),
    isDown: (code) => keys.has(code),
  };
}
