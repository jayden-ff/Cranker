import { CHARMS, cleanKit, COLORS, Deco, decoOf, DECOS, FINISHES, fit, looksOf, PARTS, partOf, SKINS, skinOf, SLOTS, TRACERS, traces, withDeco, withPart, withSkin, type Need } from '../shared/kits';
import { magOf, NO_PERKS, PRIMARIES, SIDEARM, WEAPONS, type Weapon } from '../shared/weapons';
import { el } from './hud';
import type { Profile } from './profile';

const $ = (id: string) => document.getElementById(id)!;
/** Die Säure des Zombies ist keine Waffe zum Aussuchen */
const REST = WEAPONS.map((w) => w.id).filter((i) => !PRIMARIES.includes(i) && i !== SIDEARM && WEAPONS[i].kick > 0);
/** Farbproben, passend zu den Mustern in render/skins.ts */
const SWATCH = [
  'linear-gradient(135deg,#5a636a 50%,#23272b 0)',
  'radial-gradient(circle at 25% 30%,#8f6b45 28%,#0000 30%),radial-gradient(circle at 80% 70%,#e0c99e 26%,#0000 28%),#c2a373',
  'radial-gradient(circle at 25% 30%,#293021 28%,#0000 30%),radial-gradient(circle at 80% 70%,#73613d 26%,#0000 28%),#4a5c33',
  'radial-gradient(circle at 25% 30%,#525e6e 24%,#0000 26%),radial-gradient(circle at 80% 70%,#9eadbd 28%,#0000 30%),#e6edf2',
  'linear-gradient(110deg,#1a47b8 38%,#f2f2f2 0 45%,#eb291f 0 55%,#f2f2f2 0 62%,#1a47b8 0)',
  'repeating-linear-gradient(45deg,#ff6bb3 0 7px,#fff2f7 0 14px)',
  'conic-gradient(from 30deg at 40% 60%,#141f42 90deg,#214585 0 170deg,#3d80c7 0 260deg,#bfe0f5 0)',
  'radial-gradient(circle,#e62924 32%,#0000 36%) 0 0/9px 9px,#ffcc29',
  'linear-gradient(#0d0a1a88,#0d0a1a88),repeating-linear-gradient(90deg,#1af2ff 0 2px,#0000 0 10px),repeating-linear-gradient(#ff26cc 0 2px,#0d0a1a 0 10px)',
  'repeating-linear-gradient(105deg,#f2801a 0 7px,#0f0d0d 0 11px)',
  'repeating-conic-gradient(#15171a 0 25%,#3b3f44 0 50%) 0 0/8px 8px',
  'linear-gradient(115deg,#0000 44%,#aee0ff 46% 50%,#0000 52%),linear-gradient(60deg,#0000 58%,#73bfff 60% 62%,#0000 64%),#121733',
  'radial-gradient(circle at 50% 0,#0d6b4d 55%,#bf9e33 58% 64%,#052120 66%) 0 0/14px 12px',
  'radial-gradient(circle at 30% 40%,#170f0f 30%,#ff5a0a 36%,#0000 42%),radial-gradient(circle at 75% 65%,#170f0f 30%,#ffb03a 36%,#0000 42%),#2a0f08',
  'linear-gradient(120deg,#b87a14,#ffe08a 45%,#d99a26 60%,#fff1b8)',
  'radial-gradient(circle at 70% 30%,#fff 3%,#0000 5%),radial-gradient(circle at 25% 65%,#fff 3%,#0000 5%),radial-gradient(circle at 60% 60%,#5c1a8c,#0d0829)',
  'conic-gradient(from 20deg,#eafcff,#8cd9fa,#fff,#a8e6ff,#f7fdff,#7accf0,#eafcff)',
  'radial-gradient(circle at 45% 60%,#fff7d9 22%,#0000 25%),radial-gradient(circle at 62% 40%,#fff7d9 14%,#0000 17%),#ffd11f',
  // eigene Farben, --a und --b kommen von der Waffe
  'repeating-linear-gradient(60deg,var(--a) 0 9px,var(--b) 0 15px)',
  'repeating-conic-gradient(var(--a) 0 25%,var(--b) 0 50%) 0 0/16px 16px',
  'linear-gradient(90deg,var(--b),var(--a))',
  'radial-gradient(circle,var(--b) 32%,#0000 36%) 0 0/11px 11px,var(--a)',
  'radial-gradient(circle at 25% 30%,var(--b) 28%,#0000 30%),radial-gradient(circle at 80% 70%,color-mix(in srgb,var(--a),var(--b)) 26%,#0000 28%),var(--a)',
  'linear-gradient(135deg,var(--b) 25%,#0000 0) 0 0/14px 14px,linear-gradient(225deg,var(--b) 25%,#0000 0) 0 0/14px 14px,var(--a)',
  'radial-gradient(circle,var(--a) 46%,var(--b) 52%) 0 0/13px 12px',
  'linear-gradient(100deg,var(--b) 30%,color-mix(in srgb,var(--a),var(--b)) 0 44%,var(--a) 0)',
  'repeating-linear-gradient(100deg,#f2f2ee 0 6px,#0e0e10 0 11px)',
  'radial-gradient(circle,#9e5c21 18%,#1a0f0a 22% 38%,#0000 42%) 0 0/14px 13px,#e09e47',
  'repeating-conic-gradient(#1f2933 0 25%,#808f9e 0 50%,#45596a 0 75%,#ccdbd6 0) 0 0/12px 12px',
  'linear-gradient(#401a73,#f24059 55%,#ffb833)',
  'radial-gradient(ellipse at 30% 0,#59f21f 45%,#0000 48%),radial-gradient(ellipse at 75% 0,#59f21f 34%,#0000 37%),#211f2b',
  'linear-gradient(115deg,#0000 44%,#fff 46% 49%,#0000 51%),linear-gradient(50deg,#0000 60%,#fff 62% 63%,#0000 65%),#a9dcf7',
  'repeating-linear-gradient(90deg,#050d0a 0 3px,#0000 0 7px),repeating-linear-gradient(#1fbf5c 0 4px,#07351b 0 9px)',
  'linear-gradient(120deg,#8fe9ff,#c9a0ff 30%,#ffb0dd 50%,#fff3a8 70%,#9dffd6)',
  'radial-gradient(circle at 30% 40%,#fff5fa 18%,#0000 21%),radial-gradient(circle at 72% 62%,#fff5fa 20%,#0000 23%),#f0b0c8',
  'linear-gradient(100deg,#e8352b,#f8a01c,#f5e02a,#36b34a,#2f6fe0,#8a3fd0)',
];
const n1 = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
/** Schusszeiten in der ersten Sekunde Dauerfeuer, genau wie stepGun sie taktet. */
export function beats(w: Weapon) { const l: number[] = []; for (let t = 0, n = 0; t < 1 && n < w.mag; n++) { l.push(t); t += w.burst && (n + 1) % w.burst.n ? w.burst.gap : w.rate; } return l; }
/** Werte, an denen Aufsätze drehen. up: mehr ist besser */
const VALUES: { name: string; up: boolean; of: (w: Weapon) => number; text: (w: Weapon) => string; when?: (w: Weapon) => boolean }[] = [
  { name: 'Schuss im Magazin', up: true, of: (w) => magOf(w, NO_PERKS), text: (w) => String(magOf(w, NO_PERKS)), when: (w) => !w.melee },
  { name: 'Nachladen', up: false, of: (w) => w.reload, text: (w) => `${n1(w.reload)} s`, when: (w) => !w.melee },
  { name: 'Streuung aus der Hüfte', up: false, of: (w) => w.spread, text: (w) => `${n1(w.spread * 57.3)}°` },
  { name: 'Streuung beim Zielen', up: false, of: (w) => w.aimSpread, text: (w) => `${n1(w.aimSpread * 57.3)}°`, when: (w) => !w.melee },
  { name: 'Mehr Streuung im Laufen', up: false, of: (w) => w.moveSpread, text: (w) => `${n1(w.moveSpread * 57.3)}°`, when: (w) => w.moveSpread > 0 },
  { name: 'Voller Schaden bis', up: true, of: (w) => w.near, text: (w) => (w.near >= 200 ? 'überall' : `${Math.round(w.near)} m`), when: (w) => !w.melee },
  { name: 'Rückstoß', up: false, of: (w) => w.kick, text: (w) => n1(w.kick * 57.3) + '°', when: (w) => !w.melee },
  { name: 'Tempo beim Laufen', up: true, of: (w) => w.speed, text: (w) => `${Math.round(w.speed * 100)} %` },
];

/** Arsenal im Menü: Waffe aussuchen, Aufsätze anbauen, Skin wählen. Gesperrtes lässt sich vorher ansehen. */
export class Arsenal {
  /** Waffe, die gerade auf der Werkbank liegt, und was man an ihr ansieht */
  weapon: number; private look: number | null = null; private hint = ''; private page: 'slots' | 'skins' | 'colors' | 'charms' | 'values' = 'slots';
  constructor(private me: Profile, private primary: () => number, private choose: (w: number) => void, private changed: () => void, private play: (w: number) => void, private click: () => void) { this.weapon = primary(); }
  /** So sieht die Waffe gerade aus, auch wenn man etwas nur anprobiert */
  get kit() { return this.look ?? this.me.kit(this.weapon); }

  open() { this.weapon = this.primary(); this.look = null; this.hint = ''; this.list = false; this.paint(); }

  private need(w: number, s: Need) {
    const [k, h] = this.me.gun(w), left = (n: number, of: number) => Math.max(1, Math.ceil(of - n));
    if (s.level) return `ab Level ${s.level}`; if (s.kills) return `noch ${left(k, s.kills)} Abschüsse`; if (s.heads) return `noch ${left(h, s.heads)} Kopftreffer`;
    if (s.ducks) return `${s.ducks} goldene Enten`; if (s.wins) return `noch ${left(this.me.d.wins, s.wins)} Siege`; if (s.total) return `noch ${left(this.me.d.kills, s.total)} Abschüsse insgesamt`; return `Gold auf ${s.golds} Waffen, du hast ${this.me.golds}`;
  }
  private take(i: number) { this.weapon = i; this.look = null; this.hint = ''; if (PRIMARIES.includes(i)) this.choose(i); this.play(i); this.paint(); }
  private set(kit: number, open: boolean, why: string) {
    if (open) { this.look = null; this.hint = ''; this.me.setKit(this.weapon, kit); this.changed(); } else { this.look = kit; this.hint = why; }
    this.click(); this.paint();
  }
  /** Zufälliges Aussehen aus allem, was schon freigeschaltet ist. Aufsätze bleiben. */
  private roll() {
    const id = this.weapon, w = WEAPONS[id], pick = (l: Need[], from = 0) => { const o = l.map((n, i) => ({ n, i })).filter(({ n, i }) => i >= from && this.me.earned(id, n)); return o[Math.floor(Math.random() * o.length)]?.i ?? 0; };
    let k = withSkin(this.me.kit(id), pick(SKINS)); for (const d of DECOS) if (d.fits(w)) k = withDeco(k, d.field, pick(d.list, d.list === COLORS ? 1 : 0)); this.set(k, true, '');
  }
  /** Aussehen dieser Waffe für alle übernehmen. Skins, die eine andere Waffe noch nicht hat, fallen dort weg. */
  private spread() {
    const look = looksOf(this.me.kit(this.weapon)); let miss = 0;
    for (const w of WEAPONS) { if (!this.guns.includes(w.id)) continue; const own = this.me.kit(w.id), k = this.me.owned(w.id, cleanKit(w, own - looksOf(own) + look)); if (skinOf(k) !== skinOf(look)) miss++; this.me.setKit(w.id, k); }
    this.look = null; this.hint = miss ? `Übernommen. ${miss} Waffen haben den Skin ${SKINS[skinOf(look)].name} noch nicht und bekommen nur Farben und Anhänger.` : 'Alle Waffen sehen jetzt so aus.'; this.changed(); this.click(); this.paint();
  }
  /** Aufgeklappter Platz für Aufsätze, -1 = keiner */ private slot = -1;
  /** Ist die Waffenliste aufgeklappt? */ private list = false;
  private get guns() { return [...PRIMARIES, SIDEARM, ...REST]; }
  /** Nach dem Neuzeichnen soll die Tastatur dort weitermachen, wo sie war */
  private keep(run: () => void) { const a = document.activeElement as HTMLElement | null, k = a?.dataset.k; run(); if (k) $('bench').querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus({ preventScroll: true }); }

  paint() { this.keep(() => this.draw()); }
  private draw() {
    const id = this.weapon, base = WEAPONS[id], kit = this.kit, w = fit(base, kit), own = this.me.kit(id);
    const racks = (box: string, list: number[]) => $(box).replaceChildren(...list.map((i) => {
      const b = el('button', '', WEAPONS[i].name) as HTMLButtonElement; b.dataset.k = `w${i}`; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === id));
      b.onclick = () => { this.list = false; this.take(i); $('gunswap').focus({ preventScroll: true }); }; return b;
    }));
    $('gunlist').hidden = !this.list; const swap = $('gunswap'); swap.setAttribute('aria-expanded', String(this.list)); $('gunmore').textContent = this.list ? 'Liste schließen' : `Alle ${this.guns.length} Waffen`; swap.onclick = () => { this.list = !this.list; this.click(); this.paint(); };
    for (const [b, d] of [['gunprev', -1], ['gunnext', 1]] as const) $(b).onclick = () => { const l = this.guns; this.take(l[(l.indexOf(this.weapon) + d + l.length) % l.length]); };
    racks('guns', PRIMARIES); racks('sideguns', [SIDEARM, ...REST]);

    $('gunname').textContent = base.name; $('gunhint').textContent = base.hint;
    const tape = $('guntape'); tape.replaceChildren(...beats(base).map((s) => { const h = el('i'); h.style.left = (s * 96 + 1).toFixed(1) + '%'; h.style.height = Math.round(5 + Math.min(1, base.damage * base.pellets / 105) * 23) + 'px'; return h; }));
    const [k, heads] = this.me.gun(id), next = this.me.next(id), bar = $('gunxp');
    (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${next ? Math.max(0, (k - next.from) / (next.at - next.from)).toFixed(3) : 1})`;
    bar.children[1].textContent = next ? `Als Nächstes: ${next.name}` : 'Alles per Abschuss freigeschaltet'; bar.children[2].textContent = next ? `noch ${Math.ceil(next.at - k)}` : '';
    $('guncount').textContent = `${Math.floor(k)} Abschüsse und ${Math.floor(heads)} Kopftreffer mit dieser Waffe. Zombies zählen als Viertel.`;

    // Erst nur die Plätze mit dem, was dran ist. Die Auswahl klappt unter dem auf, den man antippt
    const slots = SLOTS.flatMap((name, s) => {
      const list = PARTS[s].map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => p.fits(base)); if (!list.length) return [];
      const row = el('div', 'slotrow'), box = el('div', 'parts'), on = this.slot === s, head = el('button', 'slothead') as HTMLButtonElement, has = partOf(own, s); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', name); box.hidden = !on;
      const free = list.filter(({ n }) => this.me.hasPart(id, s, n)).length; head.dataset.k = `h${s}`; head.setAttribute('aria-expanded', String(on)); head.append(el('b', '', name), el('span', '', has ? PARTS[s][has - 1].name : 'Nichts'), el('small', '', `${free} von ${list.length} frei`)); head.onclick = () => { this.slot = on ? -1 : s; this.look = null; this.hint = ''; this.click(); this.paint(); }; row.append(head, box);
      const add = (n: number, label: string, good: string, bad: string, open: boolean, why: string) => {
        const b = el('button', open ? '' : 'zu') as HTMLButtonElement; b.dataset.k = `p${s}${n}`; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(partOf(own, s) === n)); if (!open && partOf(kit, s) === n) b.classList.add('probe');
        b.append(el('b', '', label)); if (why) b.append(el('em', '', why)); if (good) b.append(el('span', 'plus', good), el('span', 'minus', bad)); b.onclick = () => this.set(withPart(open ? own : kit, s, n), open, `${label} ist nur zur Ansicht: ${why}.`); box.append(b);
      };
      add(0, 'Nichts', '', '', true, '');
      for (const { p, n } of list) { const open = this.me.hasPart(id, s, n); add(n, p.name, p.good, p.bad, open, open ? '' : `noch ${Math.ceil(p.kills - k)} Abschüsse`); }
      return [row];
    });
    // Das Messer hat keine Aufsätze
    const page = this.page === 'slots' && !slots.length ? 'skins' : this.page;
    $('benchtabs').replaceChildren(...([['slots', 'Aufsätze'], ['skins', 'Skins'], ['colors', 'Farben'], ['charms', 'Anhänger'], ['values', 'Werte']] as const).filter(([p]) => p !== 'slots' || slots.length).map(([p, t]) => { const b = el('button', '', t) as HTMLButtonElement; b.dataset.k = p; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(p === page)); b.onclick = () => { this.page = p; this.paint(); }; return b; }));
    for (const [p, box] of [['slots', 'slots'], ['skins', 'skins'], ['colors', 'colors'], ['charms', 'charms'], ['values', 'gunfacts']]) $(box).hidden = p !== page; $('partnote').hidden = page !== 'slots'; $('looks').hidden = page === 'slots' || page === 'values';
    $('slots').replaceChildren(...slots);
    $('values').replaceChildren(...VALUES.filter((v) => v.when?.(base) ?? true).map((v) => {
      const a = v.of(base), b = v.of(w), r = el('div', 'row', v.name), o = el('output', '', v.text(w)), same = Math.abs(a - b) < 1e-9; if (!same) { o.className = b > a === v.up ? 'besser' : 'schlechter'; o.title = `ohne Aufsätze ${v.text(base)}`; o.prepend(el('small', '', v.text(base))); } r.append(o); return r;
    }));
    const c1 = decoOf(kit, Deco.MAIN), c2 = decoOf(kit, Deco.SECOND); for (const [v, c, d] of [['--a', c1, '#e6e8eb'], ['--b', c2, '#212429']] as const) $('bench').style.setProperty(v, COLORS[c].hex || d);
    // Eine Reihe zum Aussuchen: Farbfeld oder Bild, Name und was noch fehlt
    const pickable = (box: string, key: string, list: (Need & { name: string })[], mine: number, shown: number, art: (i: number) => string | undefined, put: (kit: number, i: number) => number) => $(box).replaceChildren(...list.map((s, i) => {
      const open = this.me.earned(id, s), b = el('button', open ? '' : 'zu') as HTMLButtonElement, a = art(i), why = open ? '' : this.need(id, s); b.dataset.k = `${key}${i}`; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(mine === i)); if (!open && shown === i) b.classList.add('probe');
      if (a) { const c = el('i'); c.style.background = a; b.append(c); } b.append(el('b', '', s.name)); if (why) b.append(el('em', '', why)); b.onclick = () => this.set(put(open ? own : kit, i), open, `${s.name} ist nur zur Ansicht: ${why}.`); return b;
    }));
    const deco = (box: string, key: string, f: (typeof Deco)[keyof typeof Deco], list: (Need & { name: string })[], art: (i: number) => string | undefined) => pickable(box, key, list, decoOf(own, f), decoOf(kit, f), art, (k, i) => withDeco(k, f, i));
    pickable('skins', 's', SKINS, skinOf(own), skinOf(kit), (i) => SWATCH[i], withSkin);
    const skin = SKINS[skinOf(kit)], mixes = !skinOf(kit) || !!skin.own, hex = (i: number) => COLORS[i].hex || 'linear-gradient(135deg,#0000 47%,#d8281e 48% 52%,#0000 53%),#eef1f0';
    deco('main', 'm', Deco.MAIN, COLORS, hex); deco('second', 'n', Deco.SECOND, COLORS, hex); $('mainbox').hidden = !mixes; $('mainnote').hidden = mixes; $('mainnote').textContent = `Der Skin ${skin.name} hat feste Farben. Griff und Magazin kannst du trotzdem färben. Muster mit eigenen Farben: ${SKINS.filter((s) => s.own).map((s) => s.name).join(', ')}.`;
    deco('finish', 'f', Deco.FINISH, FINISHES, () => undefined); deco('charm', 'c', Deco.CHARM, CHARMS, () => undefined);
    $('tracerbox').hidden = !traces(base); deco('tracer', 't', Deco.TRACER, TRACERS, (i) => TRACERS[i].hex || 'linear-gradient(90deg,#e8352b,#f5e02a,#36b34a,#2f6fe0,#c03fd0)');
    $('roll').onclick = () => this.roll(); $('spread').onclick = () => this.spread();
    $('trial').textContent = this.hint; $('trial').hidden = !this.hint;
  }
}
