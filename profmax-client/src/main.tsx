import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css";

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

// iOS Safari не застосовує :active до елементів, поки на сторінці немає
// жодного слухача дотиків. Без цього ефект натискання на кнопках
// (наприклад "Написати нам") на iPhone просто не спрацьовував би.
document.addEventListener("touchstart", () => {}, { passive: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);