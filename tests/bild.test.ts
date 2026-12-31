import { expect, test } from 'vitest';
import { cssOf, gradeOf } from '../src/client/render/bild';
import { atTime } from '../src/client/render/tageszeit';
import { cleanPic, DAYTIMES, PIC, PRESETS, STYLES, type Daytime, type Style } from '../src/client/settings';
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
