import { defineConfig } from 'vite';
// caminhos relativos: o mesmo build serve no GitHub Pages (/fps56/) e em qualquer pasta
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1200 } });
