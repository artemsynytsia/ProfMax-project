import { defineConfig, mergeConfig } from 'vite';
import baseConfig from './vite.config';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const localUploads = fileURLToPath(new URL('../profmax-server/uploads/', import.meta.url));

// API and sockets always target the isolated local backend, never production.
export default mergeConfig(baseConfig, defineConfig({
  define: { 'import.meta.env.VITE_LOCAL_TEST': JSON.stringify('true') },
  server: {
    host: '127.0.0.1', port: 5174, strictPort: true,
    watch: { usePolling: true, interval: 300 },
    proxy: {
      '/uploads/test-gorgania': { target: 'http://127.0.0.1:5001', changeOrigin: true },
      '/api': { target: 'http://127.0.0.1:5001', changeOrigin: true },
      '/socket.io': { target: 'http://127.0.0.1:5001', changeOrigin: true, ws: true },
      '/uploads': {
        target: 'http://127.0.0.1:5004', changeOrigin: true,
        bypass(req, res) {
          if (!['GET', 'HEAD'].includes(req.method || '')) { res.writeHead(403); res.end(); return false; }
          const file = path.resolve(localUploads, `.${decodeURIComponent((req.url || '').split('?')[0]).replace(/^\/uploads/, '')}`);
          if (file.startsWith(path.resolve(localUploads) + path.sep) && existsSync(file) && statSync(file).isFile()) {
            const type = { '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif' }[path.extname(file).toLowerCase()];
            res.setHeader('Content-Type', type || 'application/octet-stream');
            if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
            return false;
          }
        },
        configure(proxy) {
          proxy.on('proxyReq', (request) => { request.removeHeader('cookie'); request.removeHeader('authorization'); });
          proxy.on('proxyRes', (response) => { delete response.headers['set-cookie']; });
        },
      },
    },
  },
}));
