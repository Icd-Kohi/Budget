import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A relative base keeps every asset reachable from GitHub Pages project URLs
// (https://user.github.io/repository/) as well as from a local preview.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 8080, strictPort: true },
  preview: { host: '127.0.0.1', port: 8080, strictPort: true },
});
