import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page calls /api on its own address, and this sends it on to the backend, so the sign-in cookie stays on one address.
const proxy = { '/api': { target: process.env.BACKEND_URL ?? 'http://127.0.0.1:8100', rewrite: (path: string) => path.replace(/^\/api/, '') } };
// The policy the pages are made for: everything comes from our own address. The real web server should send the same.
const policy = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export default defineConfig({
  plugins: [react()],
  build: { assetsInlineLimit: 0 }, // no files written into the code as data
  server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5190), strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5191), strictPort: true, proxy, headers: { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } },
});
