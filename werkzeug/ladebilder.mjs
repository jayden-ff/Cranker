// Bilder der Maps für den Ladescreen: public/maps/<id>.webp, und klein für die Map-Auswahl: public/maps/klein/<id>.webp, aufgenommen von der Stelle, an der die Kamera im Menü anfängt.
// Nach einer neuen oder umgebauten Map: npx vite build && node werkzeug/ladebilder.mjs [id ...]
// Braucht einmalig `npm i --no-save playwright` und ffmpeg. Ohne Grafikkarte dauert eine Map etwa eine Minute.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(import.meta.dirname, '..'), PORT = Number(process.env.PORT ?? 4179), W = 1680, H = 720; mkdirSync(join(root, 'public/maps/klein'), { recursive: true });
const server = spawn(join(root, 'node_modules/.bin/vite'), ['preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true }), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (let i = 0; ; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch (e) { if (i > 160) throw e; await new Promise((r) => setTimeout(r, 250)); } }
  const page = await browser.newPage({ viewport: { width: W, height: H } }); page.setDefaultTimeout(400000); page.on('pageerror', (e) => console.error(String(e)));
  await page.goto(`http://localhost:${PORT}/?test&grafik=ultra`); await page.waitForFunction(() => window.cranker);
  // Die Schleife des Spiels anhalten, gezeichnet wird von hier aus. Klares Wetter, damit die Bilder immer gleich werden
  await page.evaluate(() => { const c = window.cranker; c.S.weather = 'map'; c.S.gfx.autoScale = false; window.requestAnimationFrame = () => 0; });
  const all = readdirSync(join(root, 'src/shared/maps')).map((f) => f.replace('.ts', '')).filter((f) => f !== 'index' && f !== 'builder'), ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
  for (const id of ids) {
    const t = Date.now(); await page.evaluate((id) => { const c = window.cranker; c.view.ready = false; c.backdrop(id); }, id);
    await page.waitForFunction((id) => window.cranker.view.ready && window.cranker.view.has(window.cranker.getMap(id), window.cranker.gfx()), id, { polling: 200 });
    // Dieselbe Kamera wie im Menü (main.ts, START). Zwölf Bilder, bis die weiche Kantenglättung steht
    const data = await page.evaluate(() => {
      const v = window.cranker.view, c = v.cam; v.gun.root.visible = false; c.fov = 58; c.updateProjectionMatrix(); c.position.set(Math.sin(0.6) * 27, 12.5, Math.cos(0.6) * 19); c.lookAt(0, 1.5, 0); c.rotateY(0.24);
      for (let i = 0; i < 12; i++) v.render(0.016); return v.canvas.toDataURL('image/png');
    });
    const png = join(tmpdir(), `cranker-${id}.png`); writeFileSync(png, Buffer.from(data.split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '74', '-compression_level', '6', join(root, 'public/maps', `${id}.webp`)]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=480:-2', '-c:v', 'libwebp', '-quality', '68', '-compression_level', '6', join(root, 'public/maps/klein', `${id}.webp`)]); rmSync(png);
    console.log(id, Math.round((Date.now() - t) / 1000) + ' s');
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch { /* lief schon nicht mehr */ } }
