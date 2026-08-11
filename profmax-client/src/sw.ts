/// <reference lib="webworker" />

// ============================================================
//  sw.ts — власний service worker застосунку
//
//  Чому власний, а не згенерований (generateSW):
//  1. generateSW обов'язково прекешує index.html. Після перезбірки
//     браузер отримував стару сторінку з посиланнями на вже видалені
//     JS-файли — застосунок "не бачив" сервер. Тут HTML беремо з мережі
//     першим (NetworkFirst), тому застрягнути на старій версії неможливо.
//  2. Web push вимагає власних обробників 'push' і 'notificationclick' —
//     їх можна додати лише у власний SW (місце для них внизу файлу).
// ============================================================

import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Нова версія перебирає керування одразу, а не чекає закриття всіх вкладок
self.skipWaiting();
clientsClaim();

// Прекеш статики (JS/CSS/іконки). HTML сюди не входить — див. globPatterns
// у vite.config.ts. Старі версії кешів прибираються самі.
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// ─── Сторінки: спершу мережа ──────────────────────────────────
// Онлайн — завжди свіжий HTML. Офлайн — остання збережена сторінка,
// завдяки чому застосунок все одно відкривається як додаток.
registerRoute(
  ({ request }) => request.mode === 'navigate',
  new NetworkFirst({
    cacheName: 'profmax-pages',
    networkTimeoutSeconds: 3,
    plugins: [new CacheableResponsePlugin({ statuses: [200] })],
  }),
);

// ─── Каталог і ціни: з кешу одразу, свіже у фоні ──────────────
// Авторизацію і чат навмисно не кешуємо: показати стару сесію або
// застарілу переписку гірше, ніж трохи почекати.
registerRoute(
  ({ url }) => /\/api\/(products|prices)/.test(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'profmax-catalog',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 }),
    ],
  }),
);

// ─── Завантажені файли: незмінні, тому кеш надовго ────────────
registerRoute(
  ({ url }) => url.pathname.startsWith('/uploads/'),
  new CacheFirst({
    cacheName: 'profmax-uploads',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
);

// ─── МІСЦЕ ДЛЯ WEB PUSH ───────────────────────────────────────
// Коли додаватимемо пуш-сповіщення, обробники стануть сюди:
//
// self.addEventListener('push', (event) => { ... showNotification ... });
// self.addEventListener('notificationclick', (event) => { ... openWindow ... });
//
// Для цього потрібні VAPID-ключі на бекенді та підписка через
// registration.pushManager.subscribe() на клієнті.
