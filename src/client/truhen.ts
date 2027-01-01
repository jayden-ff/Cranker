import { PARTS, partOf, SLOTS } from '../shared/kits';
import type { MapDef } from '../shared/maps';
import type { GameEvent, PlayerInfo, ServerMsg } from '../shared/protocol';
import { DROP, freeSlot, isOpen, Loot, partSlot, REACH, toDrop, VEST, zoneAt, type LastState } from '../shared/truhen';
import { WEAPONS, type GunState } from '../shared/weapons';
import type { Hud } from './hud';
import type { Sound } from './audio';

type State = Extract<ServerMsg, { t: 'state' }>;
type At = { x: number; y: number; z: number };

/** Reihenfolge am Ende: wer noch steht, nach Abschüssen, dann wer zuletzt rausgeflogen ist */
export const byPlace = (a: PlayerInfo, b: PlayerInfo) => Number(!!a.out) - Number(!!b.out) || (a.rank ?? 99) - (b.rank ?? 99) || b.kills - a.kills || a.deaths - b.deaths;
export const placeOf = (s: State, id: number) => [...s.players].sort(byPlace).findIndex((p) => p.id === id) + 1;

const kills = (n: number) => `${n} ${n === 1 ? 'Abschuss' : 'Abschüsse'}`;
export function lastClock(s: State): string | null { const l = s.party?.last; return !l || s.over ? null : `${l.left} übrig`; }
/** Zeile darunter: Schonfrist, Kreis, eigene Abschüsse */
export function lastLine(s: State, id: number, since: number, glide: boolean, touch: boolean): string | null {
  const l = s.party?.last, me = s.players.find((p) => p.id === id); if (!l || !me) return null;
  if (s.over) return `Platz ${placeOf(s, id)} von ${s.players.length}, ${kills(me.kills)}`;
  if (glide) return touch ? 'Lenken mit dem Stick, Ducken taucht ab' : 'Lenken mit den Lauftasten, Ducken taucht ab';
  if (s.players.length < 2) return 'Warte auf Gegner, schau dich ruhig um';
  const p = Math.ceil(l.peace - since); if (p > 0) return `Schonfrist, noch ${p} s`;
  const z = l.zone, w = Math.ceil(z.wait - z.t - since); return `${w > 0 ? `Kreis schrumpft in ${w} s` : z.t + since < z.wait + z.shrink ? 'Der Kreis schrumpft' : 'Endkampf'}, ${kills(me.kills)}`;
}

export interface Reach { i: number; text: string; cost: string; hint: boolean }
/** Was man hier gerade mit der Taste tun kann. Was von selbst eingesammelt wird, steht nicht dabei */
export function within(map: MapDef, l: LastState, m: At, g: GunState, vest: number): Reach | null {
  const near = (o: At) => (Math.abs(o.y - m.y) < 2.2 ? Math.hypot(o.x - m.x, o.z - m.z) : 99); let best: Reach | null = null, bd = REACH;
  map.chests?.forEach((c, i) => { const d = near(c); if (d < bd && !isOpen(l, i)) { bd = d; best = { i, text: 'Truhe öffnen', cost: '', hint: false }; } }); if (best) return best;
  for (const d of l.drops.map(toDrop)) {
    const q = near(d); if (q >= bd) continue; const at = { i: DROP + d.id, hint: false };
    if (d.kind === Loot.GUN) { const n = SLOTS.filter((_, s) => partOf(d.b, s)).length; best = { ...at, text: freeSlot(g) >= 0 ? `${WEAPONS[d.a].name} nehmen` : `${WEAPONS[g.weapons[g.slot]].name} gegen ${WEAPONS[d.a].name} tauschen`, cost: n ? `${n} ${n === 1 ? 'Aufsatz' : 'Aufsätze'}` : '' }; }
    else if (d.kind === Loot.PART) { const p = PARTS[d.a][d.b - 1]; if (!p) continue; const s = partSlot(g, d.a, d.b, false); best = s < 0 ? { ...at, text: `${p.name}: passt auf keine deiner Waffen`, cost: '', hint: true } : { ...at, text: `${p.name} an ${WEAPONS[g.weapons[s]].name} bauen`, cost: '' }; }
    else if (d.kind === Loot.VEST && d.a <= vest) best = { ...at, text: 'Du trägst schon eine gute Weste', cost: '', hint: true };
    else continue; bd = q;
  }
  return best;
}

/** Ansagen. true = war eine davon */
export function lastNews(e: Extract<GameEvent, { e: 'mode' }>, me: number, map: MapDef, s: State | null, hud: Hud, sound: Sound, sparkle: (c: At) => void): boolean {
  const mine = e.id === me;
  if (e.k === 'chest') { const c = map.chests?.[e.n]; if (c) { sparkle(c); if (mine) { sound.gate(); sound.pickup(); } else sound.clink(c); } }
  else if (e.k === 'take') {
    if (!mine) return true; const kind = e.n % 10, a = Math.floor(e.n / 10) % 100, b = Math.floor(e.n / 1000);
    hud.note(kind === Loot.GUN ? WEAPONS[a]?.name ?? '' : kind === Loot.HEAL ? 'Verband: 50 Leben' : kind === Loot.SPRING ? 'Energie voll' : kind === Loot.VEST ? `Weste: ${a * VEST} Leben mehr` : `${PARTS[a]?.[b - 1]?.name ?? 'Aufsatz'} angebaut: ${PARTS[a]?.[b - 1]?.good ?? ''}`, 2);
    if (kind === Loot.GUN) sound.reload(true); else sound.pickup();
  } else if (e.k === 'circle') { hud.note('Der Kreis schrumpft: ab in die Mitte', 2.6); sound.horn(false); }
  else if (e.k === 'out') { if (!mine && e.n === 2 && s?.players.find((p) => p.id === me && !p.out)) { hud.note('Nur noch einer: das Finale!', 2.4); sound.bell(); } }
  else return false; return true;
}

/** Übersichtskarte oben links: Map von oben, der Kreis, der nächste Kreis und man selbst. Beim Absprung ist sie groß und zeigt die Orte */
export class Karte {
  private box = document.getElementById('karte')!; private c = this.box.querySelector('canvas')!; private name = this.box.querySelector('span')!; private base: HTMLCanvasElement | null = null; private map: MapDef | null = null; private t = 0; private half = 100;
  load(map: MapDef) {
    this.map = map.chests ? map : null; this.box.hidden = true; if (!this.map) return; this.half = Math.max(...map.area) + 3; const n = 640, k = n / this.half / 2, b = (this.base = document.createElement('canvas')); b.width = b.height = n; const g = b.getContext('2d')!;
    g.fillStyle = map.look.water ? '#2f93a3' : '#cfe3f0'; g.fillRect(0, 0, n, n); const at = (v: number) => (v + this.half) * k;
    for (const s of map.solids.filter((o) => !o.clip && o.y1 > -3).sort((p, q) => p.y1 - q.y1)) {
      const low = s.y1 < (map.look.water?.y ?? -2), f = low ? 0.55 : 0.82 + Math.min(0.3, Math.max(0, s.y1) * 0.04), c = s.color, ch = (q: number) => Math.min(255, Math.round((c >> q & 255) * f)); g.fillStyle = low && map.look.water ? '#2a8496' : `rgb(${ch(16)},${ch(8)},${ch(0)})`; g.fillRect(at(s.x0), at(s.z0), (s.x1 - s.x0) * k + 0.6, (s.z1 - s.z0) * k + 0.6);
    }
    for (const d of map.decor) if (d.kind === 'tree' || d.kind === 'tanne' || d.kind === 'zelt' || d.kind === 'dach') { const r = (d.kind === 'dach' ? 0 : d.s ?? 1) * k; if (d.kind === 'dach') { const w = (d.s ?? 4) * 0.9 * k; g.fillStyle = '#' + (d.color ?? 0xa5503c).toString(16).padStart(6, '0'); g.fillRect(at(d.x) - w, at(d.z) - w, w * 2, w * 2); continue; } g.fillStyle = '#' + (d.color ?? 0x5d9b3e).toString(16).padStart(6, '0'); g.beginPath(); g.arc(at(d.x), at(d.z), r, 0, 7); g.fill(); }
  }
  update(dt: number, l: LastState | undefined, me: At & { yaw: number }, since: number, color: number, big: boolean, on: boolean) {
    const m = this.map, show = !!m && !!l && on; if (this.box.hidden === show) this.box.hidden = !show; if (!show || !l || !m || (this.t -= dt) > 0) return; this.t = 0.066;
    if (this.box.classList.contains('big') !== big) this.box.classList.toggle('big', big); const css = this.c.clientWidth || 180, n = Math.round(css * Math.min(2, devicePixelRatio)); if (this.c.width !== n) this.c.width = this.c.height = n;
    const g = this.c.getContext('2d')!, k = n / this.half / 2, at = (v: number) => (v + this.half) * k, px = n / css; g.drawImage(this.base!, 0, 0, n, n);
    const z = zoneAt(l.zone, since); g.beginPath(); g.rect(0, 0, n, n); g.arc(at(z.x), at(z.z), Math.max(0, z.r * k), 0, Math.PI * 2, true); g.fillStyle = 'rgba(176,30,20,0.42)'; g.fill('evenodd'); g.lineWidth = 2 * px; g.strokeStyle = '#ff4a2a'; g.beginPath(); g.arc(at(z.x), at(z.z), Math.max(0, z.r * k), 0, 7); g.stroke();
    if (l.zone.nr > 1) { g.strokeStyle = '#fff'; g.beginPath(); g.arc(at(l.zone.nx), at(l.zone.nz), l.zone.nr * k, 0, 7); g.stroke(); }
    if (big && m.labels) { g.font = `700 ${12 * px}px Barlow, sans-serif`; g.textAlign = 'center'; for (const o of m.labels) { const w = g.measureText(o.name).width + 10 * px; g.fillStyle = '#12181a'; g.fillRect(at(o.x) - w / 2, at(o.z) - 9 * px, w, 18 * px); g.fillStyle = '#fff'; g.fillText(o.name, at(o.x), at(o.z) + 4 * px); } }
    g.save(); g.translate(at(me.x), at(me.z)); g.rotate(-me.yaw); g.beginPath(); const a = 7 * px; g.moveTo(0, -a * 1.25); g.lineTo(a * 0.85, a); g.lineTo(0, a * 0.5); g.lineTo(-a * 0.85, a); g.closePath(); g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fill(); g.lineWidth = 1.5 * px; g.strokeStyle = '#12181a'; g.stroke(); g.restore();
    const here = m.labels?.reduce((p, q) => (Math.hypot(q.x - me.x, q.z - me.z) < Math.hypot(p.x - me.x, p.z - me.z) ? q : p)), t = here && Math.hypot(here.x - me.x, here.z - me.z) < 27 ? here.name : ''; if (this.name.textContent !== t) { this.name.textContent = t; this.name.hidden = !t; }
  }
}
