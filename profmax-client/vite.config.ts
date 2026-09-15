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
        // Стала тотожність застосунку. Без id Chrome бере за нього
        // start_url, і будь-яка майбутня зміна стартової адреси
        // рахується ВСТАНОВЛЕННЯМ ІНШОГО застосунку: на телефоні
        // з'являється друга іконка, а стара лишається жити зі своїм
        // service worker і своїми підписками на push.
        id: '/',
        name: 'ProfMax — вікна, двері, ролети',
        short_name: 'ProfMax',
        description: 'Замовлення вікон, дверей і ролет під ключ: замір, монтаж, підтримка.',
        lang: 'uk',
        dir: 'ltr',
        theme_color: '#3B4A3F',
        background_color: '#F9F7F4',
        display: 'standalone',
        // Явно, а не «як вийде». Якщо система не вміє standalone,
        // наступний прийнятний варіант має бути НАШИМ вибором, а не
        // browser із адресним рядком.
        display_override: ['standalone', 'minimal-ui'],
        // Телефон тримають вертикально; примусово нічого не крутимо,
        // але стартувати застосунок має саме так.
        orientation: 'portrait-primary',
        start_url: '/',
        // Явна межа застосунку. За умовчанням scope = тека start_url,
        // тобто те саме; але коли scope не вказано, деякі складання
        // Android беруть за нього повний start_url разом із запитом —
        // і перший же перехід трактується як вихід назовні, тобто
        // відкривається в браузері з адресним рядком.
        scope: '/',
        // ?v=2 у кожній адресі — не для браузера, а для ВСТАНОВЛЕНОГО
        // застосунку. Телефон і Chrome запам'ятовують іконку за адресою
        // файлу й за тією самою адресою її не перекачують: нова хатинка на
        // сервері лежала, а на екрані телефона лишалась стара. Змінили
        // малюнок — збільшіть номер тут і в index.html.
        icons: [
          // Chrome вважає застосунок встановлюваним лише коли є растрові
          // іконки 192 і 512 px — з одним SVG кнопка "Встановити" може не
          // з'явитися. PNG згенеровані з pwa-icon.svg, фон прозорий.
          { src: '/pwa-icon-192.png?v=2', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-icon-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // SVG лишається для екранів, які вміють масштабувати без втрат.
          { src: '/pwa-icon.svg?v=2', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          // maskable — окремим файлом: Android вирізає з іконки коло чи
          // «краплю» на свій смак, і будиночок на заокругленій плашці
          // обрізало б по краях. Тут фон на весь квадрат, а малюнок
          // усередині безпечної зони.
          { src: '/pwa-maskable-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});

