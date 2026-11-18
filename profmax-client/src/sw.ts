/// <reference lib="webworker" />

// The versioned HTML shell and JS/CSS install atomically in the same precache.
// Navigation always uses the active SW's shell; a retired HTML cache must never
// reference assets removed by an update. The browser checks registration for updates.

import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Нова версія перебирає керування одразу, а не чекає закриття всіх вкладок
self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
const manifest = self.__WB_MANIFEST;
precacheAndRoute(manifest);

// Dev SW has no production shell in its manifest: leave dev navigations to Vite.
const hasAppShell = manifest.some((entry) => {
  const url = typeof entry === 'string' ? entry : entry.url;
  return url === 'index.html' || url === '/index.html';
});
if (hasAppShell) {
  registerRoute(
    ({ request, url }) => request.mode === 'navigate' &&
      url.origin === self.location.origin &&
      url.pathname !== '/api' && !url.pathname.startsWith('/api/') &&
      !url.pathname.startsWith('/uploads/') &&
      !/\/[^/]*\.[^/]+$/.test(url.pathname) &&
      !url.pathname.startsWith('/__'),
    createHandlerBoundToURL('/index.html'),
  );
}

// API responses must never replay stale prices or private data.
self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    caches.delete('profmax-catalog'),
    caches.delete('profmax-pages'),
  ]));
});
registerRoute(
  ({ url }) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
  new NetworkOnly({ fetchOptions: { cache: 'no-store' } }),
);

// ─── Завантажені файли: незмінні, тому кеш надовго ────────────
registerRoute(
  ({ url, request }) => url.origin === self.location.origin &&
    url.pathname.startsWith('/uploads/') && request.destination === 'image',
  new CacheFirst({
    cacheName: 'profmax-uploads',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
);

// Window catalogue images are optional; never block app-shell installation on them.
registerRoute(
  ({ url, request }) => url.origin === self.location.origin &&
    url.pathname.startsWith('/windows/') && request.destination === 'image',
  new StaleWhileRevalidate({
    cacheName: 'profmax-window-images',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 }),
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
  let payload: PushPayload;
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
