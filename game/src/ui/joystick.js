// Suzuvchi joystikning ko'rinishi (faqat vizual, mantiq core/input.js da).

export function createJoystickView() {
  const base = document.createElement('div');
  base.className = 'joy-base';
  const knob = document.createElement('div');
  knob.className = 'joy-knob';
  base.appendChild(knob);
  document.body.appendChild(base);

  return {
    show(x, y) {
      base.style.transform = `translate(${x}px, ${y}px)`;
      knob.style.transform = '';
      base.classList.add('on');
    },
    move(dx, dy) {
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    },
    hide() {
      base.classList.remove('on');
    },
  };
}
