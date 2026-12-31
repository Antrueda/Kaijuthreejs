import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { buildId } from './server/build-id.mjs';
import { localRooms } from './server/local-rooms.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), localRooms()],
  define: { __BUILD_ID__: JSON.stringify(buildId(fileURLToPath(new URL('src', import.meta.url)))) },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: { allowedHosts: true },
  build: {
    chunkSizeWarningLimit: 520,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/examples/')) {
            return 'three-examples';
          }

          if (id.includes('/node_modules/three/')) {
            return 'three-vendor';
          }

          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) {
            return 'react-vendor';
          }
        },
      },
    },
  },
});
