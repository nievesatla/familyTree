import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative asset paths, so the build works wherever it is served: GitHub
// Pages under /familyTree/ (paths there are case-sensitive), a custom
// domain at /, or the dev server. Routes use the URL hash, so no server
// rewrites are needed either. Set VITE_BASE to force an absolute base.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
});
