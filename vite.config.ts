import { defineConfig } from 'vite';

// base './' so the build works on GitHub Pages or any sub-folder.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
