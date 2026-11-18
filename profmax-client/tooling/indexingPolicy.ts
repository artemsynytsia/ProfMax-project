import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

export const LOCAL_ROBOTS = 'User-agent: *\nDisallow: /\n';
export const PUBLIC_ROBOTS = `User-agent: *
Allow: /
Disallow: /manager
Disallow: /worker
Disallow: /cart
Disallow: /chat
Disallow: /profile
Disallow: /login
Disallow: /catalog-new
Disallow: /api/

Sitemap: https://profmax.in.ua/sitemap.xml
`;

export function isRelease(target: string, command: string, mode: string): boolean {
  if (!['local', 'test', 'preview', 'production'].includes(target)) {
    throw new Error('Set PROFMAX_BUILD_TARGET to local, test, preview or production.');
  }
  if (target === 'production' && command === 'build' && mode !== 'production') {
    throw new Error('Production indexing requires --mode production.');
  }
  return target === 'production' && command === 'build' && mode === 'production';
}

export function robotsMeta(html: string, release: boolean): string {
  // One policy tag, including when a template already contains a robots directive.
  const clean = html.replace(/<meta\s+[^>]*name\s*=\s*["']robots["'][^>]*>\s*/gi, '');
  return clean.replace(/<head\b[^>]*>/i, (head) =>
    `${head}\n    <meta name="robots" content="${release ? 'index, follow' : 'noindex, nofollow'}" />`);
}

/** Explicit release builds are public; dev and all preview servers stay private. */
export function indexingPolicy(target = process.env.PROFMAX_BUILD_TARGET ?? 'local'): Plugin {
  let config: ResolvedConfig;
  let release = false;
  const protect = (preview: boolean) => (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/robots.txt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(LOCAL_ROBOTS);
      return;
    }
    // Even a public release artifact must be safe when served by `vite preview`.
    // Cover index.html fetches used by SW installation as well as SPA deep links.
    if (preview && ['GET', 'HEAD'].includes(req.method ?? 'GET') &&
        !pathname.startsWith('/api') && !pathname.startsWith('/uploads/') &&
        (pathname === '/index.html' || (!/\/[^/]*\.[^/]+$/.test(pathname) &&
          (req.headers.accept ?? '').includes('text/html')))) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(req.method === 'HEAD' ? undefined : robotsMeta(readFileSync(resolve(config.root, config.build.outDir, 'index.html'), 'utf8'), false));
      return;
    }
    next();
  };
  return {
    name: 'profmax-indexing-policy',
    configResolved(resolved) {
      config = resolved;
      release = isRelease(target, resolved.command, resolved.mode);
      if (release && resolved.define?.['import.meta.env.VITE_LOCAL_TEST'] === '"true"') {
        throw new Error('A local-test configuration cannot create a public release.');
      }
    },
    transformIndexHtml: { order: 'post', handler: (html) => robotsMeta(html, release) },
    writeBundle() {
      // Run after Vite copies public/, so that its safe local fallback never leaks
      // into an explicitly selected production artifact (or vice versa).
      writeFileSync(resolve(config.root, config.build.outDir, 'robots.txt'), release ? PUBLIC_ROBOTS : LOCAL_ROBOTS);
    },
    configureServer(server) { server.middlewares.use(protect(false)); },
    configurePreviewServer(server) { server.middlewares.use(protect(true)); },
  };
}
