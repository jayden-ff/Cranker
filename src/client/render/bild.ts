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
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Stil und Regler zu fertigen Werten für den Shader */
export function gradeOf(p: Pic, film: boolean) {
  const l = LOOKS[p.style], w = clamp(p.warm, -1, 1), warm = [1 + w * 0.12, 1, 1 - w * 0.18], base = film ? [[0.9, 1, 1.1], [1.05, 1, 0.93]] : [[1, 1, 1], [1, 1, 1]];
  const tint = (b: number[], s = [1, 1, 1]) => b.map((v, i) => v * s[i] * warm[i]);
  return { exp: p.bright * (l.exp ?? 1), con: clamp(p.contrast * (l.con ?? 1), 0.3, 2.5), sat: p.sat * (l.sat ?? 1), sh: tint(base[0], l.sh), hi: tint(base[1], l.hi), lift: l.lift ?? [0, 0, 0], curve: Math.max(0, (film ? 0.3 : 0) + (l.curve ?? 0)), ink: l.ink ?? 0, steps: l.steps ?? 0 };
}

/** Niedrige Stufen haben keine Nachbearbeitung: dort macht der Browser dasselbe grob über CSS. Ohne Änderung bleibt alles leer und kostet nichts. */
export function cssOf(p: Pic): { filter: string; tint: string } {
  const l = LOOKS[p.style], n = (v: number) => v.toFixed(2), f: string[] = [], b = p.bright * (l.exp ?? 1), c = p.contrast * (l.con ?? 1), s = p.sat * (l.sat ?? 1), [r, , u] = l.hi ?? [1, 1, 1], w = clamp(p.warm * 0.16 + (r - u) * 0.5, -0.3, 0.3);
  if (Math.abs(b - 1) > 0.01) f.push(`brightness(${n(Math.sqrt(b))})`); if (Math.abs(c - 1) > 0.01) f.push(`contrast(${n(c)})`); if (Math.abs(s - 1) > 0.01) f.push(`saturate(${n(s)})`);
  return { filter: f.join(' '), tint: Math.abs(w) < 0.01 ? '' : w > 0 ? `rgba(255,150,30,${n(w * 0.7)})` : `rgba(40,130,255,${n(-w * 0.7)})` };
}
