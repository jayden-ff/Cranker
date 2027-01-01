import { backOf, BACKS, cleanLook, HEADS, headOf, OUTFITS, outfitOf, type Look } from '../shared/looks';
import { CHARMS, cleanKit, decoOf, DECOS, FINISHES, GOLD_SKIN, PARTS, partOf, SKINS, skinOf, SLOTS, TRACERS, withDeco, withPart, withSkin, type Need } from '../shared/kits';
import { getMap, isMap, MAP_IDS, type MapId } from '../shared/maps';
import { isMode, type ModeId } from '../shared/modes';
import { keyMode, lowWins } from '../shared/solo';
import { DUCKS, DUCKS_PER_MAP } from '../shared/secrets';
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
export const JOB_XP = 150, DUCK_XP = 60, NEST_XP = 200, PLACE_XP = 80;
const bits = (n: number) => { let k = 0; for (; n; n &= n - 1) k++; return k; };
export interface Data { xp: number; look: number; rounds: number; wins: number; kills: number; deaths: number; heads: number; streak: number; shots: number; hits: number; jobs: [number, number][]; next: number; /** weiteste Zombie-Welle */ wave: number; /** so oft die Zombie-Story geschafft */ story: number; taught: boolean; tricks: boolean; /** Abzeichen und wie oft */ badges: Record<string, number>; /** gefundene Enten pro Map, ein Bit je Ente */ ducks: Record<string, number>; /** entdeckte geheime Orte pro Map, ein Bit je Ort */ places: Record<string, number>; /** Abschüsse und Kopftreffer pro Waffe */ guns: Record<string, [number, number]>; /** Bestwert und beste Medaille (0 bis 3) der Modi für einen allein, Namen siehe bestKey */ best: Record<string, [number, number]>; /** gewählte Aufsätze und Skins pro Waffe, siehe kits.ts */ kits: Record<string, number>; /** Lieblingsmodi */ favs: ModeId[]; /** wann man einen Modus zuletzt gespielt hat, Sekunden seit 1970 */ played: Record<string, number> }

/** Wo der Fortschritt liegt: ohne Konto hier, mit Konto siehe account.ts */
export interface Disk { read(): string | null; write(json: string): void }
export const GUEST = 'cranker.profil';
export const guestDisk: Disk = { read: () => localStorage.getItem(GUEST), write: (s) => localStorage.setItem(GUEST, s) };
export const blank = (): Data => ({ xp: 0, look: 0, rounds: 0, wins: 0, kills: 0, deaths: 0, heads: 0, streak: 0, shots: 0, hits: 0, jobs: [[0, 0], [1, 0], [2, 0]], next: 3, wave: 0, story: 0, taught: false, tricks: false, badges: {}, ducks: {}, places: {}, guns: {}, best: {}, kits: {}, favs: [], played: {} });
export const MEDAL_XP = [0, 60, 120, 250];
const beats = (key: string, a: number, b: number) => (lowWins(keyMode(key)) ? a < b : a > b);
/** Name eines Bestwerts, wie ihn bestKey baut */
const KEY = /^(lauf:[a-z]+|ziele:\d+|duell|einleben|tag:\d{4}-\d\d-\d\d)$/;

/**
 * Rechnet zwei Stände zusammen, die beide von base ausgehen. Gezähltes wird addiert, Gefundenes vereint, Rekorde bleiben.
 * Was man sich ausgesucht hat, gewinnt der, der es geändert hat; haben es beide, dann mine oder theirs, je nach keep.
 */
export function merge(base: Partial<Data>, mine: Data, theirs: Partial<Data>, keep: 'mine' | 'theirs' = 'mine'): Data {
  const b = { ...blank(), ...base }, t = { ...blank(), ...theirs }, out = blank(), same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const add = (x = 0, m = 0, y = 0) => y + Math.max(0, m - x), keys = (...l: object[]) => new Set(l.flatMap((o) => Object.keys(o)));
  const mineWins = (x: unknown, m: unknown, y: unknown) => !same(x, m) && (same(x, y) || keep === 'mine');
  for (const k of ['xp', 'rounds', 'wins', 'kills', 'deaths', 'heads', 'shots', 'hits', 'story'] as const) out[k] = add(b[k], mine[k], t[k]);
  for (const k of ['streak', 'wave'] as const) out[k] = Math.max(mine[k], t[k]);
  for (const k of ['taught', 'tricks'] as const) out[k] = mine[k] || t[k];
  for (const k of keys(mine.badges, t.badges)) out.badges[k] = add(b.badges[k], mine.badges[k], t.badges[k]);
  for (const k of ['ducks', 'places'] as const) for (const m of keys(mine[k], t[k])) out[k][m] = (mine[k][m] ?? 0) | (t[k][m] ?? 0);
  for (const k of keys(mine.guns, t.guns)) out.guns[k] = [0, 1].map((i) => add(b.guns[k]?.[i], mine.guns[k]?.[i], t.guns[k]?.[i])) as [number, number];
  for (const k of keys(mine.best, t.best)) { const x = mine.best[k], y = t.best[k]; out.best[k] = x && y ? [beats(k, x[0], y[0]) ? x[0] : y[0], Math.max(x[1], y[1])] : [...(x ?? y)!]; }
  for (const k of keys(mine.kits, t.kits)) { const v = mineWins(b.kits[k], mine.kits[k], t.kits[k]) ? mine.kits[k] : t.kits[k]; if (v) out.kits[k] = v; }
  const changed = (m: ModeId) => mine.favs.includes(m) !== b.favs.includes(m); out.favs = [...new Set([...t.favs, ...mine.favs])].filter((m) => (changed(m) ? mine : t).favs.includes(m));
  for (const k of keys(mine.played, t.played)) out.played[k] = Math.max(mine.played[k] ?? 0, t.played[k] ?? 0);
  out.look = mineWins(b.look, mine.look, t.look) ? mine.look : t.look;
  const jobs = mineWins([b.jobs, b.next], [mine.jobs, mine.next], [t.jobs, t.next]) ? mine : t; out.jobs = structuredClone(jobs.jobs); out.next = jobs.next;
  return out;
}

/** Die Säure des Zombies gehört keinem Spieler */
const ACID = 26;
/** Abzeichen, die früher anders hießen */
const RENAMED: Record<string, string> = { Kettenreaktion: 'Fünferpack', 'Läuft wie geölt': '5er-Serie', Heißgelaufen: '10er-Serie', 'Nicht zu bremsen': '15er-Serie', 'Reif fürs Museum': '20er-Serie', 'Erster Schrott': 'Erster Abschuss', Retourkutsche: 'Rache', 'Sand im Getriebe': 'Serie beendet', 'Letzte Drehung': 'Knapp überlebt', Handarbeit: 'Nahkampf' };
/** So viel Erfahrung braucht man insgesamt für ein Level. */
export const xpFor = (level: number) => 75 * (level - 1) * (level + 2);
export const levelOf = (xp: number) => { let l = 1; while (xp >= xpFor(l + 1)) l++; return l; };

/** Fortschritt des Spielers. Ohne Konto bleibt er im Browser. */
export class Profile {
  d: Data = blank();
  /** Es gibt etwas Neues zu sichern */ onSave: () => void = () => {};
  onJob: (text: string) => void = () => {}; onLevel: (level: number, fresh: string[]) => void = () => {}; onGun: (w: number, fresh: string[]) => void = () => {};
  constructor(private disk: Disk = guestDisk) { this.use(disk); }
  /** Anderer Speicherort, zum Beispiel nach dem Anmelden */
  use(disk: Disk) { this.disk = disk; let raw: Partial<Data> = {}; try { raw = JSON.parse(disk.read() ?? '{}') ?? {}; } catch { /* neu anfangen */ } this.put(raw); }
  /** Übernimmt einen Stand und wirft alles raus, was nicht stimmen kann */
  put(raw: Partial<Data>) {
    this.d = blank();
    try {
      raw = structuredClone(raw);
      for (const k of Object.keys(this.d) as (keyof Data)[]) if (typeof raw[k] === typeof this.d[k] && raw[k] !== null) (this.d[k] as unknown) = raw[k];
      if (!Array.isArray(this.d.jobs) || this.d.jobs.length !== 3 || this.d.jobs.some((j) => !Array.isArray(j) || !JOBS[j[0]])) this.d.jobs = [[0, 0], [1, 0], [2, 0]];
      for (const [k, n] of Object.entries(this.d.badges)) if (!Number.isInteger(n) || n < 1) delete this.d.badges[k]; else if (RENAMED[k]) { delete this.d.badges[k]; this.d.badges[RENAMED[k]] = (this.d.badges[RENAMED[k]] ?? 0) + n; }
      for (const [k, n] of Object.entries(this.d.ducks)) if (!isMap(k) || !Number.isInteger(n) || n < 1 || n >= 1 << DUCKS_PER_MAP) delete this.d.ducks[k];
      for (const [k, n] of Object.entries(this.d.places)) if (!isMap(k) || !Number.isInteger(n) || n < 1 || n >= 1 << (getMap(k).places?.length ?? 0)) delete this.d.places[k];
      for (const [k, v] of Object.entries(this.d.guns)) if (!WEAPONS[Number(k)] || !Array.isArray(v) || v.length !== 2 || !v.every((n) => Number.isFinite(n) && n >= 0)) delete this.d.guns[k];
      for (const [k, v] of Object.entries(this.d.best)) if (!KEY.test(k) || !Array.isArray(v) || v.length !== 2 || !(v[0] >= 0) || ![0, 1, 2, 3].includes(v[1])) delete this.d.best[k];
      for (const [k, v] of Object.entries(this.d.kits)) { const w = WEAPONS[Number(k)], c = w ? this.owned(w.id, cleanKit(w, v)) : 0; if (c) this.d.kits[k] = c; else delete this.d.kits[k]; }
      this.d.favs = Array.isArray(this.d.favs) ? [...new Set(this.d.favs.filter(isMode))] : [];
      for (const [k, n] of Object.entries(this.d.played)) if (!isMode(k) || !(n > 0)) delete this.d.played[k];
      this.d.look = cleanLook(this.d.look); if (!(this.d.xp >= 0)) this.d.xp = 0;
      if (![HEADS[headOf(this.d.look)], BACKS[backOf(this.d.look)], OUTFITS[outfitOf(this.d.look)]].every((l) => this.has(l))) this.d.look = 0;
    } catch { /* neu anfangen */ }
  }
  get level() { return levelOf(this.d.xp); }
  has(l: Look) { return this.level >= l.level && this.ducks() >= (l.ducks ?? 0); }
  /** Gefundene Enten, auf einer Map oder insgesamt */
  ducks(map?: MapId) { return map ? bits(this.d.ducks[map] ?? 0) : Object.values(this.d.ducks).reduce((a, n) => a + bits(n), 0); }
  static get allDucks() { return MAP_IDS.reduce((a, m) => a + DUCKS[m].length, 0); }
  hasDuck(map: MapId, i: number) { return ((this.d.ducks[map] ?? 0) >> i & 1) === 1; }
  /** Ente gefunden: gibt zurück, was dazu gesagt wird */
  duck(map: MapId, i: number): { text: string; xp: number } {
    this.d.ducks[map] = (this.d.ducks[map] ?? 0) | 1 << i; const n = this.ducks(map), of = DUCKS[map].length, all = this.ducks(), fresh = BACKS.find((l) => l.ducks === all), xp = DUCK_XP + (n === of ? NEST_XP : 0); this.add(xp); this.save();
    return { xp, text: fresh ? `${all} Enten gefunden. Neu im Profil: ${fresh.name}` : n === of ? `Alle ${of} Enten gefunden: ${getMap(map).name}` : `Goldene Ente gefunden, ${n} von ${of}` };
  }
  /** Entdeckte geheime Orte, auf einer Map oder insgesamt */
  places(map?: MapId) { return map ? bits(this.d.places[map] ?? 0) : Object.values(this.d.places).reduce((a, n) => a + bits(n), 0); }
  static get allPlaces() { return MAP_IDS.reduce((a, m) => a + (getMap(m).places?.length ?? 0), 0); }
  hasPlace(map: MapId, i: number) { return ((this.d.places[map] ?? 0) >> i & 1) === 1; }
  place(map: MapId, i: number): { text: string; xp: number } {
    this.d.places[map] = (this.d.places[map] ?? 0) | 1 << i; const l = getMap(map).places!; this.add(PLACE_XP); this.save();
    return { xp: PLACE_XP, text: `Geheimer Ort entdeckt: ${l[i].name} (${this.places(map)} von ${l.length})` };
  }
  /** 0..1 bis zum nächsten Level */
  get part() { const l = this.level; return (this.d.xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l)); }
  get jobs() { return this.d.jobs.map(([i, n]) => ({ text: JOBS[i].text, n, of: JOBS[i].n })); }
  save() { try { this.disk.write(JSON.stringify(this.d)); } catch { /* privater Modus */ } this.onSave(); }
  add(xp: number) {
    const was = this.level; this.d.xp += xp; const now = this.level;
    if (now > was) this.onLevel(now, [...[...HEADS, ...OUTFITS, ...BACKS].filter((l) => l.level > was && l.level <= now).map((l) => l.name), ...([['Skin', SKINS], ['Oberfläche', FINISHES], ['Anhänger', CHARMS], ['Leuchtspur', TRACERS]] as const).flatMap(([k, l]) => l.filter((s) => s.level && s.level > was && s.level <= now).map((s) => `${k} ${s.name}`))]);
  }

  // ---- Modi ----
  isFav(m: ModeId) { return this.d.favs.includes(m); }
  toggleFav(m: ModeId) { this.d.favs = this.isFav(m) ? this.d.favs.filter((f) => f !== m) : [...this.d.favs, m]; this.save(); }
  playing(m: ModeId) { this.d.played[m] = Math.floor(Date.now() / 1000); this.save(); }

  // ---- Allein ----
  /** Ergebnis eintragen. xp gibt es nur für Medaillen, die man hier noch nicht hatte */
  result(key: string, value: number, medal: number): { record: boolean; old: number | null; xp: number } {
    const was = this.d.best[key], record = !was || beats(key, value, was[0]); let xp = 0; for (let i = (was?.[1] ?? 0) + 1; i <= medal; i++) xp += MEDAL_XP[i];
    this.d.best[key] = [record ? value : was![0], Math.max(medal, was?.[1] ?? 0)];
    // Von den Tagesaufgaben zählt nur die neueste, sonst wird die Liste endlos
    if (key.startsWith('tag:')) for (const k of Object.keys(this.d.best)) if (k.startsWith('tag:') && k < key) delete this.d.best[k];
    return { record, old: was?.[0] ?? null, xp };
  }
  /** Wie oft man welche Medaille hat, [Bronze, Silber, Gold] */
  get medals() { const n = [0, 0, 0]; for (const [k, [, m]] of Object.entries(this.d.best)) if (m && !k.startsWith('tag:')) n[m - 1]++; return n; }

  // ---- Arsenal ----
  /** Abschüsse und Kopftreffer mit einer Waffe */
  gun(w: number): [number, number] { return this.d.guns[w] ?? [0, 0]; }
  /** Waffen, mit denen man Gold geschafft hat */
  get golds() { return Object.values(this.d.guns).filter((g) => g[0] >= SKINS[GOLD_SKIN].kills!).length; }
  earned(w: number, s: Need) { const [k, h] = this.gun(w); return this.level >= (s.level ?? 0) && k >= (s.kills ?? 0) && h >= (s.heads ?? 0) && this.ducks() >= (s.ducks ?? 0) && this.golds >= (s.golds ?? 0) && this.d.wins >= (s.wins ?? 0) && this.d.kills >= (s.total ?? 0); }
  hasPart(w: number, slot: number, i: number) { return i === 0 || this.gun(w)[0] >= PARTS[slot][i - 1].kills; }
  /** Nur was schon freigeschaltet ist */
  owned(w: number, kit: number) { if (!this.earned(w, SKINS[skinOf(kit)])) kit = withSkin(kit, 0); for (const d of DECOS) if (!this.earned(w, d.list[decoOf(kit, d.field)])) kit = withDeco(kit, d.field, 0); SLOTS.forEach((_, s) => { if (!this.hasPart(w, s, partOf(kit, s))) kit = withPart(kit, s, 0); }); return kit; }
  kit(w: number) { return this.d.kits[w] ?? 0; }
  setKit(w: number, kit: number) { const k = this.owned(w, cleanKit(WEAPONS[w], kit)); if (k) this.d.kits[w] = k; else delete this.d.kits[w]; this.save(); }
  get kits() { return WEAPONS.map((w) => this.kit(w.id)); }
  /** Abschuss mit einer Waffe. part = so viel zählt er, Zombies zählen weniger */
  gunKill(w: number, head: boolean, part = 1) {
    if (!WEAPONS[w] || w === ACID) return;
    const [k, h] = this.gun(w), n = k + part, m = h + (head ? part : 0), was = this.golds; this.d.guns[w] = [n, m];
    const hit = (goal: number | undefined, a: number, b: number) => !!goal && a < goal && b >= goal, fresh = PARTS.flat().filter((p) => p.fits(WEAPONS[w]) && hit(p.kills, k, n)).map((p) => p.name);
    for (const s of SKINS) if (hit(s.kills, k, n) || hit(s.heads, h, m)) fresh.push(`Skin ${s.name}`); else if (hit(s.golds, was, this.golds)) fresh.push(`Skin ${s.name} für alle Waffen`);
    for (const [k, l] of [['Anhänger', CHARMS], ['Leuchtspur', TRACERS]] as const) for (const s of l) if (hit(s.golds, was, this.golds)) fresh.push(`${k} ${s.name}`);
    if (fresh.length) this.onGun(w, fresh);
  }
  /** Was es mit dieser Waffe als Nächstes gibt */
  next(w: number): { name: string; at: number; from: number } | null {
    const k = this.gun(w)[0], l = [...PARTS.flat().filter((p) => p.fits(WEAPONS[w])).map((p) => ({ name: p.name, at: p.kills })), ...SKINS.filter((s) => s.kills).map((s) => ({ name: `Skin ${s.name}`, at: s.kills! }))].sort((a, b) => a.at - b.at), i = l.findIndex((p) => p.at > k);
    return i < 0 ? null : { ...l[i], from: l[i - 1]?.at ?? 0 };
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
