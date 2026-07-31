import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        // Дозволяє керувати кольором через CSS (fill / stroke)
        icon: true, 
      },
    }),
  ],
});