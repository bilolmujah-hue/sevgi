// Yuklash ekrani: progress chizig'i va maslahatlar.

const TIPS = [
  "Sherigingizni o'yinga taklif qiling va shaharni birga kashf eting.",
  "Taksida ishlab pul toping, keyin birga uy sotib oling.",
  "Kechqurun Toshkent Siti neon chiroqlarda yanada chiroyli.",
  "Juftlik harakatlari faqat ikkingizning roziligingiz bilan bo'ladi.",
  "Telefon sekin ishlasa, sozlamalarda grafika rejimini \"Past\"ga o'tkazing.",
];

export function createLoadingScreen() {
  const root = document.getElementById('loading');
  const bar = document.getElementById('loading-bar');
  const tip = document.getElementById('loading-tip');

  let i = Math.floor(Math.random() * TIPS.length);
  tip.textContent = TIPS[i];
  const timer = setInterval(() => {
    i = (i + 1) % TIPS.length;
    tip.textContent = TIPS[i];
  }, 3500);

  return {
    /** 0..1 */
    progress(p) {
      bar.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`;
    },
    done() {
      bar.style.width = '100%';
      clearInterval(timer);
      root.classList.add('done');
      setTimeout(() => root.remove(), 700);
    },
    error(message) {
      clearInterval(timer);
      tip.textContent = message;
    },
  };
}
