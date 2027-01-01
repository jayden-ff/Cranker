import { WEAPONS } from '../shared/weapons';
import type { MapId } from '../shared/maps';
import { isHorde, isSolo, MODES, type ModeId } from '../shared/modes';
import { isLast } from '../shared/truhen';
import { byPlace } from './truhen';
import type { ServerMsg } from '../shared/protocol';
import { bestKey, MEDALS, valueText } from '../shared/solo';
import type { Sound } from './audio';
import { badgeArt } from './badges';
import { el } from './hud';
import { JOB_XP, type Profile } from './profile';
import { Step } from '../shared/story';
import { keyName, type Settings } from './settings';

const $ = (id: string) => document.getElementById(id)!;
type State = Extract<ServerMsg, { t: 'state' }>;
export interface KillInfo { by: number; id: number; w: number; head: boolean }
/** So lange zählt der nächste Abschuss noch zur Kette */
const CHAIN_MS = 4000;
export interface How { dist: number; air: boolean; slide: boolean; hp: number; /** Sekunden seit dem Einstieg */ life: number; /** letzte Kugel im Magazin */ dry: boolean; /** nicht der erste im selben Augenblick */ pair: boolean }
const MULTI = ['', '', 'Doppelpack', 'Dreierpack', 'Viererpack', 'Fünferpack'];
const STREAK: Record<number, string> = { 5: '5er-Serie', 10: '10er-Serie', 15: '15er-Serie', 20: '20er-Serie' };

/** So viele Schritte der Einstiegshilfe sind Grundlagen, danach kommen die Tricks */
const BASICS = (touch: boolean) => (touch ? 4 : 6);

/** Auszeichnungen, Erfahrung, Rundenabschluss und die Einstiegshilfe. Rechnet nur bei Ereignissen, nicht pro Bild. */
export class Feats {
  private runs = new Map<number, number>(); private chain = 0; private chainAt = 0; private nemesis = 0; private first = true;
  private run = 0; private pot = 0; private xp = 0; private shots = 0; private hits = 0; private best = 0; private heads = 0; private medals = new Map<string, number>(); private news: string[] = []; private hide = 0; private pointsT = 0; private step = -1; private note = 0;
  constructor(private me: Profile, private sound: Sound, private s: Settings, private touch: boolean) {
    me.onJob = (t) => { this.news.push(`Auftrag erledigt: ${t}`); this.xp += JOB_XP; this.toast(`Auftrag erledigt: ${t}`); };
    me.onLevel = (l, fresh) => { const t = `Level ${l}${fresh.length ? `, neu: ${fresh.join(', ')}` : ''}`; this.news.push(t); this.toast(t); };
    me.onGun = (w, fresh) => { const t = `${WEAPONS[w].name}, neu im Arsenal: ${fresh.join(', ')}`; this.news.push(t); this.toast(t); };
    $('points').replaceChildren(); $('tip').hidden = true; $('toast').hidden = true; if (!me.d.taught) this.teach(0); else if (!me.d.tricks) this.teach(BASICS(touch));
  }
  reset() { this.runs.clear(); this.chain = this.nemesis = this.xp = this.shots = this.hits = this.best = this.heads = this.pot = this.run = 0; this.streak(0); this.first = true; this.medals.clear(); this.news = []; $('sum').hidden = true; $('points').replaceChildren(); $('badges').replaceChildren(); }
  close() { this.line = []; this.me.save(); clearTimeout(this.hide); clearTimeout(this.pointsT); clearTimeout(this.note); $('tip').hidden = $('toast').hidden = $('sum').hidden = true; $('points').replaceChildren(); $('badges').replaceChildren(); this.streak(0); }

  /** Freigeschaltetes kommt oft im Doppelpack: nacheinander zeigen, statt sich zu überschreiben */
  private line: string[] = [];
  private toast(t: string) { this.line.push(t); if (this.line.length === 1) this.say(); }
  private say() { this.sound.level(); $('toast').textContent = this.line[0]; $('toast').hidden = false; clearTimeout(this.hide); this.hide = window.setTimeout(() => { this.line.shift(); if (this.line.length) this.say(); else $('toast').hidden = true; }, this.line.length > 1 ? 2400 : 3800); }
  /** Entdeckungen gehören zum Spieler, nicht zur Runde */
  found(map: MapId, i: number) { const r = this.me.duck(map, i); this.xp += r.xp; this.toast(r.text); }
  place(map: MapId, i: number) { if (this.me.hasPlace(map, i)) return; const r = this.me.place(map, i); this.xp += r.xp; this.toast(r.text); }
  hasDuck(map: MapId, i: number) { return this.me.hasDuck(map, i); }
  shot() { this.shots++; this.learn('FIRE'); }
  hit() { this.hits++; }

  private streak(n: number) { this.run = n; $('run').textContent = n > 1 ? `Serie ${n}` : ''; }
  /** 0..1, wie heiß die eigene Serie gerade läuft */
  get heat() { return Math.min(1, this.run / 10); }

  /** Gibt zurück, der wievielte Abschuss der laufenden Kette es war. 0 = nicht unserer */
  kill(k: KillInfo, my: number, how: How): number {
    const ended = this.runs.get(k.id) ?? 0; this.runs.set(k.id, 0);
    if (k.id === my) { this.me.d.deaths++; this.nemesis = k.by !== my ? k.by : 0; this.chain = 0; this.streak(0); }
    if (!k.by || k.by === k.id) return 0;
    const run = (this.runs.get(k.by) ?? 0) + 1; this.runs.set(k.by, run);
    const opener = this.first; this.first = false; if (k.by !== my) return 0;
    this.streak(run);
    const now = performance.now(), l: [string, number][] = [['Abschuss', 10]], add = (t: string, xp: number) => { l.push([t, xp]); this.me.badge(t); if (t !== 'Kopftreffer') this.medals.set(t, (this.medals.get(t) ?? 0) + 1); };
    this.chain = now - this.chainAt < CHAIN_MS ? this.chain + 1 : 1; this.chainAt = now; this.best = Math.max(this.best, run);
    this.me.d.kills++; this.me.d.streak = Math.max(this.me.d.streak, run); this.me.deed('kill'); if (k.w >= 0) { this.me.deed(`w${k.w}`); this.me.gunKill(k.w, k.head); }
    const melee = !!WEAPONS[k.w]?.melee;
    if (STREAK[run]) add(STREAK[run], run * 2);
    if (k.head) { add('Kopftreffer', 5); this.heads++; this.me.d.heads++; this.me.deed('head'); }
    if (this.chain > 1) { add(MULTI[Math.min(5, this.chain)], 5 * Math.min(5, this.chain)); this.me.deed('multi'); }
    if (how.pair) add('Zwei auf einen Streich', 10);
    if (opener) add('Erster Abschuss', 10);
    if (k.id === this.nemesis) { add('Rache', 5); this.nemesis = 0; }
    if (ended >= 5) add('Serie beendet', 10);
    if (how.dist >= 35 && !melee) { add('Weitschuss', 5); this.me.deed('far'); }
    if (how.slide) { add('Im Vorbeirutschen', 5); this.me.deed('slide'); } else if (how.air) { add('Aus der Luft', 5); this.me.deed('air'); }
    if (how.hp > 0 && how.hp <= 25) add('Knapp überlebt', 5);
    if (how.dry) add('Letzter Schuss', 5);
    if (how.life < 3 && run === 1) add('Blitzstart', 5);
    if (melee) add('Nahkampf', 5);
    let sum = 0; for (const [, x] of l) sum += x; this.xp += sum; this.me.add(sum);
    // Punkte zählen über die ganze Kette hoch, der Balken zeigt, wie lange der nächste noch dazugehört
    this.pot = this.chain > 1 ? this.pot + sum : sum;
    const box = $('points'), bar = el('div'), left = el('i'); bar.id = 'combo'; bar.append(left);
    box.replaceChildren(el('b', '', `+${this.pot}`), bar, ...(this.chain > 1 ? [el('small', '', `${this.chain} in Folge`)] : [])); clearTimeout(this.pointsT); this.pointsT = window.setTimeout(() => box.replaceChildren(), CHAIN_MS);
    left.animate([{ transform: 'none' }, { transform: 'scaleX(0)' }], CHAIN_MS); box.firstElementChild!.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    this.pin(l.slice(1).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([t]) => t));
    return this.chain;
  }

  /** Zombie erledigt: zählt für Kette und Serie, aber ohne Abzeichen und Aufträge, sonst wäre alles in einer Runde durch */
  mob(boss: boolean, w: number, head: boolean): number { this.me.gunKill(w, head, boss ? 5 : 0.25); const now = performance.now(); this.chain = now - this.chainAt < 2500 ? this.chain + 1 : 1; this.chainAt = now; this.streak(this.run + 1); this.best = Math.max(this.best, this.run); const xp = boss ? 40 : 2; this.xp += xp; this.me.add(xp); return Math.min(5, this.chain); }
  /** Durchlauf vorbei: wie weit ging es */
  private waves(st: State, p: State['players'][number]) {
    const k = st.koop; if (k) {
      const on = this.shots > 0; if (on) { this.me.d.rounds++; this.me.deed('round'); if (k.won) { this.me.d.wins++; this.me.deed('win'); } }
      this.sum(on ? Math.round(k.n / k.of * 200) + (k.won ? 200 : 0) : 0, k.won, [[k.won ? 'Geschafft' : `${k.n} von ${k.of}`, k.won ? 'alle zusammen' : 'geschafft'], [String(p.kills), 'Zombies erledigt'], [this.shots ? `${Math.min(100, Math.round(this.hits / this.shots * 100))} %` : '0 %', 'Trefferquote']]); return;
    }
    const n = st.wave?.n ?? 0, tale = st.story, won = tale?.step === Step.DONE, record = !tale && !st.cheat && n > this.me.d.wave, bonus = this.shots > 0 ? n * 15 + (won ? 500 : 0) : 0; if (this.shots > 0) { this.me.d.rounds++; this.me.deed('round'); if (won) { this.me.d.wins++; this.me.d.story++; this.me.deed('win'); } if (record) this.me.d.wave = Math.max(n, this.me.d.wave); }
    this.sum(bonus, record || won, [tale ? [won ? 'Geschafft' : String(n), won ? `in ${n} Wellen` : 'Wellen überstanden'] : [String(n), record ? 'neuer Rekord' : `Welle, Rekord ${this.me.d.wave}`], [String(p.kills), 'Zombies erledigt'], [this.shots ? `${Math.min(100, Math.round(this.hits / this.shots * 100))} %` : '0 %', 'Trefferquote']]);
  }

  /** Abzeichen kommen nacheinander ins Bild, jedes mit eigenem Schlag */
  private pin(list: string[]) {
    if (!list.length) return; const tray = $('badges'); this.sound.stamps(list.length);
    list.forEach((t, i) => {
      const b = el('div', 'badge'); b.append(badgeArt(t), el('span', '', t)); tray.append(b); while (tray.children.length > 5) tray.firstElementChild!.remove();
      b.animate([{ transform: 'translateY(-22px) scale(1.7) rotate(-9deg)', opacity: 0 }, { transform: 'translateY(3px) scale(0.93) rotate(2deg)', opacity: 1, offset: 0.65 }, { transform: 'none', opacity: 1 }], { duration: 190, delay: i * 85, easing: 'ease-in', fill: 'backwards' });
      setTimeout(() => { b.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }], 160).onfinish = () => b.remove(); }, 2300 + i * 85);
    });
  }

  /** Ende der Runde: Bonus, Zahlen und was neu ist. */
  over(st: State, my: number, mode: ModeId, map: string): boolean {
    const p = st.players.find((q) => q.id === my); if (!p) return false;
    if (isHorde(mode)) { this.waves(st, p); return false; } if (isSolo(mode)) return this.alone(st, mode, map);
    const teams = MODES[mode].teams, list = [...st.players].sort(isLast(mode) ? byPlace : (a, b) => b.score - a.score || a.deaths - b.deaths), rank = list.indexOf(p) + 1;
    const won = teams ? st.over === MODES[mode].sides[p.team].wins : rank === 1;
    // Wer erst zum Schluss dazukommt und nichts tut, bekommt keinen Rundenbonus
    const active = this.shots > 0 || p.score > 0, bonus = active ? (won ? 100 : 40) + (!teams && rank > 1 && rank < 4 ? 20 : 0) : 0;
    if (active) { this.me.d.rounds++; this.me.deed('round'); if (won) { this.me.d.wins++; this.me.deed('win'); } }
    this.sum(bonus, won, [[teams ? (won ? 'Sieg' : 'Vorbei') : `${rank}.`, teams ? 'dein Team' : 'Platz'], [this.shots ? `${Math.min(100, Math.round(this.hits / this.shots * 100))} %` : '0 %', 'Trefferquote'], [String(this.best), 'beste Serie']]); return false;
  }
  /** Ende in einem Modus für einen allein. true = neuer Bestwert */
  private alone(st: State, mode: ModeId, map: string): boolean {
    const s = st.party?.solo; if (!s || s.value === undefined) return false; const medal = s.medal ?? 0, done = s.value > 0;
    if (done) { this.me.d.rounds++; this.me.deed('round'); } const r = done && !st.cheat ? this.me.result(bestKey(mode, map, s.w, s.day), s.value, medal) : { record: false, old: null, xp: 0 };
    this.sum((done ? 25 : 0) + r.xp, medal > 0, [[mode === 'lauf' ? valueText(mode, s.value) : String(s.value), r.record ? 'neuer Bestwert' : r.old !== null ? `Bestwert ${valueText(mode, r.old)}` : 'Ergebnis'], [medal ? MEDALS[medal] : 'Keine', 'Medaille'], ...(mode === 'lauf' ? [] : [[this.shots ? `${Math.min(100, Math.round(this.hits / this.shots * 100))} %` : '0 %', 'Trefferquote'] as [string, string]])]);
    return r.record;
  }
  private sum(bonus: number, won: boolean, l: [string, string][]) {
    this.xp += bonus; this.me.add(bonus); this.me.d.shots += this.shots; this.me.d.hits += this.hits; this.me.save(); this.sound.finish(won);
    const facts = el('div', 'facts'), fact = (n: string, t: string) => { const f = el('p'); f.append(el('b', '', n), el('span', '', t)); facts.append(f); };
    fact(`+${this.xp}`, 'Erfahrung'); for (const [a, b] of l) fact(a, b);
    const bar = el('div', 'xpbar'), fill = el('i'); fill.style.transform = `scaleX(${this.me.part.toFixed(3)})`; bar.append(fill, el('span', '', `Level ${this.me.level}`));
    const top = [...this.medals].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => (n > 1 ? `${n}x ${t}` : t));
    $('sum').replaceChildren(facts, bar, ...[top.join(', '), ...this.news.slice(-2)].filter(Boolean).map((t) => el('p', 'note', t))); $('sum').hidden = false;
  }

  // ---- Einstiegshilfe: ein Schritt nach dem anderen, bis man ihn einmal gemacht hat ----
  private lessons(): [string, string][] {
    const k = (a: keyof Settings['keys']) => keyName(this.s.keys[a]);
    return this.touch ? [['MOVE', 'Links wischen: laufen. Rechts wischen: umsehen.'], ['FIRE', 'Feuer halten und dabei wischen: schießen und zielen zugleich.'], ['DASH', 'Dash: schleudert dich in Laufrichtung.'], ['SLIDE', 'Im Laufen auf Rutsch tippen: du wirst schneller und schwerer zu treffen.'],
        ['BOUNCE', 'Trick: Dash gegen eine Wand, und du prallst ab.'], ['STAMP', 'Trick: Spring irgendwo runter, tipp in der Luft auf Rutsch und dann auf Sprung.'], ['SPIN', 'Trick: Dreh dich im Flug halb um dich selbst. Das lädt deine Energie.']]
      : [['MOVE', `Laufen: ${k('vor')} ${k('links')} ${k('zurueck')} ${k('rechts')}`], ['FIRE', 'Schießen: linke Maustaste. Zielen: rechte.'], ['JUMP', `Springen: ${k('sprung')}. An einer Wand geht es noch mal.`], ['DASH', `Dash: ${k('stoss')}. Schleudert dich in Laufrichtung.`], ['SLIDE', `Rutschen: im Laufen ${k('rutschen')} halten.`], ['LEAN', `Um die Ecke lehnen: ${k('lehnenL')} und ${k('lehnenR')} halten.`],
        ['BOUNCE', `Trick: ${k('stoss')} gegen eine Wand, und du prallst ab.`], ['STAMP', `Trick: Spring irgendwo runter, drück in der Luft ${k('rutschen')} und dann ${k('sprung')}.`], ['SPIN', 'Trick: Dreh dich im Flug halb um dich selbst. Das lädt deine Energie.']];
  }
  private teach(i: number) { const l = this.lessons(); this.step = i; if (i >= l.length) { this.step = -1; this.me.d.taught = this.me.d.tricks = true; this.me.save(); $('tip').textContent = 'Fünf verschiedene Tricks am Stück: dann hast du Turbo und bist viel schneller.'; $('tip').hidden = false; this.note = window.setTimeout(() => ($('tip').hidden = true), 3500); return; } $('tip').textContent = l[i][1]; $('tip').hidden = false;
    // Wer schon spielen kann, soll nicht an einem Trick hängen bleiben
    if (i >= BASICS(this.touch)) { if (!this.me.d.taught) { this.me.d.taught = true; this.me.save(); } this.note = window.setTimeout(() => this.teach(i + 1), 20000); } }
  learn(what: string) { if (this.step < 0 || this.lessons()[this.step][0] !== what) return; const i = this.step; this.step = -1; clearTimeout(this.note); this.note = window.setTimeout(() => this.teach(i + 1), 700); }
  get teaching() { return this.step >= 0; }
  dash() { this.me.deed('dash'); this.learn('DASH'); }
}
