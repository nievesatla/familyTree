import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /<repo-name>/. Override with VITE_BASE
// if you use a custom domain (set it to "/").
export default defineConfig({
  base: process.env.VITE_BASE ?? '/familytree/',
  plugins: [react()],
});
