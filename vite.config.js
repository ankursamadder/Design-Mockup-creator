import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base './' keeps asset URLs valid in both Web static hosting and Tauri desktop builds
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    cors: true,
  },
  preview: {
    port: 4174,
    cors: true,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('/src/engine/')) {
            return 'stage-engine';
          }
        },
      },
    },
  },
  clearScreen: false,
});
