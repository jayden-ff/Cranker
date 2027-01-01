import { CHEAT_GUNS, GRAVS, NO_CHEATS, RATES, SPEEDS, type CheatAct, type Cheats } from '../shared/cheats';
import type { ClientMsg, ServerMsg } from '../shared/protocol';
import { WEAPONS } from '../shared/weapons';
import { el } from './hud';

type Flag = { [K in keyof Cheats]: Cheats[K] extends boolean ? K : never }[keyof Cheats];
type Value = Exclude<keyof Cheats, Flag>;
type State = Extract<ServerMsg, { t: 'state' }>;
const FLAGS: [Flag, string][] = [['god', 'Unverwundbar'], ['fly', 'Fliegen, auch durch Wände'], ['ammo', 'Endlos Munition'], ['energy', 'Endlos Energie'], ['kill', 'Ein Treffer reicht'], ['sharp', 'Kein Rückstoß, keine Streuung'], ['aim', 'Automatisch zielen'], ['see', 'Gegner durch Wände sehen'], ['freeze', 'Bots und Zombies einfrieren'], ['ghost', 'Bots und Zombies ignorieren dich']];
const times = (v: number) => (v === 1 ? 'Normal' : `${String(v).replace('.', ',')}x`);
const VALUES: [Value, string, [number, string][]][] = [
  ['speed', 'Tempo', SPEEDS.map((v) => [v, times(v)])], ['grav', 'Schwerkraft', GRAVS.map((v) => [v, v === 1 ? 'Normal' : v === 0.5 ? 'Halb' : 'Kaum'])], ['rate', 'Feuerrate', RATES.map((v) => [v, times(v)])],
  ['gun', 'Waffe in der Hand', [[-1, 'Normal'], ...CHEAT_GUNS.map((i): [number, string] => [i, WEAPONS[i].name])]],
];
const ACTS: [CheatAct, string, (s: State) => boolean][] = [['heal', 'Voll heilen, auch wenn du raus bist', () => true], ['bots', 'Alle Bots und Zombies ausschalten', () => true], ['card', 'Upgrade-Karte ziehen', (s) => !!s.wave], ['wave', 'Welle überspringen', (s) => !!s.wave], ['pot', '5000 Punkte in die Kasse', (s) => !!s.story], ['end', 'Runde beenden', () => true]];

/** Cheat-Menü für den Admin. Das Spiel läuft dahinter weiter; bedient wird es mit dem gezeichneten Zeiger, am Handy mit dem Finger. */
export class CheatPanel {
  private box = document.getElementById('cheats')!; private list: HTMLElement | null = null; private marks: [HTMLElement, keyof Cheats, number | null][] = []; private acts: [HTMLElement, (s: State) => boolean][] = []; private now: Cheats = NO_CHEATS;
  constructor(private send: (m: ClientMsg) => void) { this.box.hidden = true; }
  get open() { return !this.box.hidden; }
  show(on: boolean) { if (on && !this.list) this.build(); this.box.hidden = !on; }

  private button(t: string, run: () => void) { const b = el('button', '', t) as HTMLButtonElement; b.type = 'button'; b.tabIndex = -1; b.onclick = run; return b; }
  private build() {
    const list = (this.list = el('div')), group = (t: string, cls: string, l: HTMLElement[]) => { const g = el('div', cls); g.append(...l); list.append(el('h3', '', t), g); };
    const flags = FLAGS.map(([k, t]) => { const b = this.button(t, () => this.send({ t: 'cheat', set: { [k]: !this.now[k] } })); this.marks.push([b, k, null]); return b; });
    const acts = ACTS.map(([a, t, fits]) => { const b = this.button(t, () => this.send({ t: 'cheat', act: a })); this.acts.push([b, fits]); return b; });
    group('An und aus', 'two', flags); group('Sofort', 'two', acts);
    for (const [k, t, l] of VALUES) group(t, k === 'gun' ? 'two' : 'row', l.map(([v, n]) => { const b = this.button(n, () => this.send({ t: 'cheat', set: { [k]: v } })); this.marks.push([b, k, v]); return b; }));
    const head = el('header'); head.append(el('h2', '', 'Cheats'), this.button('Alles aus', () => this.send({ t: 'cheat', set: NO_CHEATS })), this.button('Zu', () => this.show(false)));
    this.box.replaceChildren(head, list, el('p', '', 'Runden mit Cheats zählen nicht für Rangliste und Bestwerte.')); this.paint(this.now); if (this.state) this.fit(this.state);
  }
  private state: State | null = null;
  /** Nur zeigen, was in diesem Modus etwas tut */
  fit(s: State) { this.state = s; for (const [b, fits] of this.acts) if (b.hidden === fits(s)) b.hidden = !b.hidden; }
  paint(c: Cheats | null) { this.now = c ?? NO_CHEATS; for (const [b, k, v] of this.marks) b.setAttribute('aria-pressed', String(v === null ? this.now[k] : this.now[k] === v)); }
  /** Klick mit dem gezeichneten Zeiger. true = er lag auf dem Menü */
  press(x: number, y: number) { const e = this.open ? document.elementFromPoint(x, y) : null; if (!e?.closest('#cheats')) return false; e.closest('button')?.click(); return true; }
  scroll(y: number) { if (this.list) this.list.scrollTop += Math.sign(y) * 90; }
}
