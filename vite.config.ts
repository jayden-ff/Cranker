import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    plugins: single ? [viteSingleFile()] : [],
    build: { target: 'es2022', outDir: single ? 'dist-single' : 'dist', chunkSizeWarningLimit: 900, ...(single ? { assetsInlineLimit: 1e8 } : {}) },
    // Beim Entwickeln: `npx wrangler dev` daneben laufen lassen, dann geht auch Online
    server: { proxy: { '/api': 'http://localhost:8787', '/ws': { target: 'ws://localhost:8787', ws: true } } },
  };
});
