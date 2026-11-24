import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Lang nghe 127.0.0.1: Firebase khong gui SMS khi trang mo bang "localhost", phai mo http://127.0.0.1:5173
    host: '127.0.0.1',
    // Goi /api/... se duoc chuyen tiep sang backend -> khong lo loi CORS khi dev
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
