import { expect, test } from 'vitest';
import { cssOf, gradeOf, moodOf } from '../src/client/render/bild';
import { atTime } from '../src/client/render/tageszeit';
import { atWeather, SPELL, weatherOf } from '../src/client/render/wetterlage';
import { floorLevel } from '../src/client/render/spiegel';
import { f, shiny } from '../src/client/render/realism';
import { pixels } from '../src/client/render/surfaces';
import { cleanPic, DAYTIMES, PIC, PRESETS, STYLES, WEATHERS, type Daytime, type Style, type Weather } from '../src/client/settings';
import { getMap, MAP_IDS } from '../src/shared/maps';

test('Kaputte gespeicherte Bildwerte fallen auf normal zurück', () => {
  for (const bad of [null, undefined, 5, 'x', [], { bright: 'hell', sat: NaN, style: 'toString', dof: 1 }]) expect(cleanPic(bad)).toEqual(PIC);
  expect(cleanPic({ ...PIC, style: 'comic', bright: 1.3 })).toEqual({ ...PIC, style: 'comic', bright: 1.3 });
});

test('Farbstile: ohne Änderung kostet das Bild auf niedrigen Stufen nichts, alle Werte bleiben brauchbar', () => {
  expect(cssOf(PIC)).toEqual({ filter: '', tint: '' });
  for (const style of Object.keys(STYLES) as Style[]) for (const warm of [-1, 0, 1]) {
    const g = gradeOf({ ...PIC, style, warm }, true); expect(g.exp).toBeGreaterThan(0.5); expect(g.con).toBeGreaterThan(0.3);
    for (const v of [...g.sh, ...g.hi, ...g.lift, g.sat, g.curve, g.ink]) expect(Number.isFinite(v) && v >= 0).toBe(true);
    expect(cssOf({ ...PIC, style, warm }).filter).not.toContain('NaN');
  }
});

test('Tageszeit ändert nur das Aussehen, nie die Map', () => {
  for (const id of MAP_IDS) for (const time of Object.keys(DAYTIMES) as Daytime[]) {
    const m = getMap(id), t = atTime(m, time); expect(t.solids).toBe(m.solids); expect(t.spawns).toBe(m.spawns); expect(t.look.sun[1]).toBeGreaterThan(0); expect(t.look.sunPower + t.look.ambientPower).toBeGreaterThan(2.5);
    if (time === 'map' || m.look.planet) expect(t).toBe(m);
  }
});

test('Jede Stufe kennt jede Einstellung', () => { const k = Object.keys(PRESETS.ultra).sort(); for (const p of Object.values(PRESETS)) expect(Object.keys(p).sort()).toEqual(k); });

test('Wetter ändert nur das Aussehen, und niemand verschwindet darin', () => {
  for (const id of MAP_IDS) for (const time of Object.keys(DAYTIMES) as Daytime[]) for (const w of Object.keys(WEATHERS) as Weather[]) {
    const m = getMap(id), day = atTime(m, time), { def, air } = atWeather(day, weatherOf(m, w, 0)), l = def.look;
    expect(def.solids).toBe(m.solids); expect(def.spawns).toBe(m.spawns); expect(l.sunPower + l.ambientPower).toBeGreaterThan(2.3);
    // Auf 28 m, der üblichen Kampfentfernung, liegt noch kein Nebel auf den Figuren, und auf 60 m sind sie noch gut zu sehen
    expect(l.fogNear).toBeGreaterThanOrEqual(28); expect((60 - l.fogNear) / (l.fogFar - l.fogNear)).toBeLessThan(0.45);
    for (const v of Object.values(air)) expect(v >= 0 && v <= 1).toBe(true);
    const g = moodOf(id, air); for (const v of [...g.sh, ...g.hi, g.sat, g.con]) expect(v > 0.7 && v < 1.35).toBe(true);
  }
});

test('Wechselndes Wetter: alle im Raum sehen zur selben Zeit dasselbe, und es wechselt wirklich', () => {
  const m = getMap('hafen'), t = 1_800_000_000_000 - (1_800_000_000_000 % SPELL); expect(weatherOf(m, 'wechsel', t)).toBe(weatherOf(m, 'wechsel', t + SPELL - 1));
  expect(new Set(Array.from({ length: 8 }, (_, i) => weatherOf(m, 'wechsel', t + i * SPELL))).size).toBeGreaterThan(2); expect(weatherOf(getMap('raumstation'), 'regen', t)).toBe('klar');
});

test('Bodenspiegel: auf jeder Map mit nassem oder glattem Boden gibt es bei Regen eine Höhe dafür', () => {
  for (const id of MAP_IDS) { const { def } = atWeather(getMap(id), weatherOf(getMap(id), 'regen', 0)), y = floorLevel(def, (k) => shiny(k, def.look.wet?.[k as 'beton'] ?? 0, def.look.clean)); if (y !== null) expect(Math.abs(y)).toBeLessThan(6); }
  expect(floorLevel(getMap('marktplatz'), (k) => k === 'pflaster')).toBe(0);
});

test('Oberflächen: Lichtmangel in den Fugen und Metall liegen in gültigen Werten', () => {
  const p = pixels('blech', 64, true).ro!; let cav = 255, metal = 0; for (let i = 0; i < p.length; i += 4) { cav = Math.min(cav, p[i]); metal = Math.max(metal, p[i + 3]); } expect(cav).toBeGreaterThan(60); expect(cav).toBeLessThan(250); expect(metal).toBeGreaterThan(50);
});

test('Shader-Zahlen: negative Höhen ergeben gültigen Code', () => { expect(`y-${f(-0.3)}`).toBe('y-(-0.3000)'); expect(`y-${f(0.3)}`).toBe('y-0.3000'); });
