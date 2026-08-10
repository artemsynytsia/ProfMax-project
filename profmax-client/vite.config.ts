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
      // Дає перевірити встановлення застосунку одразу в "npm run dev",
      // а не лише в проді після build.
      devOptions: { enabled: true },
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'ProfMax — вікна, двері, ролети',
        short_name: 'ProfMax',
        description: 'Замовлення вікон, дверей і ролет під ключ: замір, монтаж, підтримка.',
        theme_color: '#3B4A3F',
        background_color: '#F9F7F4',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            // Повний логотип (з текстом) — не квадратний глиф, тому
            // "maskable" тут не підходить: ОС обріже його в коло/сквіркл
            // так, що текст піде за межі. Лишаємо тільки "any".
            src: '/pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
});