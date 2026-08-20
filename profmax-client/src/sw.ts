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

// ─── WEB PUSH ─────────────────────────────────────────────────
// Ці обробники працюють, навіть коли застосунок закритий — саме тому
// push і потрібен поруч із WebSocket.

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  /** Мітка групування; сповіщення з однаковою міткою заміщують одне одного. */
  tag?: string;
}

self.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  try {
    payload = event.data ? (event.data.json() as PushPayload) : {};
  } catch {
    // Якщо прилетів не JSON — показуємо як звичайний текст
    payload = { body: event.data?.text() };
  }

  const title = payload.title || 'ProfMax';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || '',
      icon: '/pwa-icon-192.png',
      badge: '/pwa-icon-192.png',
      // Мітку задає відправник. У межах ОДНІЄЇ мітки нове сповіщення
      // заміщує попереднє — так центр не завалюється десятком карток з
      // одного чату. Але заявка на замір має власну мітку: спільна з
      // чатом означала б, що нова заявка тихо стирає непрочитане
      // повідомлення, і навпаки.
      tag: payload.tag || 'profmax-chat',
      renotify: true,
      data: { url: payload.url || '/chat' },
    } as NotificationOptions),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data?.url as string) || '/chat';

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Якщо застосунок уже відкритий — переводимо фокус на нього
      // замість того, щоб плодити ще одну вкладку.
      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(targetUrl);
          return;
        }
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
