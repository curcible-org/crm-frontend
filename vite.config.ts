import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page calls /api on its own address, and this sends it on to the backend, so the sign-in cookie stays on one address.
export default defineConfig({
  plugins: [react()],
  // No files written into the code as data: a strict content security policy can then allow only our own address.
  build: { assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5190), strictPort: true, proxy: { '/api': { target: process.env.BACKEND_URL ?? 'http://127.0.0.1:8100', rewrite: (path) => path.replace(/^\/api/, '') } } },
});
