import { defineConfig, mergeConfig } from 'vite';
import baseConfig from './vite.config';

// Local UI preview: only public catalogue requests may reach production.
export default mergeConfig(baseConfig, defineConfig({
  define: { 'import.meta.env.VITE_GORGANIA_PILOT': JSON.stringify('true') },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: { usePolling: true, interval: 300 },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5004',
        changeOrigin: true,
        bypass(req, res) {
          const path = (req.url || '').split('?')[0];
          const allowed =
            (req.method === 'GET' && (path.startsWith('/api/products/') || path === '/api/showcase')) ||
            (req.method === 'POST' && path === '/api/products/search');
          if (!allowed) {
            res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Локальний перегляд: доступний лише публічний каталог.' }));
            return false;
          }
        },
        configure(proxy) {
          proxy.on('proxyReq', (request) => {
            request.removeHeader('cookie');
            request.removeHeader('authorization');
          });
          proxy.on('proxyRes', (response) => { delete response.headers['set-cookie']; });
        },
      },
      '/uploads': {
        target: 'http://127.0.0.1:5004',
        changeOrigin: true,
        bypass(req, res) {
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(403);
            res.end();
            return false;
          }
        },
        configure(proxy) {
          proxy.on('proxyReq', (request) => {
            request.removeHeader('cookie');
            request.removeHeader('authorization');
          });
          proxy.on('proxyRes', (response) => { delete response.headers['set-cookie']; });
        },
      },
    },
  },
}));
