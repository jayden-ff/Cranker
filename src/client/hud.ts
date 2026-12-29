import * as THREE from 'three';
import { Move } from '../shared/movement';
import type { Mode } from '../shared/modes';
import type { PlayerInfo, ServerMsg } from '../shared/protocol';
import { LADDER, WEAPONS, type Weapon } from '../shared/weapons';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

const lin = (v: number) => (v / 255) ** 2.2;
const light = (c: number) => 0.2126 * lin(c >> 16) + 0.7152 * lin((c >> 8) & 255) + 0.0722 * lin(c & 255);
/** Schriftfarbe, die auf diesem Lack lesbar ist */
const ink = (c: number) => (light(c) > 0.18 ? '#12181a' : '#fff');
/** Lack so weit aufhellen, dass dunkle Schrift darauf lesbar bleibt */
function pale(c: number) { let k = 0, o = c; while (light(o) < 0.3 && k < 1) { k += 0.05; o = [16, 8, 0].reduce((n, s) => n | (Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * k) << s), 0); } return hex(o); }

export interface HudData {
  hp: number; alive: boolean; respawn: number; killer: string; ammo: number; mag: number; weapon: Weapon; other: string; reload: number; spring: number; speed: number; scoped: boolean; aim: boolean; spread: number;
  mode: Mode; state: Extract<ServerMsg, { t: 'state' }> | null; time: number; next: number; id: number; team: number; color: number; board: boolean; cam: THREE.PerspectiveCamera; zone: { x: number; y: number; z: number; text: string } | null; running: boolean; chain: number; hot: number; ping: number; room: string; target: string;
}

const IDS = ['hp', 'hpfill', 'speed', 'spring', 'springfill', 'springkey', 'ammo', 'ammoslot', 'ammofill', 'gun', 'other', 'belt', 'cross', 'dot', 'scope', 'hitmark', 'target', 'banner', 'dead', 'deadby', 'deadin', 'clock', 'solo', 'tred', 'tblue', 'zonemark', 'zonedist', 'board', 'pain', 'streaks', 'numbers', 'hurts', 'feed', 'flow', 'flowname'] as const;
type Id = (typeof IDS)[number];

/**
 * HUD als normales HTML. Regel: Lack ist da, blankes Blech ist weg.
 * Damit es fast nichts kostet: Elemente werden einmal gesucht, nur echte Änderungen landen im DOM,
 * und alles, was sich laufend bewegt, bewegt sich über transform statt über Größe oder Position.
 */
export class Hud {
  private e = Object.fromEntries(IDS.map((i) => [i, $(i)])) as Record<Id, HTMLElement>; private teeth = Array.from(this.e.flow.querySelectorAll('i')); private arms = Array.from(this.e.cross.children) as HTMLElement[];
  private holes = matchMedia('(pointer: coarse)').matches ? 10 : 20; private last: Record<string, string | number | boolean> = {}; private v = new THREE.Vector3(); private nums: { e: HTMLElement; p: THREE.Vector3; t: number }[] = []; private hitT = 0; private boardT = 0; private bannerT = 0; private speedT = 0; private seen: HudData['state'] = null;
  private is(k: string, v: string | number | boolean) { if (this.last[k] === v) return false; this.last[k] = v; return true; }
  private text(id: Id, v: string | number) { if (this.is(id, v)) this.e[id].textContent = String(v); }
  private show(id: Id, on: boolean) { if (this.is('h' + id, on)) this.e[id].hidden = !on; }
  /** kurzes Aufblitzen; danach ist das Element ganz weg und belegt keine Bildebene */
  private flash(id: Id, from: number, ms: number) { const e = this.e[id]; e.hidden = false; const a = e.animate([{ opacity: from }, { opacity: 0 }], ms); a.onfinish = () => { if (e.getAnimations().length === 0) e.hidden = true; }; }

  hit(head: boolean, dmg: number, x: number, y: number, z: number) {
    this.e.hitmark.classList.toggle('head', head); this.show('hitmark', true); this.hitT = 0.14;
    let n = this.nums.find((q) => q.t <= 0); if (!n) { if (this.nums.length > 14) return; n = { e: el('b', 'dmg'), p: new THREE.Vector3(), t: 0 }; this.e.numbers.append(n.e); this.nums.push(n); }
    n.t = 0.7; n.p.set(x + (Math.random() - 0.5) * 0.4, y + 0.25, z); n.e.textContent = String(dmg); n.e.classList.toggle('head', head); n.e.hidden = false;
  }
  hurt(dx: number, dz: number) { const a = el('i', 'hurt'); a.dataset.a = String(Math.atan2(-dx, -dz)); this.e.hurts.append(a); setTimeout(() => a.remove(), 900); this.flash('pain', 0.9, 420); }
  dash() { this.flash('streaks', 0.8, 320); }
  /** Name des letzten Kniffs über der Feder */
  trick(name: string) { this.text('flowname', name); }
  spawned() { this.e.hurts.replaceChildren(); }
  private say(t: string, s: number) { this.text('banner', t); this.show('banner', true); this.bannerT = s; }
  killed(name: string, head: boolean) { this.say(head ? `Kopftreffer: ${name}` : `${name} zerlegt`, 1.5); }
  note(t: string, s = 1.6) { this.say(t, s); }
  stage(n: number, of: number, name: string) { this.say(`Waffe ${n} von ${of}: ${name}`, 1.6); }
  feed(by: string, who: string, w: number, head: boolean, c1: number, c2: number, mine: boolean) {
    const chip = (t: string, c: number) => { const b = el('b', '', t); b.style.background = hex(c); b.style.color = ink(c); return b; };
    const l = el('li', mine ? 'mine' : ''), z = chip(who, c2);
    if (by && by !== who) l.append(chip(by, c1), el('span', '', `${WEAPONS[w]?.name ?? ''}${head ? ', Kopf' : ''}`), z); else l.append(z, el('span', '', w >= 0 ? 'hat sich selbst erwischt' : 'ist abgestürzt'));
    const f = this.e.feed; f.prepend(l); while (f.children.length > 5) f.lastChild!.remove(); setTimeout(() => l.remove(), 5500);
  }

  update(dt: number, d: HudData) {
    const e = this.e, w = d.weapon;
    if (this.is('color', d.color)) { const s = $('hud').style; s.setProperty('--lack', hex(d.color)); s.setProperty('--tinte', ink(d.color)); }
    if (this.is('hpv', d.hp)) { this.text('hp', d.hp); e.hpfill.style.transform = `translateX(${d.hp - 100}%)`; e.belt.classList.toggle('low', d.hp <= 35); }
    // Bei großen Magazinen steht ein Loch für mehrere Schuss, sonst werden die Löcher zu fein
    const per = Math.ceil(d.mag / this.holes), slots = Math.ceil(d.mag / per), full = d.reload > 0 ? Math.floor(d.reload * slots) : Math.ceil(d.ammo / per);
    if (this.is('gunid', w.id)) { this.text('gun', w.name); e.belt.classList.toggle('melee', !!w.melee); e.ammoslot.style.setProperty('--n', String(slots)); }
    this.text('ammo', w.melee ? '' : d.ammo); this.text('other', d.mode.id === 'kette' ? '' : d.other);
    if (this.is('full', full / slots)) e.ammofill.style.transform = `translateX(${(100 - full / slots * 100).toFixed(3)}%)`;
    if (this.is('reload', d.reload > 0)) e.ammoslot.classList.toggle('reload', d.reload > 0);
    const sp = Math.round(d.spring * 100);
    if (this.is('springv', sp)) { e.springfill.style.transform = `translateY(${100 - sp}%)`; e.springkey.style.transform = `rotate(${(sp * 3.6).toFixed(0)}deg)`; }
    if (this.is('ready', d.spring >= 0.5)) e.spring.classList.toggle('ready', d.spring >= 0.5);
    // Kette: ein Zahn pro Kniff. Überdreht: alle Zähne lackiert, sie laufen mit der Zeit ab
    this.show('flow', d.alive && (d.chain > 0 || d.hot > 0));
    const teeth = d.hot > 0 ? Math.ceil(d.hot / Move.HOT_TIME * 5) : Math.min(5, d.chain);
    if (this.is('teeth', teeth)) this.teeth.forEach((t, i) => t.classList.toggle('on', i < teeth));
    if (this.is('hot', d.hot > 0)) e.flow.classList.toggle('hot', d.hot > 0);
    this.speedT -= dt; if (this.speedT <= 0) { this.speedT = 0.1; this.text('speed', d.speed.toFixed(0) + ' m/s'); }
    this.show('scope', d.scoped); this.show('cross', d.alive && !d.scoped && !(d.aim && w.pellets === 1)); this.show('dot', d.alive && d.aim && !d.scoped); this.text('target', d.alive ? d.target : '');
    const g = Math.round(Math.min(70, 3 + d.spread * 0.8)); if (this.is('gap', g)) this.arms.forEach((a, i) => { a.style.transform = i < 2 ? `translateY(${i ? g : -g}px)` : `translateX(${i > 2 ? g : -g}px)`; });
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) this.show('hitmark', false);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.show('banner', false);
    for (const n of this.nums) if (n.t > 0) { n.t -= dt; n.p.y += dt * 0.9; const p = this.v.copy(n.p).project(d.cam); if (n.t <= 0 || p.z > 1) { n.t = 0; n.e.hidden = true; } else { n.e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`; n.e.style.opacity = Math.min(1, n.t * 3).toFixed(2); } }
    if (e.hurts.firstChild) { const yaw = d.cam.rotation.y; for (const a of Array.from(e.hurts.children) as HTMLElement[]) a.style.transform = `rotate(${(yaw - Number(a.dataset.a)).toFixed(3)}rad)`; }
    this.show('dead', !d.alive && !d.state?.over); if (!d.alive) { this.text('deadby', d.killer ? `${d.killer} hat dich zerlegt` : 'Auseinandergefallen'); this.text('deadin', `Neu aufgezogen in ${Math.max(0, d.respawn).toFixed(1).replace('.', ',')} s`); }
    const s = d.state; if (!s) return;
    const t = Math.floor(d.time); if (this.is('sec', t)) this.text('clock', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    // Platz und Punkte ändern sich nur mit einer neuen Nachricht vom Server
    if (this.seen !== s || (s.gold === d.id && this.is('running', d.running))) { this.seen = s; this.score(d, s); }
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
    const teams = d.mode.teams; this.show('tred', teams); this.show('tblue', teams);
    const me = s.players.find((p) => p.id === d.id);
    if (teams) {
      if (this.is('sides', d.mode.id)) (['tred', 'tblue'] as const).forEach((t, i) => { const c = d.mode.sides[i].color; this.e[t].style.background = hex(c); this.e[t].style.color = d.mode.id === 'rost' ? ink(c) : ''; });
      this.text('tred', s.teams[0]); this.text('tblue', s.teams[1]);
      const n = me?.carry ?? 0, side = d.mode.sides[d.team]?.name ?? '';
      this.text('solo', d.mode.id === 'rost' ? (s.teams[0] === 0 ? 'Gleich rostet einer' : d.team === 0 ? 'Rost: steck alle an' : 'Rette deinen Lack') : `bis ${d.mode.goal}, du bist ${side}${n ? `, ${n} Schlüssel dabei` : ''}`); return;
    } if (!me) { this.text('solo', ''); return; }
    const rank = 1 + s.players.filter((p) => p.score > me.score).length;
    this.text('solo', d.mode.id === 'kette' ? `Platz ${rank}, Waffe ${Math.min(me.score + 1, d.mode.goal)} von ${d.mode.goal}, ${me.score + 1 < LADDER.length ? 'danach ' + WEAPONS[LADDER[me.score + 1]].name : 'letzte Waffe'}` : s.gold === d.id && !d.running ? 'Renn, sonst zählt es nicht' : `Platz ${rank}, ${me.score} von ${d.mode.goal}`);
  }

  /** Jede Zeile ist ein Blechstreifen, der bis zum Punktestand lackiert ist. Ganz rechts ist das Ziel. */
  private board(d: HudData, s: NonNullable<HudData['state']>) {
    const teams = d.mode.teams, by = (a: PlayerInfo, b: PlayerInfo) => b.score - a.score || a.deaths - b.deaths, goal = teams ? Math.max(5, ...s.players.map((p) => p.score)) : d.mode.goal;
    $('boardtitle').textContent = s.over ?? d.mode.name; $('boardsub').textContent = s.over ? `Nächste Runde in ${Math.ceil(d.next)} s` : d.room === 'LOKAL' ? 'Übungsspiel mit Bots' : `Raum ${d.room}, Ping ${d.ping} ms`;
    const cell = (t: string | number) => el('span', '', String(t));
    const list = (l: PlayerInfo[], head: string) => {
      const box = el('div', 'half'), h = el('div', 'head'); h.append(cell(head), cell('Abschüsse'), cell('Tode'), cell('Punkte'));
      box.append(h, ...l.sort(by).map((p) => { const r = el('div', p.id === d.id ? 'row me' : 'row'), f = el('i'); f.style.width = `calc(8px + ${Math.min(1, p.score / goal).toFixed(3)} * (100% - 8px))`; f.style.background = pale(p.color); r.append(f, cell(p.name + (p.bot ? ' (Bot)' : '')), cell(p.kills), cell(p.deaths), cell(p.score)); return r; })); return box;
    };
    $('rows').replaceChildren(...(teams ? [0, 1].map((t) => list(s.players.filter((p) => p.team === t), `${d.mode.sides[t].name}: ${s.teams[t]}`)) : [list([...s.players], `Bis ${d.mode.goal} ${d.mode.unit}`)]));
  }
}
