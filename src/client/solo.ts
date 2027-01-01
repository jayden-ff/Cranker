import type { GameEvent, PlayerInfo, RemoteState } from '../shared/protocol';
import { clockText, FOES, lowWins, MEDALS, medalOf, valueText, type SoloState } from '../shared/solo';
import type { ModeId } from '../shared/modes';
import { KNIFE, WEAPONS } from '../shared/weapons';
import { lerp, wrapAngle } from '../shared/math';
import type { Hud } from './hud';
import type { Sound } from './audio';

/** Was bis zur nächsten Medaille fehlt */
function goal(mode: ModeId, s: SoloState, now: number) {
  const have = medalOf(mode, now, s.marks);
  if (lowWins(mode)) return have ? `${MEDALS[have]} bis ${limit(mode, s.marks[have - 1])}` : 'Zu langsam für eine Medaille';
  return have < 3 ? `${MEDALS[have + 1]} ab ${s.marks[have]}` : 'Gold geschafft';
}
const limit = (m: ModeId, v: number) => (lowWins(m) ? clockText(v, 1).slice(0, -2) : String(v));
/** Alle drei Grenzen in einer Zeile */
export const marksText = (m: ModeId, s: SoloState) => [1, 2, 3].map((i) => `${MEDALS[i]} ${lowWins(m) ? 'bis' : 'ab'} ${limit(m, s.marks[i - 1])}`).join(', ');

export const soloTime = (s: SoloState, since: number) => s.t + (s.run ? Math.min(1.1, since) : 0);
/** Große Zahl oben in der Mitte. null = die normale Uhr */
export function soloClock(mode: ModeId, s: SoloState, since: number): string | null {
  return mode === 'lauf' ? clockText(s.value ?? soloTime(s, since), 1) : mode === 'duell' ? `${s.n} von ${s.of}` : mode === 'einleben' ? String(s.n) : null;
}
/** Zeile unter der Uhr */
export function soloLine(mode: ModeId, s: SoloState, since: number): string {
  const day = s.twist ? `${s.twist}. ` : '';
  if (s.value !== undefined) return valueText(mode, s.value);
  if (mode === 'lauf') return s.run ? `Punkt ${s.n + 1} von ${s.of}, ${goal(mode, s, soloTime(s, since))}` : `${day}Die Zeit läuft, sobald du losläufst`;
  if (mode === 'ziele') return `${day}${s.n} Punkte${s.combo > 1 ? `, Serie ${s.combo}` : ''}, ${goal(mode, s, s.n)}`;
  if (mode === 'duell') return `${day}Gegen ${s.foe}, ${s.lives === 1 ? 'letztes Leben' : `noch ${s.lives} Leben`}`;
  return `${day}${goal(mode, s, s.n)}`;
}
/** Ansagen. true = war eine davon */
export function soloNews(e: Extract<GameEvent, { e: 'mode' }>, s: SoloState | undefined, key: string, hud: Hud, sound: Sound): boolean {
  if (e.k === 'point') { hud.note(`Punkt ${e.n}${s ? ` von ${s.of}` : ''}, ${key} startet neu`, 1.1); sound.stage(); }
  else if (e.k === 'again') { hud.note('Von vorn', 1); sound.release(); }
  else if (e.k === 'foe') { const f = FOES[e.n]; if (f) hud.note(`Gegner ${e.n + 1} von ${FOES.length}: ${f.name}, ${WEAPONS[f.w].name}`, 3); sound.horn(e.n === FOES.length - 1); }
  else if (e.k === 'life') { hud.note(e.n === 1 ? 'Nur noch ein Leben' : `Noch ${e.n} Leben`, 2.4); sound.bell(); }
  else if (e.k === 'more') { hud.note(`Jetzt sind es ${e.n} Gegner`, 2); sound.horn(false); }
  else return false;
  return true;
}

const HZ = 10, STORE = 'cranker.laeufe', ID = 254;
/** Der eigene beste Lauf läuft beim Zeitlauf als Figur mit. Liegt nur in diesem Browser. */
export class Ghost {
  private rec: number[] = []; private best: number[] = [];
  /** Karteikarte für die Figurendarstellung */
  readonly card: PlayerInfo = { id: ID, name: 'Dein bester Lauf', team: -1, bot: true, kills: 0, deaths: 0, score: 0, color: 0xffffff, carry: 0 };
  constructor(private key: string) { const l = Ghost.all()[key]; if (Array.isArray(l) && l.length % 4 === 0 && l.every(Number.isFinite)) this.best = l; }
  private static all(): Record<string, number[]> { try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}; } catch { return {}; } }
  /** Jedes Bild aufrufen; schreibt zehnmal pro Sekunde mit */
  note(t: number, on: boolean, x: number, y: number, z: number, yaw: number) {
    if (!on) { this.rec = []; return; } while (this.rec.length / 4 <= t * HZ && this.rec.length < 40000) this.rec.push(...[x, y, z, yaw].map((v) => Math.round(v * 100) / 100));
  }
  save() {
    if (!this.rec.length) return; const l = Ghost.all(); this.best = l[this.key] = this.rec; this.rec = [];
    // Von alten Tagesaufgaben braucht man den Lauf nicht mehr
    for (const k of Object.keys(l)) if (k.startsWith('tag:') && k !== this.key) delete l[k]; try { localStorage.setItem(STORE, JSON.stringify(l)); } catch { /* voll oder privat */ }
  }
  /** Wo der beste Lauf zur Zeit t war. Ganz nah verschwindet er, sonst nimmt er die Sicht */
  at(t: number, x: number, z: number): RemoteState | null {
    const b = this.best, n = b.length / 4, f = t * HZ, i = Math.min(n - 1, Math.floor(f)); if (n < 2 || f > n + 10) return null;
    const j = Math.min(n - 1, i + 1), k = Math.min(1, f - i), v = (o: number) => lerp(b[i * 4 + o], b[j * 4 + o], k), px = v(0), pz = v(2); if (Math.hypot(px - x, pz - z) < 1.6) return null;
    const up = Math.abs(b[j * 4 + 1] - b[i * 4 + 1]) > 0.25;
    return { id: ID, x: px, y: v(1), z: pz, yaw: b[i * 4 + 3] + wrapAngle(b[j * 4 + 3] - b[i * 4 + 3]) * k, pitch: 0, grounded: !up, crouched: false, sliding: false, alive: true, aim: false, shield: false, hot: false, cold: false, weapon: KNIFE, kit: 0, hp: 100, lean: 0 };
  }
}
