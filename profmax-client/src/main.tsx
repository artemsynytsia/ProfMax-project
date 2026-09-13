import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css";
import { applyTheme, readStoredPreference, resolveTheme, watchSystemTheme } from "./lib/theme";

// Одноразове прибирання кешів, які встиг створити попередній service
// worker: він прекешував index.html і після перезбірки віддавав стару
// сторінку. Новий SW (src/sw.ts) HTML не прекешує, тому досить почистити
// залишки — сам воркер знімати не треба, він оновиться через skipWaiting.
if ("caches" in window) {
  caches.keys().then((names) => {
    names
      .filter((name) => name.startsWith("workbox-precache"))
      .forEach((name) => caches.delete(name));
  });
}

// ── Тема з минулого разу — ДО першої відмальовки ──
//
// Обрану тему пише в localStorage сторінка профілю, а читають її всі
// через useTheme(), і читає він `document.documentElement.dataset.theme`.
// Ставила цей атрибут теж ТІЛЬКИ сторінка профілю — своїм ефектом при
// монтуванні. Тобто після перезавантаження будь-якої іншої сторінки
// застосунок ставав світлим, хоч у сховищі лежало «dark», і темна
// поверталася лише коли людина заходила в профіль.
//
// Тут, а не в React-ефекті: атрибут має стояти до першого кадру,
// інакше сторінка встигає блимнути світлим.
applyTheme(resolveTheme(readStoredPreference()));

// ── Нічний режим системи ──
//
// За умовчанням застосунок іде за телефоном, і йти за ним він має не
// лише на старті: людина перемикає темну тему о десятій вечора, не
// закриваючи вкладку. Слухач один на весь застосунок і живе стільки ж,
// скільки сторінка, тож відписуватися нема від чого.
//
// Явний вибір людини сильніший: поки в сховищі 'light' або 'dark',
// системні зміни ігноруємо.
watchSystemTheme((mode) => {
  if (readStoredPreference() !== "system") return;
  applyTheme(mode);
  // Тією ж подією, що й перемикач у профілі: useTheme() слухає саме її.
  window.dispatchEvent(new CustomEvent("themechange"));
});

// iOS Safari не застосовує :active до елементів, поки на сторінці немає
// жодного слухача дотиків. Без цього ефект натискання на кнопках
// (наприклад "Написати нам") на iPhone просто не спрацьовував би.
document.addEventListener("touchstart", () => {}, { passive: true });

// ── Ширина смуги прокрутки, доступна в CSS ──
//
// Потрібна блокам, які тягнуться «на всю ширину сторінки» й мусять
// збігтися краями зі звичайним елементом: 100vw смугу рахує, а коробка
// звичайного елемента — ні. Саме через це лінія під привітанням у
// панелі менеджера не сходилася з лінією під шапкою.
//
// Чому не суто CSS. Напрошується --scrollbar-width: calc(100vw - 100%)
// на html — і спершу так і було зроблено. Не працює: усередині var()
// відсотки резолвляться НЕ там, де змінну оголосили, а там, де нею
// скористалися. На сторінці шириною 1100px значення виходило 180px
// замість 15, і блок ставав вужчим за всіх замість того, щоб зрівнятися.
//
// Тому одне вимірювання в JS і абсолютна довжина у змінній.
const setScrollbarWidth = () => {
  const width = window.innerWidth - document.documentElement.clientWidth;
  document.documentElement.style.setProperty("--scrollbar-width", `${Math.max(0, width)}px`);
};
setScrollbarWidth();
window.addEventListener("resize", setScrollbarWidth);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// ── Прибрати заставку ──
//
// Два requestAnimationFrame поспіль, а не таймер: перший кадр лише
// ставить у чергу роботу React, і на ньому екран ще порожній. Гасити
// заставку треба після ДРУГОГО — коли застосунок уже намальовано.
//
// Прибираємо з дерева після переходу, а не одразу: інакше зникне
// разом із власним заниканням.

/**
 * Скільки заставка живе щонайменше.
 *
 * На швидкому з'єднанні застосунок готовий за якісь 200 мс, і заставка
 * встигала лише блимнути — це читалося не як завантаження, а як збій
 * відмальовки. Секунда з чвертю — саме та пауза, яку око встигає
 * прочитати як «застосунок відкривається», і яка ще не дратує.
 *
 * Відлік від ПОЧАТКУ завантаження сторінки, а не від цього рядка:
 * performance.now() рахує від переходу на сторінку, тож на повільному
 * з'єднанні, де бандл їхав довше, ніякої додаткової затримки не буде —
 * заставка зникне одразу, щойно застосунок намальовано.
 */
const MIN_BOOT_MS = 1200;

const boot = document.getElementById("boot");
if (boot) {
  let hidden = false;
  const hideBoot = () => {
    if (hidden) return;
    hidden = true;
    boot.classList.add("is-done");
    window.setTimeout(() => boot.remove(), 400);
  };
  const scheduleHide = () => {
    if (hidden) return;
    window.setTimeout(hideBoot, Math.max(0, MIN_BOOT_MS - performance.now()));
  };

  requestAnimationFrame(() => requestAnimationFrame(scheduleHide));

  /*
   * Страхувальний таймер.
   *
   * requestAnimationFrame у ФОНОВІЙ вкладці не виконується взагалі:
   * відкрив застосунок у сусідній вкладці й пішов — кадру немає, і
   * заставка лишається висіти, доки не повернешся. Таймери у фоні теж
   * пригальмовують, але виконуються, тож цей рубіж спрацює в будь-якому
   * разі. hideBoot ідемпотентний: хто прийде першим, той і сховає.
   */
  window.setTimeout(hideBoot, MIN_BOOT_MS + 900);
}
