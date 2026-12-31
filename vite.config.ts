import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Schreibt eine Kennung des gemeinsamen Spielcodes in die Seite. Daran merkt ein offener Tab nach einem Update, ob er noch zum Server passt. */
const stand: Plugin = { name: 'stand', transformIndexHtml: () => {
  const dir = join(import.meta.dirname, 'src/shared'), h = createHash('sha256'); for (const f of (readdirSync(dir, { recursive: true }) as string[]).filter((n) => n.endsWith('.ts')).sort()) h.update(f).update(readFileSync(join(dir, f)));
  return [{ tag: 'meta', attrs: { name: 'stand', content: h.digest('hex').slice(0, 12) }, injectTo: 'head' }];
} };

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    plugins: single ? [viteSingleFile()] : [stand],
    build: { target: 'es2022', outDir: single ? 'dist-single' : 'dist', chunkSizeWarningLimit: 900, ...(single ? { assetsInlineLimit: 1e8 } : {}) },
    // Beim Entwickeln: `npx wrangler dev` daneben laufen lassen, dann geht auch Online
    server: { proxy: { '/api': 'http://localhost:8787', '/ws': { target: 'ws://localhost:8787', ws: true } } },
  };
});
