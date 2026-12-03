import { defineConfig } from 'vite';

// Relative base and a fixed port keep this ready to be wrapped by Tauri later.
export default defineConfig({
  base: './',
  clearScreen: false,
  server: { port: 5420, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
