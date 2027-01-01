import { isSolo, MODES, MODE_IDS, type ModeId } from '../shared/modes';

/** Was das Menü über den Spieler weiß, um ihm etwas vorzuschlagen */
export interface Known { place: 'friends' | 'public' | 'local'; /** beendete Runden */ rounds: number; /** zuletzt gespielt, Sekunden seit 1970 */ played: Record<string, number>; /** wie viele Leute gerade wo spielen */ online: Record<string, number>; /** heute, JJJJ-MM-TT */ day: string; /** Tagesaufgabe schon versucht */ daily: boolean }
export interface Row { mode: ModeId; /** warum das hier steht */ tag: string }

const last = (k: Known, m: ModeId) => k.played[m] ?? 0;
/** Zuletzt gespielte Modi, der neueste zuerst */
export const recent = (played: Record<string, number>) => MODE_IDS.filter((m) => played[m]).sort((a, b) => played[b] - played[a]);

/** Ein Vorschlag, der zu dem passt, mit wem man spielt. Er bleibt den ganzen Tag gleich, solange man ihn nicht spielt. */
export function recommend(k: Known): Row {
  if (k.place === 'public') { const [m] = MODE_IDS.filter((o) => !isSolo(o) && k.online[o] > 0).sort((a, b) => k.online[b] - k.online[a]); if (m) return { mode: m, tag: 'Empfohlen: hier ist gerade was los' }; }
  if (!k.rounds && !recent(k.played).length) return k.place === 'friends' ? { mode: 'mix', tag: 'Empfohlen: gut für den Anfang mit Freunden' } : { mode: 'ffa', tag: 'Empfohlen: guter Einstieg' };
  if (k.place === 'local' && !k.daily) return { mode: 'tag', tag: 'Empfohlen: heute noch offen' };
  const all = MODE_IDS.filter((m) => m !== 'tag' && (k.place === 'local' || !isSolo(m))), fresh = all.filter((m) => !last(k, m));
  if (!fresh.length) return { mode: all.sort((a, b) => last(k, a) - last(k, b))[0], tag: 'Empfohlen: lange nicht gespielt' };
  let h = 0; for (const c of k.day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { mode: fresh[h % fresh.length], tag: 'Empfohlen: probier mal' };
}

/** Für den Anfang, solange es noch keine Favoriten und nichts zuletzt Gespieltes gibt */
const START: ModeId[] = ['ffa', 'mix', 'gungame', 'zombies'];
export const SHELF = 6;
/** Die kurze Liste auf der Startseite: Vorschlag, Favoriten, zuletzt Gespieltes. Der gewählte Modus steht immer mit drin. */
export function shelf(k: Known, favs: ModeId[], chosen: ModeId): Row[] {
  const out: Row[] = [recommend(k)], add = (mode: ModeId, tag: string, max: number) => { if (out.length < max && !out.some((r) => r.mode === mode)) out.push({ mode, tag }); };
  for (const m of favs) add(m, '', 8);
  for (const m of recent(k.played).slice(0, 3)) add(m, '', Math.max(SHELF, out.length));
  for (const m of START) add(m, '', 4);
  if (!out.some((r) => r.mode === chosen)) { if (out.length >= SHELF) out.pop(); out.splice(1, 0, { mode: chosen, tag: '' }); }
  return out;
}
/** Ein kurzer Satz pro Modus für die Liste aller Modi. Die ganze Regel steht auf der Startseite und beim Laden */
export const SHORT: Record<ModeId, string> = {
  ffa: 'Alle gegen alle, 25 Abschüsse gewinnen', team: 'Zwei Teams, 50 Abschüsse gewinnen', zone: 'Zone besetzen und verteidigen', skyblock: 'Fliegende Inseln, Waffen aus Truhen', royale: 'Riesige Map, der Kreis wird enger',
  gungame: 'Jeder Abschuss bringt die nächste Waffe', marken: 'Marken einsammeln und abgeben', krone: 'Krone holen und damit wegrennen', infektion: 'Wer erwischt wird, steckt andere an', flagge: 'Flagge holen und nach Hause bringen',
  zombies: 'Wellen überleben, Upgrades sammeln', story: 'Türen, Rätsel und ein Endboss', abwehr: 'Zehn Wellen lang den Generator schützen', roboter: 'Einen Roboter über die Map bringen', flucht: 'Kanister sammeln, auf den Hubschrauber warten', bosse: 'Sechs Runden, nur Bosse', sturm: 'Alle Spieler gegen alle Bots',
  mix: 'Jede Runde ein anderer Party-Modus', bombe: 'Bombe weitergeben, bevor sie hochgeht', einekugel: 'Ein Schuss, ein Treffer, sonst Messer', zufall: 'Alle 25 Sekunden eine neue Regel', schubsen: 'Andere mit der Luftkanone rausschubsen', lava: 'Rette dich nach oben', riese: 'Alle jagen einen Riesen', verstecken: 'Als Gegenstand tarnen und still bleiben', letzter: 'Ein Leben, der Kreis wird enger', eis: 'Gegner einfrieren, Freunde auftauen',
  lauf: 'Zehn Kontrollpunkte auf Zeit', ziele: 'Eine Minute, so viele Treffer wie möglich', duell: 'Acht Gegner nacheinander, drei Leben', einleben: 'Ein Leben, nur Abschüsse heilen', tag: 'Jeden Tag eine neue Aufgabe',
};
export const modeCount = MODE_IDS.length;
export const inGroup = (g: string) => MODE_IDS.filter((m) => MODES[m].group === g);
