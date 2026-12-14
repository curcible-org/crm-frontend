import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page calls /api on its own address, and this sends it on to the backend.
// There is no login yet, so the app is only reachable from this computer.
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': { target: process.env.BACKEND_URL ?? 'http://127.0.0.1:8000', rewrite: (path) => path.replace(/^\/api/, '') } } },
});
