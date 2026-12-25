// Kirish: Telegram skripti kerak bo'lsa (index.html hal qiladi) avval o'sha kutiladi, keyin o'yin yuklanadi.
import { createLoadingScreen } from './ui/loading.js';

const kutish = createLoadingScreen();
window.__yuklash = kutish;
kutish.progress(0.04);
Promise.resolve(window.__tg).catch(() => {}).then(() => import('./main.js')).catch((e) => {
  console.error(e);
  kutish.error("O'yin fayllari yuklanmadi. Internetni tekshirib, sahifani yangilang.");
});
