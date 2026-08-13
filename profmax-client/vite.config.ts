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
      // Власний service worker (src/sw.ts) замість згенерованого:
      // generateSW обов'язково прекешує index.html, через що після
      // перезбірки віддавалася стара сторінка. А ще лише у власному SW
      // можна тримати обробники web push.
      
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      // PWA працює і в dev — застосунок можна встановити й перевірити
      // одразу, без окремої прод-збірки.
      devOptions: { enabled: true, type: 'module' },
      includeAssets: ['favicon.svg'],
      injectManifest: {
        // HTML у прекеш НЕ потрапляє — сторінки віддає NetworkFirst
        // у src/sw.ts, тому застаріла версія не може "застрягнути".
        globPatterns: ['**/*.{js,css,svg,png,woff,woff2}'],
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

