import { modsOf } from '../shared/kits';
import * as THREE from 'three';
import { Move } from '../shared/movement';
import { cardOf, UPGRADES } from '../shared/zombies';
import { getMap, type MapId } from '../shared/maps';
import { isHorde, isSolo, MODES, type Mode, type ModeId } from '../shared/modes';
import { BY_MISS } from '../shared/hide';
import { BY_BOMB, BY_LAVA, BY_RING } from '../shared/party';
import type { PlayerInfo, ServerMsg } from '../shared/protocol';
import { marksText } from './solo';
import { isLast } from '../shared/truhen';
import { chips, mounts } from './aufsatz';
import { byPlace, type Sign } from './truhen';
import { LADDER, WEAPONS, type Weapon } from '../shared/weapons';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

const lin = (v: number) => (v / 255) ** 2.2;
const light = (c: number) => 0.2126 * lin(c >> 16) + 0.7152 * lin((c >> 8) & 255) + 0.0722 * lin(c & 255);
/** Schriftfarbe, die auf dieser Farbe lesbar ist */
const ink = (c: number) => (light(c) > 0.18 ? '#12181a' : '#fff');
/** Farbe so weit aufhellen, dass dunkle Schrift darauf lesbar bleibt */
function pale(c: number) { let k = 0, o = c; while (light(o) < 0.3 && k < 1) { k += 0.05; o = [16, 8, 0].reduce((n, s) => n | (Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * k) << s), 0); } return hex(o); }

export function voteButtons(list: { mode: ModeId; map: MapId; n: number }[], mine: number, pick: (i: number) => void) {
  return list.map((c, i) => { const b = el('button') as HTMLButtonElement; b.setAttribute('aria-pressed', String(i === mine)); b.append(el('kbd', '', String(i + 1)), el('b', '', MODES[c.mode].name), el('span', '', getMap(c.map).name), el('i', '', c.n ? `${c.n} ${c.n === 1 ? 'Stimme' : 'Stimmen'}` : '')); b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); pick(i); }; b.onclick = (e) => { if (e.detail === 0) pick(i); }; return b; });
}

export interface HudData {
  /** Aufnahme läuft und zeigt die Sicht des Schützen / Hinweis dazu */ film: boolean; skip: string;
  hp: number; alive: boolean; respawn: number; killer: string; ammo: number; mag: number; weapon: Weapon; other: string; reload: number; spring: number; speed: number; scoped: boolean; aim: boolean; /** Visier mit eigenem Leuchtpunkt */ optic: boolean; spread: number;
  mode: Mode; state: Extract<ServerMsg, { t: 'state' }> | null; time: number; next: number; id: number; team: number; color: number; board: boolean; cam: THREE.PerspectiveCamera; zone: { x: number; y: number; z: number; text: string } | null; running: boolean; chain: number; hot: number; ping: number; room: string; target: string; maxHp: number; /** Leben des Bosses in Prozent, -1 = keiner da */ boss: number; bossName: string; /** Stufen der Upgrades */ lv: number[]; /** Zeile der Party-Modi unter der Uhr */ line: string | null; /** steht statt der Uhr da */ clock: string | null; /** Team gegen Bots: keine Leben mehr übrig */ out: boolean; /** Aufsätze der Waffe in der Hand, free: auch leere Plätze zeigen */ kit: number; free: boolean; /** Schild über dem, worauf man am Boden guckt */ sign: Sign | null; /** Skyblock und Battle Royale: endgültig raus, und wem man zusieht */ gone: [string, string] | null; /** Sucher mit geschlossenen Augen */ blind: boolean; /** ohne Waffe, als Gegenstand */ calm: boolean; /** Zombie-Story: Aufgabe, was hier geht, Restzeit der Lunte */ quest: string; use: { text: string; key: string; cost: string; poor: boolean } | null; fuse: number;
}

const IDS = ['hp', 'hpfill', 'speed', 'spring', 'springfill', 'ammo', 'ammoslot', 'ammofill', 'gun', 'other', 'belt', 'cross', 'dot', 'scope', 'hitmark', 'killmark', 'target', 'banner', 'dead', 'deadby', 'deadin', 'clock', 'solo', 'tred', 'tblue', 'zonemark', 'zonedist', 'board', 'pain', 'streaks', 'numbers', 'hurts', 'feed', 'flow', 'flowname', 'cards', 'boss', 'bossname', 'bossfill', 'reelskip', 'quest', 'questtext', 'pot', 'use', 'usekey', 'usetext', 'usecost', 'parts', 'sign', 'signname', 'signtext', 'signparts'] as const;
type Id = (typeof IDS)[number];

/**
 * HUD als normales HTML. Regel: farbig ist da, grau ist weg.
 * Damit es fast nichts kostet: Elemente werden einmal gesucht, nur echte Änderungen landen im DOM,
 * und alles, was sich laufend bewegt, bewegt sich über transform statt über Größe oder Position.
 */
export class Hud {
  private e = Object.fromEntries(IDS.map((i) => [i, $(i)])) as Record<Id, HTMLElement>; private steps = Array.from(this.e.flow.querySelectorAll('i')); private arms = Array.from(this.e.cross.children) as HTMLElement[];
  private holes = matchMedia('(pointer: coarse)').matches ? 10 : 20; private last: Record<string, string | number | boolean> = {}; private v = new THREE.Vector3(); private nums: { e: HTMLElement; p: THREE.Vector3; t: number; id: number; sum: number; bump: number }[] = []; private anims = new Map<Id, Animation>(); private boardT = 0; private bannerT = 0; private speedT = 0; private seen: HudData['state'] = null;
  constructor() {
    // Vier Bögen: innen offen, damit Fadenkreuz und Gegner frei bleiben
    const at = (w: number) => `${(46 + Math.cos(w) * 38).toFixed(1)} ${(46 + Math.sin(w) * 38).toFixed(1)}`, d = [0, 1, 2, 3].map((i) => `M${at(i * Math.PI / 2 + 0.28)}A38 38 0 0 1 ${at((i + 1) * Math.PI / 2 - 0.28)}`).join('');
    this.e.killmark.innerHTML = `<path class="o" d="${d}"/><path class="c" d="${d}"/><circle class="g" cx="46" cy="46" r="29"/>`;
  }
  private is(k: string, v: string | number | boolean) { if (this.last[k] === v) return false; this.last[k] = v; return true; }
  private text(id: Id, v: string | number) { if (this.is(id, v)) this.e[id].textContent = String(v); }
  private show(id: Id, on: boolean) { if (this.is('h' + id, on)) this.e[id].hidden = !on; }
  /** Upgrade-Karten zeigen, null blendet sie aus. Gewählt wird mit 1 bis 3 oder durch Antippen */
  cards(offer: number[] | null, lv: number[], more: number, touch: boolean, pick: (i: number) => void) {
    this.show('cards', !!offer); if (!offer) return;
    $('cardhead').textContent = `${touch ? 'Tipp ein Upgrade an' : 'Nimm ein Upgrade: Taste 1, 2 oder 3'}${more > 0 ? `, danach noch ${more}` : ''}`;
    $('cardlist').replaceChildren(...offer.map((c, i) => {
      const o = cardOf(c), b = el('button', o.gun ? 'gun' : '') as HTMLButtonElement, max = o.gun ? 0 : UPGRADES[c].max, pips = el('i', 'pips'); b.append(el('kbd', '', String(i + 1)), el('b', '', o.name), el('span', '', o.text));
      for (let k = 0; k < max; k++) pips.append(el('i', k < lv[c] ? 'on' : k === lv[c] ? 'new' : '')); if (max) b.append(pips);
      b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); pick(i); };
      b.animate([{ transform: 'translateY(-26px) scale(1.08)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay: i * 70, easing: 'cubic-bezier(0.2, 1.4, 0.5, 1)', fill: 'backwards' }); return b;
    }));
  }
  /** kurzes Aufblitzen; danach ist das Element ganz weg und belegt keine Bildebene */
  private flash(id: Id, from: number, ms: number) { const e = this.e[id]; e.hidden = false; const a = e.animate([{ opacity: from }, { opacity: 0 }], ms); a.onfinish = () => { if (e.getAnimations().length === 0) e.hidden = true; }; }

  /** last = dieser Treffer war der letzte: dann zeigt schon der Ring, was los ist */
  hit(id: number, head: boolean, dmg: number, x: number, y: number, z: number, last: boolean, numbers: boolean) {
    if (!last) { this.e.hitmark.classList.toggle('head', head); const s = 1.15 + Math.min(1, dmg / 60) * 0.7; this.pop('hitmark', [{ transform: `scale(${(s * 0.8).toFixed(2)})`, opacity: 1 }, { transform: `scale(${s.toFixed(2)})`, opacity: 1, offset: 0.25 }, { transform: 'scale(1)', opacity: 1, offset: 0.7 }, { transform: 'scale(0.9)', opacity: 0 }], 190); }
    if (!numbers || !dmg) return;
    // Treffer auf denselben Gegner zählen in einer Zahl hoch, statt ihn mit Zahlen zuzudecken
    let n = this.nums.find((q) => q.t > 0 && q.id === id); if (!n) { n = this.nums.find((q) => q.t <= 0); if (!n) { if (this.nums.length > 14) return; n = { e: el('b', 'dmg'), p: new THREE.Vector3(), t: 0, id, sum: 0, bump: 0 }; this.e.numbers.append(n.e); this.nums.push(n); } n.id = id; n.sum = 0; }
    n.sum += dmg; n.t = 0.8; n.bump = 1; n.p.set(x, y + 0.25, z); n.e.textContent = String(n.sum); n.e.classList.toggle('head', head); n.e.hidden = false;
  }
  hurt(dx: number, dz: number) { const a = el('i', 'hurt'); a.dataset.a = String(Math.atan2(-dx, -dz)); this.e.hurts.append(a); setTimeout(() => a.remove(), 900); this.flash('pain', 0.9, 420); }
  /** Kurze Bewegung, bei der ein und dieselbe Animation immer wieder von vorn läuft. Nach dem Ende ist das Element weg. */
  private pop(id: Id, frames: Keyframe[], ms: number, stay = false) {
    const e = this.e[id]; e.removeAttribute('hidden'); let a = this.anims.get(id);
    if (!a) { a = e.animate(frames, ms); if (!stay) a.onfinish = () => e.setAttribute('hidden', ''); this.anims.set(id, a); } else { (a.effect as KeyframeEffect).setKeyframes(frames); a.currentTime = 0; a.play(); }
  }
  dash() { this.flash('streaks', 0.8, 320); }
  /** Name des letzten Tricks über der Energie */
  trick(name: string) { this.text('flowname', name); }
  spawned() { this.e.hurts.replaceChildren(); }
  /** Ansagen der alten Runde gelten nicht mehr */
  quiet() { this.bannerT = 0; this.show('banner', false); }
  private say(t: string, s: number) { this.text('banner', t); this.show('banner', true); this.bannerT = s; }
  /** Ring in der Farbe des Gegners springt auf. Die Mitte bleibt frei. */
  killed(name: string, head: boolean, color: number, flash: number, quiet = false) {
    this.e.killmark.classList.toggle('head', head); this.e.killmark.style.color = pale(color); const o = 0.35 + 0.65 * flash;
    this.pop('killmark', [{ transform: 'scale(0.72) rotate(-30deg)', opacity: o }, { transform: 'scale(1.06) rotate(6deg)', opacity: o, offset: 0.35 }, { transform: 'scale(1.3) rotate(22deg)', opacity: 0 }], 420);
    this.pop('belt', [{ transform: 'none' }, { transform: 'translateY(-7px)', offset: 0.3 }, { transform: 'none' }], 190, true);
    if (quiet) return;
    this.say(head ? `Kopftreffer: ${name}` : `${name} ausgeschaltet`, 1.5);
    this.e.banner.animate([{ transform: 'translateX(-50%) scale(1.18)' }, { transform: 'translateX(-50%)' }], { duration: 130, easing: 'ease-out' });
  }
  /** Balken oben und unten: so ist klar, dass gerade eine Aufnahme läuft */
  reel(o: { kind: string; name: string; color: number; how: string[] } | null) {
    $('reel').hidden = !o; $('hud').classList.toggle('reel', !!o); if (!o) return;
    const n = $('reelname'); n.textContent = o.name; n.style.background = hex(o.color); n.style.color = ink(o.color); $('reelkind').textContent = o.kind;
    $('reelhow').replaceChildren(...o.how.filter(Boolean).map((t) => el('span', '', t)));
  }
  /** Hinweis über allem, solange die Verbindung weg ist */
  link(t: string | null) { $('link').textContent = t ?? ''; $('link').hidden = !t; }
  /** Zeile in der Liste oben rechts, die nichts mit einem Abschuss zu tun hat */
  line(who: string, what: string) { const l = el('li'); l.append(el('b', '', who), el('span', '', what)); this.e.feed.prepend(l); while (this.e.feed.children.length > 5) this.e.feed.lastChild!.remove(); setTimeout(() => l.remove(), 5500); }
  /** Abstimmung über die nächste Runde, unter der Tafel */
  vote(list: { mode: ModeId; map: MapId; n: number }[], mine: number, touch: boolean, pick: (i: number) => void) {
    const box = $('vote'); box.hidden = !list.length; if (!list.length) return;
    box.replaceChildren(el('p', '', touch ? 'Was kommt als Nächstes? Tipp an, was du willst' : 'Was kommt als Nächstes? Klick an, was du willst, oder drück 1 bis 4'), ...voteButtons(list, mine, pick));
  }
  /** Welche Karte der Abstimmung liegt an dieser Stelle? -1 = keine */
  voteAt(x: number, y: number) { const b = document.elementFromPoint(x, y)?.closest('#vote button'); return b ? [...$('vote').querySelectorAll('button')].indexOf(b as HTMLButtonElement) : -1; }
  /** Gezeichneter Mauszeiger, null = weg */
  pointer(p: { x: number; y: number } | null) {
    const e = $('pointer'), old = $('cheats').querySelector('.over'), hit = p && !$('cheats').hidden ? document.elementFromPoint(p.x, p.y)?.closest('#cheats button') : null; if (old !== hit) { old?.classList.remove('over'); hit?.classList.add('over'); } if (!p) { if (!e.hidden) e.hidden = true; return; }
    e.hidden = false; e.style.transform = `translate(${p.x}px,${p.y}px)`; const at = this.voteAt(p.x, p.y); $('vote').querySelectorAll('button').forEach((b, i) => b.classList.toggle('over', i === at));
  }
  private tagPool: { e: HTMLElement; name: string }[] = [];
  /** Aufsätze der Waffe in der Hand. Was gerade neu dran ist, springt kurz auf */
  private had: string[] = []; private hadGun = -1;
  private mounted(id: number, kit: number, free: boolean) {
    if (!this.is('kit', `${id},${modsOf(kit)},${free}`)) return; const l = mounts(id, kit, free), c = chips(l); this.show('parts', !!l.length); this.e.parts.replaceChildren(...c);
    c.forEach((e, i) => { if (l[i].name && (id !== this.hadGun || !this.had.includes(l[i].name))) e.animate([{ transform: 'translateY(8px) scale(1.15)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, delay: i * 40, fill: 'backwards', easing: 'ease-out' }); }); this.had = l.map((o) => o.name); this.hadGun = id;
  }
  private signed(s: Sign | null, cam: THREE.PerspectiveCamera) {
    this.show('sign', !!s); if (!s) return; const e = this.e;
    if (this.is('signkey', `${s.id},${s.name},${s.text}`)) { e.signname.textContent = s.name; e.signtext.textContent = s.text; e.signtext.hidden = !s.text; e.signparts.replaceChildren(...chips(s.parts)); e.signparts.hidden = !s.parts.length; e.sign.classList.toggle('off', s.off); e.sign.style.setProperty('--f', '#' + s.color.toString(16).padStart(6, '0')); }
    // Immer ganz im Bild und nie auf dem Fadenkreuz
    const p = this.v.set(s.x, s.y, s.z).project(cam), w = Math.min(170, innerWidth / 4), x = Math.min(innerWidth - w, Math.max(w, (p.x + 1) / 2 * innerWidth)), y = Math.max(150, Math.min((1 - p.y) / 2 * innerHeight, innerHeight / 2 - 4) - 18);
    const at = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%)`; if (this.is('signat', at)) e.sign.style.transform = at;
  }
  tags(list: { id: number; x: number; y: number; z: number; name: string; hp: number; foe?: boolean }[], cam: THREE.PerspectiveCamera) {
    while (this.tagPool.length < list.length) { const e = el('span', 'tag'); e.hidden = true; $('tags').append(e); this.tagPool.push({ e, name: '' }); }
    this.tagPool.forEach((t, i) => {
      const p = list[i], v = p && this.v.set(p.x, p.y + 2.15, p.z).project(cam), on = !!v && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; if (t.e.hidden === on) t.e.hidden = !on; if (!on) return;
      if (t.name !== p.name) t.e.textContent = t.name = p.name; t.e.classList.toggle('low', !p.foe && p.hp <= 35); t.e.classList.toggle('foe', !!p.foe);
      t.e.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    });
  }
  note(t: string, s = 1.6) { this.say(t, s); }
  stage(n: number, of: number, name: string) { this.say(`Waffe ${n} von ${of}: ${name}`, 1.6); }
  feed(by: string, who: string, w: number, head: boolean, c1: number, c2: number, mine: boolean) {
    const chip = (t: string, c: number) => { const b = el('b', '', t); b.style.background = hex(c); b.style.color = ink(c); return b; };
    const l = el('li', mine ? 'mine' : ''), z = chip(who, c2);
    if (by && by !== who) l.append(chip(by, c1), el('span', '', `${WEAPONS[w]?.name ?? ''}${head ? ', Kopf' : ''}`), z); else l.append(z, el('span', '', w >= 0 ? 'hat sich selbst erwischt' : w === BY_BOMB ? 'ist mit der Bombe hochgegangen' : w === BY_RING ? 'war zu lange außerhalb' : w === BY_MISS ? 'hat zu oft danebengeschossen' : w === BY_LAVA ? 'ist in der Lava gelandet' : 'ist abgestürzt'));
    const f = this.e.feed; f.prepend(l); while (f.children.length > 5) f.lastChild!.remove(); setTimeout(() => l.remove(), 5500);
  }

  update(dt: number, d: HudData) {
    const e = this.e, w = d.weapon, s0 = d.state;
    this.show('quest', !!d.quest && !s0?.over); if (d.quest) { this.text('questtext', d.quest); this.text('pot', s0?.story?.pot ?? 0); } this.show('use', !!d.use && d.alive); if (d.use) { this.text('usetext', d.use.text); this.text('usekey', d.use.key); this.show('usekey', !!d.use.key); this.text('usecost', d.use.cost); this.show('usecost', !!d.use.cost); if (this.is('usepoor', d.use.poor)) e.use.classList.toggle('arm', d.use.poor); }
    if (this.is('color', d.color)) { const s = $('hud').style; s.setProperty('--akzent', hex(d.color)); s.setProperty('--tinte', ink(d.color)); }
    if (this.is('hpv', d.hp + '/' + d.maxHp)) { this.text('hp', d.hp); e.hpfill.style.transform = `translateX(${(d.hp / d.maxHp - 1) * 100}%)`; e.belt.classList.toggle('low', d.hp <= d.maxHp * 0.35); }
    this.show('boss', d.boss >= 0); if (d.boss >= 0 && this.is('bosshp', d.boss)) { this.text('bossname', d.bossName); e.bossfill.style.transform = `scaleX(${d.boss / 100})`; }
    // Bei großen Magazinen steht ein Loch für mehrere Schuss, sonst werden die Löcher zu fein
    const per = Math.ceil(d.mag / this.holes), slots = Math.ceil(d.mag / per), full = d.reload > 0 ? Math.floor(d.reload * slots) : Math.ceil(Math.min(d.ammo, d.mag) / per);
    if (this.is('gunid', d.calm ? -1 : w.id)) { this.text('gun', d.calm ? 'Laden: tauschen' : w.name); e.belt.classList.toggle('melee', !!w.melee || d.calm); e.ammoslot.style.setProperty('--n', String(slots)); }
    this.text('ammo', w.melee || d.calm ? '' : d.ammo); this.text('other', d.calm ? '' : d.mode.id === 'gungame' ? '' : d.other);
    if (this.is('full', full / slots)) e.ammofill.style.transform = `translateX(${(100 - full / slots * 100).toFixed(3)}%)`;
    if (this.is('reload', d.reload > 0)) e.ammoslot.classList.toggle('reload', d.reload > 0);
    const sp = Math.round(d.spring * 100);
    if (this.is('springv', sp)) { e.springfill.style.transform = `translateY(${100 - sp}%)`; }
    if (this.is('ready', d.spring >= 0.5)) e.spring.classList.toggle('ready', d.spring >= 0.5);
    // Ein Feld pro Trick. Turbo: alle Felder farbig, sie laufen mit der Zeit ab
    this.show('flow', d.alive && (d.chain > 0 || d.hot > 0));
    const steps = d.hot > 0 ? Math.ceil(d.hot / Move.HOT_TIME * 5) : Math.min(5, d.chain);
    if (this.is('steps', steps)) this.steps.forEach((t, i) => t.classList.toggle('on', i < steps));
    if (this.is('hot', d.hot > 0)) e.flow.classList.toggle('hot', d.hot > 0);
    this.speedT -= dt; if (this.speedT <= 0) { this.speedT = 0.1; this.text('speed', d.speed.toFixed(0) + ' m/s'); }
    if (this.is('blind', d.blind)) $('hud').classList.toggle('blind', d.blind);
    this.show('scope', d.scoped); this.text('reelskip', d.skip); this.show('cross', (d.alive || d.film) && !d.scoped && !(d.aim && w.pellets === 1)); this.show('dot', (d.alive || d.film) && d.aim && !d.scoped && !d.optic); this.text('target', d.alive ? d.target : '');
    const g = Math.round(Math.min(70, 3 + d.spread * 0.8)); if (this.is('gap', g)) this.arms.forEach((a, i) => { a.style.transform = i < 2 ? `translateY(${i ? g : -g}px)` : `translateX(${i > 2 ? g : -g}px)`; });
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.show('banner', false);
    for (const n of this.nums) if (n.t > 0) { n.t -= dt; n.bump = Math.max(0, n.bump - dt * 9); if (n.t < 0.5) n.p.y += dt * 1.4; const p = this.v.copy(n.p).project(d.cam); if (n.t <= 0 || p.z > 1) { n.t = 0; n.e.hidden = true; } else { n.e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(30px,-30px) scale(${(1 + n.bump * 0.45).toFixed(2)})`; n.e.style.opacity = Math.min(1, n.t * 3).toFixed(2); } }
    if (e.hurts.firstChild) { const yaw = d.cam.rotation.y; for (const a of Array.from(e.hurts.children) as HTMLElement[]) a.style.transform = `rotate(${(yaw - Number(a.dataset.a)).toFixed(3)}rad)`; }
    this.show('dead', !d.alive && !d.state?.over); if (!d.alive) { this.text('deadby', d.gone ? d.gone[0] : d.killer ? `${d.killer} hat dich ausgeschaltet` : 'Du bist raus'); this.text('deadin', d.gone ? d.gone[1] : d.out ? 'Keine Leben mehr, aber deine Mitspieler kämpfen weiter' : isHorde(d.mode.id) && !(s0?.koop && s0.koop.lives >= 0) ? (s0?.story?.step === 6 ? 'Beim nächsten Schild bist du wieder dabei' : 'Nach dieser Welle bist du wieder dabei') : d.mode.id === 'letzter' ? 'Weiter, sobald nur noch einer steht' : `Weiter in ${Math.max(0, d.respawn).toFixed(1).replace('.', ',')} s`); }
    const s = d.state; if (!s) return;
    const t = Math.floor(d.time), run = s.wave && !s.wave.pause; if (d.clock !== null) { this.text('clock', d.clock); this.last.sec = -1; } else if (run) { this.text('clock', s.story?.step === 6 ? 'Endboss' : s.story?.t ? `Lunte ${Math.ceil(d.fuse)}` : `Welle ${s.wave!.n}`); this.last.sec = -1; } else if (this.is('sec', t)) this.text('clock', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    // Platz und Punkte ändern sich nur mit einer neuen Nachricht vom Server
    if (this.seen !== s || (s.gold === d.id && this.is('running', d.running)) || this.is('line', d.line ?? '')) { this.seen = s; this.score(d, s); }
    this.mounted(d.weapon.id, d.kit, d.free); this.signed(d.sign, d.cam);
    this.show('zonemark', !!d.zone && d.alive);
    if (d.zone && d.alive) {
      const p = this.v.set(d.zone.x, d.zone.y + 2.4, d.zone.z).project(d.cam), back = p.z > 1; let x = back ? -p.x : p.x, y = back ? -0.9 : p.y; x = Math.max(-0.92, Math.min(0.92, back ? Math.sign(x || 1) * 0.92 : x)); y = Math.max(-0.7, Math.min(0.8, y));
      const at = `translate(${((x + 1) / 2 * innerWidth).toFixed(0)}px,${((1 - y) / 2 * innerHeight).toFixed(0)}px) translate(-50%,-50%)`; if (this.is('zone', at)) e.zonemark.style.transform = at;
      if (this.is('holder', s.holder)) e.zonemark.dataset.holder = String(s.holder);
      this.text('zonedist', s.holder === 2 ? 'umkämpft' : `${d.zone.text ? d.zone.text + ', ' : ''}${Math.round(Math.hypot(d.zone.x - d.cam.position.x, d.zone.z - d.cam.position.z))} m`);
    }
    this.show('board', d.board); this.boardT -= dt;
    if (d.board && this.boardT <= 0) { this.boardT = 0.4; this.board(d, s); }
  }

  private score(d: HudData, s: NonNullable<HudData['state']>) {
    const teams = d.mode.teams && !s.wave && !s.koop; this.show('tred', teams); this.show('tblue', teams);
    const me = s.players.find((p) => p.id === d.id);
    if (s.koop && d.line) { this.text('solo', d.line); return; }
    if (s.story && s.story.step >= 6) { this.text('solo', s.story.step === 7 ? 'Geschafft!' : `Abschnitt ${s.story.phase + 1} von 3`); return; }
    if (s.wave) { this.text('solo', s.wave.pause ? (s.wave.n ? `Welle ${s.wave.n} geschafft, gleich kommt ${s.wave.n + 1}` : 'Gleich geht es los') : s.wave.left === 1 ? 'Noch ein Zombie' : `Noch ${s.wave.left} Zombies`); return; }
    if (d.line && !teams) { this.text('solo', d.line); return; }
    if (teams) {
      if (this.is('sides', d.mode.id)) (['tred', 'tblue'] as const).forEach((t, i) => { const c = d.mode.sides[i].color; this.e[t].style.background = hex(c); this.e[t].style.color = d.mode.id === 'infektion' ? ink(c) : ''; });
      this.text('tred', s.teams[0]); this.text('tblue', s.teams[1]);
      const n = me?.carry ?? 0, side = d.mode.sides[d.team]?.name ?? '';
      this.text('solo', d.line ? d.line : d.mode.id === 'infektion' ? (s.teams[0] === 0 ? 'Gleich ist einer infiziert' : d.team === 0 ? 'Infiziert: steck alle an' : 'Bleib gesund') : `bis ${d.mode.goal}, du bist ${side}${n ? `, ${n} ${n === 1 ? 'Marke' : 'Marken'} dabei` : ''}`); return;
    } if (!me) { this.text('solo', ''); return; }
    const rank = 1 + s.players.filter((p) => p.score > me.score).length;
    this.text('solo', d.mode.id === 'gungame' ? `Platz ${rank}, Waffe ${Math.min(me.score + 1, d.mode.goal)} von ${d.mode.goal}, ${me.score + 1 < LADDER.length ? 'danach ' + WEAPONS[LADDER[me.score + 1]].name : 'letzte Waffe'}` : d.mode.id === 'krone' && s.gold === d.id && !d.running ? 'Renn, sonst zählt es nicht' : `Platz ${rank}, ${me.score} von ${d.mode.goal}`);
  }

  /** Jede Zeile ist ein Balken, der bis zum Punktestand farbig ist. Ganz rechts ist das Ziel. */
  private board(d: HudData, s: NonNullable<HudData['state']>) {
    const teams = d.mode.teams && !s.wave, last = isLast(d.mode.id), by = last ? byPlace : (a: PlayerInfo, b: PlayerInfo) => b.score - a.score || a.deaths - b.deaths, folk = s.wave ? s.players.filter((p) => p.team === 1) : s.players, goal = d.mode.teams ? Math.max(5, ...folk.map((p) => p.score)) : d.mode.goal;
    $('boardtitle').textContent = s.over ?? d.mode.name; $('boardsub').textContent = s.over ? `Nächste Runde in ${Math.ceil(d.next)} s` : d.room === 'LOKAL' ? (s.koop ? `${s.koop.n} von ${s.koop.of} geschafft` : s.wave ? `Welle ${s.wave.n}` : s.party?.solo ? marksText(d.mode.id, s.party.solo) : 'Übungsspiel mit Bots') : `Raum ${d.room}, Ping ${d.ping} ms`;
    const cell = (t: string | number) => el('span', '', String(t));
    const list = (l: PlayerInfo[], head: string) => {
      const box = el('div', 'half'), h = el('div', 'head'); h.append(cell(head), cell('Abschüsse'), ...(last ? [cell(''), cell('Platz')] : [cell('Tode'), cell('Punkte')]));
      box.append(h, ...l.sort(by).map((p) => { const r = el('div', p.id === d.id ? 'row me' : 'row'), f = el('i'); f.style.width = `calc(8px + ${Math.min(1, p.score / goal).toFixed(3)} * (100% - 8px))`; f.style.background = pale(p.color); r.append(f, cell(p.name + (p.bot ? ' (Bot)' : '')), cell(p.kills), cell(p.deaths), cell(p.score)); return r; })); return box;
    };
    $('rows').classList.remove('many');
    if (last) {
      // Viele Spieler: zwei Spalten, die Plätze laufen durch
      const l = [...s.players].sort(by), half = l.length > 12 ? Math.ceil(l.length / 2) : l.length, place = new Map(l.map((p, i) => [p.id, p.out || s.over ? i + 1 : 0])), most = Math.max(1, ...l.map((p) => p.kills));
      const part = (q: PlayerInfo[], head: string) => { const box = list([], head); box.append(...q.map((p) => { const r = el('div', p.id === d.id ? 'row me' : 'row'), f = el('i'), n = place.get(p.id)!; f.style.width = `calc(8px + ${(p.kills / most).toFixed(3)} * (100% - 8px))`; f.style.background = pale(p.color); r.classList.toggle('out', !!p.out && !s.over); r.append(f, cell(p.name + (p.bot ? ' (Bot)' : '')), cell(p.kills), cell(''), cell(n ? `${n}.` : 'dabei')); return r; })); return box; };
      $('rows').classList.add('many'); $('rows').replaceChildren(part(l.slice(0, half), 'Spieler'), ...(half < l.length ? [part(l.slice(half), 'Spieler')] : [])); return;
    }
    if (isSolo(d.mode.id)) { const me = folk.filter((p) => p.id === d.id); $('rows').replaceChildren(list(me, 'Du')); return; }
    if (s.wave) {
      const box = el('div', 'half ups'), h = el('div', 'head'); h.append(cell('Deine Upgrades')); const l = d.lv.flatMap((n, i) => (n ? [[UPGRADES[i].name, n, UPGRADES[i].max] as const] : []));
      box.append(h, ...(l.length ? l.map(([a, n, m]) => { const r = el('div', 'row'); r.append(cell(a), cell(m > 1 ? `Stufe ${n}` : 'aktiv')); return r; }) : [el('p', '', 'Noch keine. Nach jeder Welle gibt es eins.')])); $('rows').replaceChildren(list(folk, 'Überlebende'), box); return;
    }
    $('rows').replaceChildren(...(teams ? [0, 1].map((t) => list(s.players.filter((p) => p.team === t), `${d.mode.sides[t].name}: ${s.teams[t]}`)) : [list([...s.players], `Bis ${d.mode.goal} ${d.mode.unit}`)]));
  }
}
