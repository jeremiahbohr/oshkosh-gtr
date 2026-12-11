import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples')) return 'vendor-three-extras';
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('/src/engine/')) return 'game-engine';
          if (id.includes('/src/audio/')) return 'game-audio';
          return undefined;
        },
      },
    },
  },
});
