import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = Number(process.env.HOLOTOPO_API_PORT || 8896);
const hudPort = Number(process.env.HOLOTOPO_HUD_PORT || 4176);

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: hudPort,
    strictPort: false,
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
      '/v1': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
      '^/guide-offline$': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4176,
    strictPort: true,
    proxy: {},
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
