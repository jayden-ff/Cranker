import { describe, expect, it } from 'vitest';
import { recommend, shelf, type Known } from '../src/client/modepick';
import { blank, merge, Profile } from '../src/client/profile';
import { isSolo, MODE_IDS, type ModeId } from '../src/shared/modes';

const known = (k: Partial<Known> = {}): Known => ({ place: 'local', rounds: 5, played: {}, online: {}, day: '2027-01-01', daily: true, ...k });
const all = (skip: ModeId[] = []) => Object.fromEntries(MODE_IDS.filter((m) => !skip.includes(m)).map((m, i) => [m, 1000 + i]));

describe('Vorschlag im Menü', () => {
  it('schickt Neue in einen einfachen Modus und sonst dahin, wo etwas los ist', () => {
    expect(recommend(known({ rounds: 0 })).mode).toBe('ffa'); expect(recommend(known({ rounds: 0, place: 'friends' })).mode).toBe('mix');
    expect(recommend(known({ rounds: 0, place: 'public', online: { krone: 2, eis: 5 } })).mode).toBe('eis'); expect(recommend(known({ place: 'local', daily: false })).mode).toBe('tag');
  });
  it('bietet mit anderen nie etwas an, das es nur allein gibt', () => {
    for (let d = 1; d < 60; d++) for (const place of ['friends', 'public'] as const) expect(isSolo(recommend(known({ place, day: `2027-02-${d}`, daily: false })).mode)).toBe(false);
  });
  it('zeigt erst Neues, dann was am längsten her ist', () => {
    expect(recommend(known({ played: all(['lava']) })).mode).toBe('lava'); expect(recommend(known({ played: { ...all(), zone: 3 } })).mode).toBe('zone');
  });
  it('hält die Liste kurz, ohne Doppelte und immer mit dem gewählten Modus', () => {
    const played = { ffa: 9, lauf: 8, story: 7, eis: 6 };
    for (const favs of [[], ['gungame'], MODE_IDS.slice(0, 12)] as ModeId[][]) for (const m of MODE_IDS) {
      const l = shelf(known({ played }), favs, m).map((r) => r.mode); expect(new Set(l).size).toBe(l.length); expect(l).toContain(m); expect(l.length).toBeGreaterThanOrEqual(4); expect(l.length).toBeLessThanOrEqual(8);
    }
    expect(shelf(known({ played, daily: false }), ['gungame'], 'ffa').map((r) => r.mode)).toEqual(['tag', 'gungame', 'ffa', 'lauf', 'story']);
  });
});

describe('Favoriten im Profil', () => {
  it('bleiben auf zwei Geräten gleich, auch nach dem Entfernen', () => {
    const base = { ...blank(), favs: ['ffa', 'eis'] as ModeId[], played: { ffa: 10 } }, a = { ...structuredClone(base), favs: ['eis', 'mix'] as ModeId[], played: { ffa: 30 } }, b = { ...structuredClone(base), favs: ['ffa', 'eis', 'zone'] as ModeId[], played: { ffa: 20, eis: 5 } };
    const m = merge(base, a, b); expect([...m.favs].sort()).toEqual(['eis', 'mix', 'zone']); expect(m.played).toEqual({ ffa: 30, eis: 5 });
  });
  it('werfen kaputte Einträge raus', () => {
    const p = new Profile({ read: () => JSON.stringify({ favs: ['eis', 'quatsch', 'eis', 3], played: { ffa: 5, quatsch: 9, eis: 'x' } }), write: () => {} }); expect(p.d.favs).toEqual(['eis']); expect(p.d.played).toEqual({ ffa: 5 });
    p.toggleFav('eis'); p.toggleFav('mix'); expect(p.d.favs).toEqual(['mix']); expect(new Profile({ read: () => '{"favs":{}}', write: () => {} }).d.favs).toEqual([]);
  });
});
