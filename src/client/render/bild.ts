import type { Pic, Style } from '../settings';

/** Was ein Farbstil am Bild ändert. sh und hi färben Schatten und Lichter, lift hebt das Schwarz an, ink zeichnet Umrisse */
interface Look { sat?: number; con?: number; exp?: number; sh?: number[]; hi?: number[]; lift?: number[]; curve?: number; ink?: number; steps?: number }
const LOOKS: Record<Style, Look> = {
  normal: {},
  kraeftig: { sat: 1.38, con: 1.08, exp: 1.04 },
  warm: { sat: 1.12, exp: 1.05, sh: [1, 0.97, 0.95], hi: [1.09, 1, 0.84] },
  kalt: { sat: 0.86, con: 1.04, sh: [0.82, 0.98, 1.24], hi: [0.92, 1, 1.12] },
  retro: { sat: 0.72, con: 0.92, sh: [0.92, 1.04, 1.02], hi: [1.1, 1, 0.8], lift: [0.03, 0.022, 0.03] },
  duester: { sat: 0.62, con: 1.2, exp: 0.94, sh: [0.86, 1, 1.02], hi: [1.04, 1, 0.92] },
  neon: { sat: 1.45, con: 1.12, sh: [0.95, 0.8, 1.6], hi: [1.12, 0.94, 1.08] },
  comic: { sat: 1.3, con: 1.02, exp: 1.12, ink: 0.92, steps: 6, curve: -0.3 },
  grau: { sat: 0, con: 1.12 },
};
/** Farbstimmung einer Map: Schatten und Lichter getönt, dazu Sättigung und Kontrast */
export interface Mood { sh: number[]; hi: number[]; sat: number; con: number }
export const NEUTRAL: Mood = { sh: [1, 1, 1], hi: [1, 1, 1], sat: 1, con: 1 };
const MOODS: Record<string, Mood> = {
  marktplatz: { sh: [0.93, 0.99, 1.1], hi: [1.02, 1, 0.97], sat: 1.04, con: 1.05 },
  hafen: { sh: [0.88, 1.02, 1.1], hi: [1.04, 1, 0.94], sat: 1.05, con: 1.06 },
  freizeitpark: { sh: [0.98, 0.88, 1.2], hi: [1.06, 0.98, 1.02], sat: 1.14, con: 1.06 },
  dschungel: { sh: [0.9, 1.05, 0.98], hi: [1.06, 1.03, 0.86], sat: 1.05, con: 1.07 },
  canyon: { sh: [0.96, 0.92, 1.14], hi: [1.1, 0.99, 0.84], sat: 1.06, con: 1.06 },
  raumstation: { sh: [0.88, 0.98, 1.16], hi: [0.99, 1.01, 1.04], sat: 0.98, con: 1.1 },
  freibad: { sh: [0.92, 1.02, 1.08], hi: [1.05, 1.01, 0.93], sat: 1.1, con: 1.03 },
  daecher: { sh: [0.98, 0.9, 1.18], hi: [1.1, 0.98, 0.88], sat: 1.08, con: 1.06 },
  winterdorf: { sh: [0.88, 0.98, 1.16], hi: [1.06, 1, 0.94], sat: 1.02, con: 1.05 },
  bahnhof: { sh: [0.84, 0.98, 1.2], hi: [1.1, 1, 0.84], sat: 1.06, con: 1.08 },
  burg: { sh: [0.94, 1, 1.05], hi: [1.06, 1.01, 0.89], sat: 1.04, con: 1.06 },
  insel: { sh: [0.9, 1.02, 1.1], hi: [1.06, 1.01, 0.9], sat: 1.1, con: 1.04 },
  bergwerk: { sh: [0.92, 0.95, 1.1], hi: [1.12, 0.99, 0.82], sat: 1, con: 1.1 },
};
/** Trübes Wetter nimmt Farbe und Wärme heraus, ein Sandsturm legt Ocker darüber */
export function moodOf(map: string, air: { cover: number; rain: number; dust: number; storm: number }): Mood {
  const m = MOODS[map] ?? NEUTRAL, k = Math.max(0, air.cover - 0.55) / 0.45 * (air.dust ? 0 : 1), d = air.dust, f = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  return { sh: f(f(m.sh, [0.9, 1, 1.1], k * 0.6), [1.02, 0.96, 0.9], d * 0.6), hi: f(f(m.hi, [0.97, 1.01, 1.04], k * 0.7), [1.12, 1, 0.8], d * 0.6), sat: m.sat * (1 - k * 0.12 - air.storm * 0.06), con: m.con * (1 + air.rain * 0.02) };
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Stil und Regler zu fertigen Werten für den Shader */
export function gradeOf(p: Pic, film: boolean, m: Mood = NEUTRAL) {
  const l = LOOKS[p.style], w = clamp(p.warm, -1, 1), warm = [1 + w * 0.12, 1, 1 - w * 0.18], base = film ? [[0.9, 1, 1.1], [1.05, 1, 0.93]] : [[1, 1, 1], [1, 1, 1]];
  const tint = (b: number[], s = [1, 1, 1]) => b.map((v, i) => v * s[i] * warm[i]), both = (a: number[], b = [1, 1, 1]) => a.map((v, i) => v * b[i]);
  return { exp: p.bright * (l.exp ?? 1), con: clamp(p.contrast * (l.con ?? 1) * m.con, 0.3, 2.5), sat: p.sat * (l.sat ?? 1) * m.sat, sh: tint(base[0], both(m.sh, l.sh)), hi: tint(base[1], both(m.hi, l.hi)), lift: l.lift ?? [0, 0, 0], curve: Math.max(0, (film ? 0.3 : 0) + (l.curve ?? 0)), ink: l.ink ?? 0, steps: l.steps ?? 0 };
}

/** Niedrige Stufen haben keine Nachbearbeitung: dort macht der Browser dasselbe grob über CSS. Ohne Änderung bleibt alles leer und kostet nichts. */
export function cssOf(p: Pic): { filter: string; tint: string } {
  const l = LOOKS[p.style], n = (v: number) => v.toFixed(2), f: string[] = [], b = p.bright * (l.exp ?? 1), c = p.contrast * (l.con ?? 1), s = p.sat * (l.sat ?? 1), [r, , u] = l.hi ?? [1, 1, 1], w = clamp(p.warm * 0.16 + (r - u) * 0.5, -0.3, 0.3);
  if (Math.abs(b - 1) > 0.01) f.push(`brightness(${n(Math.sqrt(b))})`); if (Math.abs(c - 1) > 0.01) f.push(`contrast(${n(c)})`); if (Math.abs(s - 1) > 0.01) f.push(`saturate(${n(s)})`);
  return { filter: f.join(' '), tint: Math.abs(w) < 0.01 ? '' : w > 0 ? `rgba(255,150,30,${n(w * 0.7)})` : `rgba(40,130,255,${n(-w * 0.7)})` };
}
