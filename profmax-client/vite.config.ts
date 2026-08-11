import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        // Дозволяє керувати кольором через CSS (fill / stroke)
        icon: true,
      },
    }),
    VitePWA({
      registerType: 'autoUpdate',
      // В dev service worker ВИКЛЮЧЕНИЙ навмисно: він кешує index.html,
      // і після кількох перезбірок віддає стару сторінку зі посиланнями на
      // вже неактуальні JS-файли — застосунок тоді "не бачить" сервер.
      // Встановлення PWA перевіряємо на "npm run build && npm run preview".
      devOptions: { enabled: false },
      includeAssets: ['favicon.svg'],
      workbox: {
        // Нова версія SW перебирає керування одразу, а не чекає, поки
        // користувач закриє всі вкладки — інакше він сидить на старій.
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Каталог і ціни — це те, що можна показати з кешу одразу, а
            // свіжі дані підтягнути у фоні. Логін/чат сюди НЕ входять
            // навмисно: показати з кешу чужу сесію або застарілу
            // переписку гірше, ніж трохи почекати.
            urlPattern: /\/api\/(products|prices)/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'profmax-catalog',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Аватарки й фото товарів — незмінні файли з унікальними
            // іменами, тому кеш надовго і без перевірок мережі.
            urlPattern: /\/uploads\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'profmax-uploads',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      manifest: {
        name: 'ProfMax — вікна, двері, ролети',
        short_name: 'ProfMax',
        description: 'Замовлення вікон, дверей і ролет під ключ: замір, монтаж, підтримка.',
        theme_color: '#3B4A3F',
        background_color: '#F9F7F4',
        display: 'standalone',
        start_url: '/',
        icons: [
          // Chrome вважає застосунок встановлюваним лише коли є растрові
          // іконки 192 і 512 px — з одним SVG кнопка "Встановити" може не
          // з'явитися. PNG згенеровані з pwa-icon.svg, фон прозорий.
          { src: '/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // SVG лишається для екранів, які вміють масштабувати без втрат.
          { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
});