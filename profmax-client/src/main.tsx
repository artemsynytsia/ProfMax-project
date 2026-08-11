import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css";

// Прибираємо service worker, який міг залишитися з попередніх запусків dev.
// Він кешує index.html, тож після перезбірки віддає стару сторінку з
// посиланнями на вже видалені JS-файли — і застосунок "не бачить" сервер.
// У проді SW потрібен (офлайн, встановлення PWA), тому чистимо лише в dev.
if (import.meta.env.DEV && "serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((registration) => registration.unregister());
  });
  if ("caches" in window) {
    caches.keys().then((names) => {
      names.filter((name) => name.startsWith("workbox-")).forEach((name) => caches.delete(name));
    });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);