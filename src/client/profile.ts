import { backOf, BACKS, cleanLook, HEADS, headOf, OUTFITS, outfitOf } from '../shared/looks';
import { WEAPONS } from '../shared/weapons';

/** Was im Spiel passiert und für Aufträge zählt */
export type Deed = 'kill' | 'head' | 'air' | 'slide' | 'far' | 'multi' | 'dash' | 'round' | 'win' | `w${number}`;
interface Job { deed: Deed; n: number; text: string }
const gun = (id: number, n: number): Job => ({ deed: `w${id}`, n, text: `${n} Abschüsse mit ${WEAPONS[id].name}` });
const JOBS: Job[] = [
  { deed: 'kill', n: 15, text: '15 Gegner ausschalten' }, { deed: 'dash', n: 25, text: '25-mal dashen' }, { deed: 'round', n: 2, text: '2 Runden zu Ende spielen' },
  { deed: 'head', n: 8, text: '8 Abschüsse per Kopftreffer' }, gun(1, 10), { deed: 'slide', n: 4, text: '4 Abschüsse beim Rutschen' }, gun(3, 10), { deed: 'air', n: 6, text: '6 Abschüsse in der Luft' },
  { deed: 'win', n: 1, text: 'Eine Runde gewinnen' }, gun(2, 8), { deed: 'multi', n: 5, text: '5 Mehrfach-Abschüsse' }, gun(4, 10), { deed: 'far', n: 5, text: '5 Abschüsse ab 35 Metern' }, gun(5, 8), { deed: 'kill', n: 40, text: '40 Gegner ausschalten' }, gun(0, 20),
];
export const JOB_XP = 150;
interface Data { xp: number; look: number; rounds: number; wins: number; kills: number; deaths: number; heads: number; streak: number; shots: number; hits: number; jobs: [number, number][]; next: number; /** weiteste Zombie-Welle */ wave: number; taught: boolean; tricks: boolean; /** Abzeichen und wie oft */ badges: Record<string, number> }

const KEY = 'cranker.profil';
/** Abzeichen, die früher anders hießen */
const RENAMED: Record<string, string> = { Kettenreaktion: 'Fünferpack', 'Läuft wie geölt': '5er-Serie', Heißgelaufen: '10er-Serie', 'Nicht zu bremsen': '15er-Serie', 'Reif fürs Museum': '20er-Serie', 'Erster Schrott': 'Erster Abschuss', Retourkutsche: 'Rache', 'Sand im Getriebe': 'Serie beendet', 'Letzte Drehung': 'Knapp überlebt', Handarbeit: 'Nahkampf' };
/** So viel Erfahrung braucht man insgesamt für ein Level. */
export const xpFor = (level: number) => 75 * (level - 1) * (level + 2);
export const levelOf = (xp: number) => { let l = 1; while (xp >= xpFor(l + 1)) l++; return l; };

/** Fortschritt des Spielers. Bleibt im Browser, kostet also weder Server noch Datenbank. */
export class Profile {
  d: Data = { xp: 0, look: 0, rounds: 0, wins: 0, kills: 0, deaths: 0, heads: 0, streak: 0, shots: 0, hits: 0, jobs: [[0, 0], [1, 0], [2, 0]], next: 3, wave: 0, taught: false, tricks: false, badges: {} };
  onJob: (text: string) => void = () => {}; onLevel: (level: number, fresh: string[]) => void = () => {};
  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Data>;
      for (const k of Object.keys(this.d) as (keyof Data)[]) if (typeof raw[k] === typeof this.d[k] && raw[k] !== null) (this.d[k] as unknown) = raw[k];
      if (!Array.isArray(this.d.jobs) || this.d.jobs.length !== 3 || this.d.jobs.some((j) => !Array.isArray(j) || !JOBS[j[0]])) this.d.jobs = [[0, 0], [1, 0], [2, 0]];
      for (const [k, n] of Object.entries(this.d.badges)) if (!Number.isInteger(n) || n < 1) delete this.d.badges[k]; else if (RENAMED[k]) { delete this.d.badges[k]; this.d.badges[RENAMED[k]] = (this.d.badges[RENAMED[k]] ?? 0) + n; }
      this.d.look = cleanLook(this.d.look); if (!(this.d.xp >= 0)) this.d.xp = 0;
      if (HEADS[headOf(this.d.look)].level > this.level || BACKS[backOf(this.d.look)].level > this.level || OUTFITS[outfitOf(this.d.look)].level > this.level) this.d.look = 0;
    } catch { /* neu anfangen */ }
  }
  get level() { return levelOf(this.d.xp); }
  /** 0..1 bis zum nächsten Level */
  get part() { const l = this.level; return (this.d.xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l)); }
  get jobs() { return this.d.jobs.map(([i, n]) => ({ text: JOBS[i].text, n, of: JOBS[i].n })); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* privater Modus */ } }
  add(xp: number) {
    const was = this.level; this.d.xp += xp; const now = this.level;
    if (now > was) this.onLevel(now, [...HEADS, ...OUTFITS, ...BACKS].filter((l) => l.level > was && l.level <= now).map((l) => l.name));
  }
  badge(name: string) { this.d.badges[name] = (this.d.badges[name] ?? 0) + 1; }
  deed(d: Deed) {
    for (const j of this.d.jobs) {
      const job = JOBS[j[0]]; if (job.deed !== d || ++j[1] < job.n) continue;
      const taken = this.d.jobs.map((q) => q[0]); do this.d.next = (this.d.next + 1) % JOBS.length; while (taken.includes(this.d.next));
      j[0] = this.d.next; j[1] = 0; this.onJob(job.text); this.add(JOB_XP);
    }
  }
}
