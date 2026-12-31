import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

// The page calls /api on its own address, and this sends it on to the backend, so the sign-in cookie stays on one address.
const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:8100';
const proxy = { '/api': { target: backend, rewrite: (path: string) => path.replace(/^\/api/, '') } };
// The policy the pages are made for: everything comes from our own address. The real web server should send the same.
const rest = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors", policy = `${rest} 'none'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com`; // the captcha

/** The public form lives at /f/<id>. Only the websites that the studio listed may show it in a frame. */
const publicForm = (): Plugin => {
  const serve = (page: (url: string) => Promise<string>) => async (q: IncomingMessage, r: ServerResponse, next: () => void) => {
    const id = /^\/f\/([\w-]+)\/?(\?.*)?$/.exec(q.url ?? '')?.[1]; if (!id) return next();
    const sites: string[] = await fetch(`${backend}/public/forms/${id}/frame`).then((x) => (x.ok ? x.json() : {})).then((x) => x.sites ?? [], () => []);
    const allowed = sites.filter((x) => /^https?:\/\/[\w.-]+(:\d+)?$/.test(x));
    r.setHeader('Content-Type', 'text/html'); r.setHeader('Cache-Control', 'no-cache'); r.setHeader('X-Robots-Tag', 'noindex'); r.setHeader('Referrer-Policy', 'no-referrer');
    r.setHeader('Content-Security-Policy', process.env.NODE_ENV === 'production' ? `${rest} ${allowed.join(' ') || "'none'"}` : `frame-ancestors ${allowed.join(' ') || "'none'"}`);
    r.end(await page(q.url!));
  };
  return {
    name: 'public-form',
    configureServer(s) { s.middlewares.use(serve(async (url) => s.transformIndexHtml(url, await readFile(new URL('form.html', import.meta.url), 'utf8')))); },
    configurePreviewServer(s) { s.middlewares.use(serve(() => readFile(`${s.config.build.outDir.startsWith('/') ? '' : `${s.config.root}/`}${s.config.build.outDir}/form.html`, 'utf8'))); },
  };
};
export default defineConfig({
  plugins: [react(), publicForm()],
  build: { assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'form.html', '404.html'] } }, // no files written into the code as data
  server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5190), strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5191), strictPort: true, proxy, headers: { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } },
});
