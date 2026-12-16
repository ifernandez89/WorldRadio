import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'bundle-font-licenses',
    generateBundle() {
      for (const font of ['syne', 'dm-sans', 'jetbrains-mono']) {
        this.emitFile({
          type: 'asset',
          fileName: `licenses/${font}.txt`,
          source: readFileSync(`node_modules/@fontsource-variable/${font}/LICENSE`),
        });
      }
    },
  }],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: {
          hls: ['hls.js'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
