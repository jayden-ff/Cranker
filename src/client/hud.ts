import * as THREE from 'three';
import type { Zone } from '../shared/maps';
import type { Mode } from '../shared/modes';
import type { ServerMsg } from '../shared/protocol';
import { WEAPONS, type Weapon } from '../shared/weapons';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export interface HudData {
  hp: number; alive: boolean; respawn: number; killer: string; ammo: number; mag: number; weapon: Weapon; other: string; reload: number; spring: number; speed: number; scoped: boolean; aim: boolean; spread: number;
  mode: Mode; state: Extract<ServerMsg, { t: 'state' }> | null; time: number; next: number; id: number; team: number; board: boolean; cam: THREE.PerspectiveCamera; zone: Zone | null; ping: number; room: string; target: string;
}

/** HUD als normales HTML. Es wird nur angefasst, was sich wirklich geändert hat. */
export class Hud {
  private last = new Map<string, string>(); private v = new THREE.Vector3(); private nums: { e: HTMLElement; p: THREE.Vector3; t: number }[] = []; private hitT = 0; private boardT = 0; private bannerT = 0;
  private text(id: string, v: string) { const k = 't' + id; if (this.last.get(k) !== v) { this.last.set(k, v); $(id).textContent = v; } }
  private css(id: string, prop: string, v: string) { const k = prop + id; if (this.last.get(k) !== v) { this.last.set(k, v); $(id).style.setProperty(prop, v); } }
  private show(id: string, on: boolean) { const k = 'h' + id, v = on ? '1' : ''; if (this.last.get(k) !== v) { this.last.set(k, v); $(id).hidden = !on; } }

  hit(head: boolean, dmg: number, x: number, y: number, z: number) {
    const h = $('hitmark'); h.classList.toggle('head', head); h.style.opacity = '1'; this.hitT = 0.14;
    let n = this.nums.find((q) => q.t <= 0); if (!n) { if (this.nums.length > 14) return; n = { e: el('b', 'dmg'), p: new THREE.Vector3(), t: 0 }; $('numbers').append(n.e); this.nums.push(n); }
    n.t = 0.7; n.p.set(x + (Math.random() - 0.5) * 0.4, y + 0.25, z); n.e.textContent = String(dmg); n.e.classList.toggle('head', head); n.e.style.display = '';
  }
  hurt(dx: number, dz: number) { const a = el('i', 'hurt'); a.dataset.a = String(Math.atan2(-dx, -dz)); $('hurts').append(a); setTimeout(() => a.remove(), 900); $('pain').animate([{ opacity: 0.55 }, { opacity: 0 }], 420); }
  dash() { $('streaks').animate([{ opacity: 0.8 }, { opacity: 0 }], 320); }
  spawned() { $('hurts').replaceChildren(); }
  killed(name: string, head: boolean) { const b = $('banner'); b.textContent = head ? `Kopftreffer: ${name}` : `${name} zerlegt`; b.style.opacity = '1'; this.bannerT = 1.5; }
  stage(n: number, of: number, name: string) { const b = $('banner'); b.textContent = `Waffe ${n} von ${of}: ${name}`; b.style.opacity = '1'; this.bannerT = 1.6; }
  feed(by: string, who: string, w: number, head: boolean, c1: number, c2: number, mine: boolean) {
    const l = el('li', mine ? 'mine' : ''), a = el('b', '', by), z = el('b', '', who); a.style.color = hex(c1); z.style.color = hex(c2); l.append(...(by && by !== who ? [a] : []), el('span', '', by && by !== who ? `${WEAPONS[w]?.name ?? ''}${head ? ' · Kopf' : ''}` : w >= 0 ? 'selbst erwischt' : 'abgestürzt'), z);
    if (!by || by === who) l.replaceChildren(z, el('span', '', w >= 0 ? 'hat sich selbst erwischt' : 'ist abgestürzt'));
    const f = $('feed'); f.prepend(l); while (f.children.length > 5) f.lastChild!.remove(); setTimeout(() => l.remove(), 5500);
  }

  update(dt: number, d: HudData) {
    this.text('hp', String(d.hp)); this.css('hpbar', '--v', (d.hp / 100).toFixed(2)); this.css('hpbar', '--c', d.hp > 35 ? 'var(--cream)' : 'var(--red)');
    this.text('ammo', d.weapon.melee ? '' : String(d.ammo)); this.text('mag', d.weapon.melee ? '' : '/ ' + d.mag); this.text('gun', d.weapon.name); this.text('other', d.other); this.css('reload', '--v', d.reload.toFixed(2)); this.show('reload', d.reload > 0);
    this.css('spring', '--v', d.spring.toFixed(2)); $('spring').classList.toggle('ready', d.spring >= 0.5); this.text('speed', d.speed.toFixed(0));
    this.show('scope', d.scoped); this.show('cross', d.alive && !d.scoped && !(d.aim && d.weapon.pellets === 1)); this.show('dot', d.alive && d.aim && !d.scoped); this.css('cross', '--g', Math.round(Math.min(70, 3 + d.spread * 0.8)) + 'px'); this.text('target', d.alive ? d.target : '');
    this.hitT -= dt; if (this.hitT <= 0) this.css('hitmark', 'opacity', '0'), this.last.delete('opacityhitmark');
    this.bannerT -= dt; if (this.bannerT < 0 && this.bannerT > -1) { $('banner').style.opacity = '0'; this.bannerT = -2; }
    for (const n of this.nums) if (n.t > 0) { n.t -= dt; n.p.y += dt * 0.9; const p = this.v.copy(n.p).project(d.cam); if (n.t <= 0 || p.z > 1) n.e.style.display = 'none'; else n.e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`, n.e.style.opacity = String(Math.min(1, n.t * 3)); }
    const yaw = d.cam.rotation.y; for (const a of Array.from($('hurts').children) as HTMLElement[]) a.style.transform = `rotate(${(-(Number(a.dataset.a) - yaw)).toFixed(3)}rad)`;
    this.show('dead', !d.alive && !d.state?.over); if (!d.alive) { this.text('deadby', d.killer ? `${d.killer} hat dich zerlegt` : 'Auseinandergefallen'); this.text('deadin', `Neu aufgezogen in ${Math.max(0, d.respawn).toFixed(1)} s`); }
    const s = d.state; if (!s) return;
    this.text('clock', `${Math.floor(d.time / 60)}:${String(Math.floor(d.time % 60)).padStart(2, '0')}`);
    this.show('teams', d.mode.teams); this.show('solo', !d.mode.teams);
    if (d.mode.teams) { this.text('tred', String(s.teams[0])); this.text('tblue', String(s.teams[1])); this.css('teams', '--me', d.team === 0 ? '0' : '1'); }
    else { const l = [...s.players].sort((a, b) => b.score - a.score), me = l.findIndex((p) => p.id === d.id); this.text('solo', me < 0 ? '' : d.mode.id === 'kette' ? `Waffe ${Math.min(l[me].score + 1, d.mode.goal)} von ${d.mode.goal}, Platz ${me + 1}` : `Platz ${me + 1}, ${l[me].score} von ${d.mode.goal}`); }
    this.show('zonemark', !!d.zone && d.alive);
    if (d.zone) {
      const p = this.v.set(d.zone.x, d.zone.y + 2.4, d.zone.z).project(d.cam), back = p.z > 1; let x = back ? -p.x : p.x, y = back ? -0.9 : p.y; x = Math.max(-0.92, Math.min(0.92, back ? Math.sign(x || 1) * 0.92 : x)); y = Math.max(-0.8, Math.min(0.8, y));
      this.css('zonemark', 'transform', `translate(-50%,-50%) translate(${((x + 1) / 2 * innerWidth).toFixed(0)}px,${((1 - y) / 2 * innerHeight).toFixed(0)}px)`); this.css('zonemark', '--c', ['var(--teamr)', 'var(--teamb)', 'var(--cream)'][s.holder] ?? 'var(--mustard)');
      this.text('zonedist', s.holder === 2 ? 'umkämpft' : `${Math.round(Math.hypot(d.zone.x - d.cam.position.x, d.zone.z - d.cam.position.z))} m`);
    }
    this.show('board', d.board); this.boardT -= dt;
    if (d.board && this.boardT <= 0) { this.boardT = 0.4; this.board(d); }
  }

  private board(d: HudData) {
    const s = d.state!, rows = [...s.players].sort((a, b) => (d.mode.teams ? a.team - b.team : 0) || b.score - a.score || a.deaths - b.deaths);
    $('boardtitle').textContent = s.over ?? d.mode.name; $('boardsub').textContent = s.over ? `Nächste Runde in ${Math.ceil(d.next)} s` : d.room === 'LOKAL' ? 'Übungsspiel mit Bots' : `Raum ${d.room} · Ping ${d.ping} ms`;
    $('rows').replaceChildren(...rows.map((p) => { const r = el('tr', p.id === d.id ? 'me' : ''), n = el('td', '', p.name + (p.bot ? ' (Bot)' : '')), dot = el('i'); dot.style.background = hex(p.color); n.prepend(dot); r.append(n, el('td', '', String(p.kills)), el('td', '', String(p.deaths)), el('td', '', String(p.score))); return r; }));
  }
}
