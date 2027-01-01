import type { Mat, World } from '../shared/collision';
import { clamp } from '../shared/math';
import type { MapId } from '../shared/maps';
import { LUFT, MARKE, TEILE } from './klang/teile';
import klaenge from './klang/klaenge.mp3?url';
import luftHalle from './klang/luft-halle.mp3?url';
import luftHoehle from './klang/luft-hoehle.mp3?url';
import luftMeer from './klang/luft-meer.mp3?url';
import luftNacht from './klang/luft-nacht.mp3?url';
import luftWald from './klang/luft-wald.mp3?url';
import luftWind from './klang/luft-wind.mp3?url';
import type { Cue } from './render/viewmodel';

/** Ort eines Geräuschs. null heißt: bei einem selbst, ohne Richtung */
export interface At { x: number; y: number; z: number }
type Spot = At | null;
type Air = keyof typeof LUFT;

/** Wie klingt der Boden? */
type Ground = 'stein' | 'holz' | 'metall' | 'gras' | 'schnee' | 'sand';
const GROUND: Partial<Record<Mat, Ground>> = { holz: 'holz', blech: 'metall', stahl: 'metall', platte: 'metall', leucht: 'metall', gras: 'gras', schnee: 'schnee', sand: 'sand' };
const IMPACT: Partial<Record<Mat, string>> = { holz: 'ein_holz', blech: 'ein_metall', stahl: 'ein_metall', platte: 'ein_metall', leucht: 'ein_glas', eis: 'ein_glas', gras: 'ein_weich', schnee: 'ein_weich', sand: 'ein_weich' };

/** Welcher Nachhall draußen zu welcher Waffe gehört. Energie- und Nahkampfwaffen haben keinen */
const TAIL: Record<number, string> = {};
for (const [k, l] of Object.entries({ gewehr: [0, 6, 7, 17, 31, 33], pistole: [1, 5, 11, 14, 32], flinte: [3, 4, 8, 12, 13, 29, 37], schwer: [2, 9, 15, 16, 24, 25, 27, 28] })) for (const w of l) TAIL[w] = k;

const AIR_URL: Record<Air, string> = { wind: luftWind, wald: luftWald, nacht: luftNacht, meer: luftMeer, halle: luftHalle, hoehle: luftHoehle };
/** Was man auf jeder Map im Hintergrund hört und wie laut */
const AIR: Record<MapId, Partial<Record<Air, number>>> = {
  himmelsinseln: { wind: 0.9, wald: 0.3 }, vulkaninseln: { wind: 0.7, halle: 0.5 }, schneeinseln: { wind: 1 }, luftschiffe: { wind: 1 }, pilzinseln: { nacht: 0.9, wind: 0.4 }, weitesland: { wald: 0.8, wind: 0.4 }, marktplatz: { wald: 0.5, wind: 0.35 }, freizeitpark: { wald: 0.6, wind: 0.25 }, hafen: { meer: 1 }, dschungel: { wald: 1, nacht: 0.35 }, raumstation: { halle: 1 }, canyon: { wind: 1 }, freibad: { wald: 0.6, meer: 0.3 },
  daecher: { wind: 0.9 }, winterdorf: { wind: 0.9 }, bahnhof: { halle: 0.7, wind: 0.3 }, burg: { wind: 0.6, wald: 0.4 }, insel: { meer: 0.9, wald: 0.35 }, bergwerk: { hoehle: 1 },
};

/** Reichweiten: bis near ungefähr volle Lautstärke, ab far nichts mehr */
const STEP = [4.5, 27], SHOT = [13, 120], BLAST = [18, 150], THING = [9, 60], HIT = [4, 20];
/** So viele Geräusche aus der Welt auf einmal. Die ersten davon mit echter Kopfhörer-Ortung, der Rest nur links und rechts */
const VOICES = 30, SHARP = 14;

/** Lautstärke nach Entfernung, läuft vor der Grenze weich auf null */
export const falloff = (d: number, [near, far]: number[]) => (d >= far ? 0 : 1 / (1 + (d / near) ** 1.5) * Math.min(1, (far - d) / (far * 0.35)));
/** Luft schluckt Höhen: je weiter weg und je mehr Wand dazwischen, desto dumpfer */
export const muffle = (d: number, wall: number) => Math.max(260, 19000 * Math.exp(-d / 48) * (1 - 0.94 * wall ** 0.7));

/** Anteil der Wege zum Ohr, die versperrt sind: 0 freie Sicht, 1 dicke Wand. Um Ecken und über Mauern kommt noch etwas an */
export function walled(w: World, e: At, s: At): number {
  const free = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < 0.3) return true;
    const h = w.ray(ax, ay, az, dx / l, dy / l, dz / l, l - 0.15); return !h.solid || !!h.solid.clip;
  };
  const y = s.y + 1; if (free(e.x, e.y, e.z, s.x, y, s.z)) return 0;
  const dx = s.x - e.x, dz = s.z - e.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 1.3, nz = dx / l * 1.3;
  let shut = 1; if (!free(e.x, e.y, e.z, s.x + nx, y, s.z + nz)) shut++; if (!free(e.x, e.y, e.z, s.x - nx, y, s.z - nz)) shut++; if (!free(e.x, e.y + 1.2, e.z, s.x, y + 1.6, s.z)) shut++;
  return shut / 4;
}
/** Boden unter den Füßen */
export function groundAt(w: World, x: number, y: number, z: number): Ground {
  let top = -Infinity, mat: Mat = 'beton'; for (const s of w.near(x, z, x, z)) if (!s.clip && s.y0 < y + 0.3 && x >= s.x0 - 0.3 && x <= s.x1 + 0.3 && z >= s.z0 - 0.3 && z <= s.z1 + 0.3) { const t = s.ramp === undefined ? s.y1 : Math.min(s.y1, y); if (t <= y + 0.3 && t > top) { top = t; mat = s.mat; } }
  return GROUND[mat] ?? 'stein';
}
/** Oberfläche, in der ein Schuss steckt, oder null */
function matAt(w: World, x: number, y: number, z: number): Mat | null { const e = 0.12; for (const s of w.near(x - e, z - e, x + e, z + e)) if (!s.clip && x > s.x0 - e && x < s.x1 + e && y > s.y0 - e && y < s.y1 + e && z > s.z0 - e && z < s.z1 + e) return s.mat; return null; }

// Eigene Menümusik: vier Akkorde, 16 Sechzehntel pro Takt. Zahlen sind Halbtöne über A2.
const CHORDS = [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]];
/** Reihenfolge der Akkordtöne im Arpeggio, _ ist eine Pause */
const _ = -1, ARP = [0, _, 2, 3, _, 2, 1, _, 3, _, 2, 1, _, 2, 3, 2], BASS = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
// Melodie über acht Takte, ein Eintrag pro Achtel
const LEAD = [24, _, _, 22, _, 19, _, _, 20, _, _, 19, _, 15, _, _, 22, _, _, 19, _, 15, _, 17, 17, _, _, _, 14, _, _, _, 24, _, _, 27, _, 24, _, _, 20, _, 22, _, 24, _, _, _, 27, _, _, 26, _, 22, _, 19, 22, _, _, _, 17, _, _, _];

interface Voice { a: GainNode; s: AudioBufferSourceNode }
interface Opt { at?: Spot; g?: number; rate?: number; range?: number[]; delay?: number; /** Anteil im Raumhall */ wet?: number; /** Tiefpass in Hz */ cut?: number; pan?: number }

/**
 * Klänge kommen fertig gemischt aus einer Datei (siehe werkzeug/klang), deshalb kostet ein Schuss nur eine Handvoll Audio-Knoten.
 * Gerechnet wird im Audio-Thread des Browsers, das Bild wartet nie darauf.
 */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; /** Geräusche der Welt */ private world!: GainNode; private ear!: BiquadFilterNode; /** eigene Waffe, Treffer, Hinweise */ private near!: GainNode; private wet!: GainNode; private room!: GainNode; private hall!: GainNode; private airBus!: GainNode; private airCut!: BiquadFilterNode;
  private noise!: AudioBuffer; private bank: AudioBuffer | null = null; private shift = 0; private file: Promise<ArrayBuffer> | null = null; private vol = 0.6; private live = 0; private voices = 0; private sharp = 0;
  private map: World | null = null; private e: At = { x: 0, y: 0, z: 0 }; private space = true; private airVol = 0.5;

  /** Datei schon holen, solange jemand im Menü ist. Entpackt wird sie erst nach dem ersten Klick */
  preload() { this.file ??= fetch(klaenge).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }); this.file.catch(() => { this.file = null; }); }
  start() {
    if (this.ctx) { void this.ctx.resume(); if (!this.bank && !this.file) this.fill(); return; }
    try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    // Begrenzer: fängt nur Spitzen ab, drückt sonst nichts platt
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 9; lim.attack.value = 0.002; lim.release.value = 0.14; lim.connect(c.destination);
    this.out = g(this.vol, lim); this.near = g(1, this.out); this.ear = c.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 20000; this.ear.Q.value = 0.3; this.ear.connect(this.out); this.world = g(1.15, this.ear);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Zwei Räume, eng und weit. Wie viel davon zu hören ist, richtet sich danach, wo man steht
    this.wet = c.createGain(); this.wet.gain.value = 1; this.room = c.createGain(); this.hall = c.createGain(); this.room.gain.value = 0.1; this.hall.gain.value = 0.15;
    for (const [n, len, tau, cut, gap] of [[this.room, 0.45, 0.09, 6500, 0.004], [this.hall, 1.5, 0.36, 3600, 0.018]] as const) { const v = c.createConvolver(); v.buffer = this.echo(len, tau, cut, gap); this.wet.connect(n); n.connect(v); v.connect(this.ear); }
    this.airCut = c.createBiquadFilter(); this.airCut.type = 'lowpass'; this.airCut.frequency.value = 16000; this.airCut.connect(this.out); this.airBus = g(this.airVol, this.airCut);
    this.fill(); if (this.scene) this.air(...this.scene); this.rain(this.rainy);
  }
  private fill() {
    this.preload(); const c = this.ctx!;
    this.file?.then((b) => c.decodeAudioData(b.slice(0))).then((b) => {
      // MP3 schiebt alles um ein paar Millisekunden, je nach Browser anders: den Knacks am Anfang suchen und danach ausrichten
      const d = b.getChannelData(0), n = Math.floor(b.sampleRate * (MARKE + 0.15)); let p = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[p])) p = i;
      this.shift = p / b.sampleRate - MARKE; this.bank = b;
    }).catch(() => { this.file = null; });
  }
  /** Nachhall eines Raums: ein paar einzelne Echos der Wände, dann dichter Ausklang, links und rechts verschieden */
  private echo(len: number, tau: number, cut: number, gap: number) {
    const c = this.ctx!, r = c.sampleRate, n = Math.floor(len * r), b = c.createBuffer(2, n, r);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / r, k = 1 - Math.exp(-2 * Math.PI * cut * Math.exp(-t / (tau * 2.5)) / r); y += ((Math.random() * 2 - 1) - y) * k; d[i] = t < gap ? 0 : y * Math.exp(-t / tau) * Math.min(1, (t - gap) / (gap * 3)); }
      for (let i = 1; i < 7; i++) { const p = Math.floor((gap * (1 + i * 1.3) + Math.random() * gap) * r); if (p < n) d[p] += (i % 2 ? 0.5 : -0.5) / i; }
    }
    return b;
  }

  // ---------- Ohr und Raum ----------
  private probe = 0; private reach = new Float32Array(12).fill(20); private sky = 1; private wide = 20; private calm = 0;
  /** Jedes Bild: wo das Ohr ist und wohin es schaut. Pro Bild tastet ein einziger Strahl den Raum ab */
  listen(w: World, x: number, y: number, z: number, yaw: number, pitch: number) {
    const e = this.e; e.x = x; e.y = y; e.z = z; this.map = w; const c = this.ctx; if (!c) return;
    const l = c.listener, s = Math.sin(yaw), o = Math.cos(yaw), p = Math.cos(pitch), q = Math.sin(pitch);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = -s * p; l.forwardY.value = q; l.forwardZ.value = -o * p; l.upX.value = s * q; l.upY.value = p; l.upZ.value = o * q; }
    else { l.setPosition(x, y, z); l.setOrientation(-s * p, q, -o * p, s * q, p, o * q); }
    const i = this.probe = (this.probe + 1) % 12, a = i * 2.4, up = i < 2 ? 0.995 : i < 6 ? 0.7 : 0.08, f = Math.sqrt(1 - up * up), h = w.ray(x, y, z, Math.cos(a) * f, up, Math.sin(a) * f, 40); this.reach[i] = h.solid && !h.solid.clip ? h.t : 41; if (i) return;
    let sky = 0, wide = 0; for (let k = 0; k < 12; k++) { if (k < 6 && this.reach[k] > 40) sky++; wide += Math.min(30, this.reach[k]) / 12; }
    this.sky += (sky / 6 - this.sky) * 0.5; this.wide += (wide - this.wide) * 0.5; const big = clamp((this.wide - 4) / 14, 0, 1), t = c.currentTime, shut = 1 - this.sky;
    this.room.gain.setTargetAtTime(shut * (1 - big * 0.7) * 0.75 + 0.05, t, 0.15); this.hall.gain.setTargetAtTime(shut * (0.12 + big * 0.55) + this.sky * 0.1, t, 0.15);
    this.airCut.frequency.setTargetAtTime(900 + 15000 * this.sky ** 1.5, t, 0.3);
  }
  /** Umgebung und Ortung aus den Einstellungen. space: Ortung für Kopfhörer */
  tune(space: boolean, air: number) { this.space = space; this.airVol = air; if (this.ctx) this.airBus.gain.setTargetAtTime(air, this.ctx.currentTime, 0.1); if (this.scene) this.air(...this.scene); }

  // ---------- Umgebung ----------
  private scene: [MapId, boolean] | null = null; private airs: { k: string; g: GainNode; s: AudioBufferSourceNode[] } | null = null; private airBufs = new Map<Air, Promise<AudioBuffer>>();
  /** Hintergrund der Map, null = still. Lädt nur, was die Map braucht */
  air(map: MapId | null, night = false) {
    this.scene = map ? [map, night] : null; const c = this.ctx; if (!c) return; const key = map && this.airVol > 0 ? map + night : ''; if ((this.airs?.k ?? '') === key) return;
    const old = this.airs; if (old) { old.g.gain.setTargetAtTime(0, c.currentTime, 0.3); setTimeout(() => { for (const s of old.s) s.stop(); old.g.disconnect(); }, 1800); } this.airs = null; if (!key) return;
    const g = c.createGain(), me = this.airs = { k: key, g, s: [] as AudioBufferSourceNode[] }; g.gain.value = 0; g.gain.setTargetAtTime(1, c.currentTime, 0.8); g.connect(this.airBus);
    for (const [n, v] of Object.entries(AIR[map!]) as [Air, number][]) {
      const k = night && n === 'wald' ? 'nacht' : n; let b = this.airBufs.get(k); if (!b) { b = fetch(AIR_URL[k]).then((r) => r.arrayBuffer()).then((q) => c.decodeAudioData(q)); b.catch(() => this.airBufs.delete(k)); this.airBufs.set(k, b); }
      // Dieselbe Schleife zweimal versetzt, links und rechts: klingt breit, braucht aber nur eine Spur
      b.then((buf) => { if (this.airs !== me) return; for (const side of [-1, 1]) { const s = c.createBufferSource(), p = c.createStereoPanner(), a = c.createGain(); s.buffer = buf; s.loop = true; s.loopStart = 0.15; s.loopEnd = 0.15 + LUFT[k]; p.pan.value = side * 0.8; a.gain.value = v * 0.6; s.connect(a).connect(p).connect(g); s.start(0, 0.15 + (side > 0 ? LUFT[k] * 0.47 : 0)); me.s.push(s); } }, () => {});
    }
  }

  // ---------- Wetter ----------
  private drops: { g: GainNode; s: AudioBufferSourceNode[] } | null = null; private rainy = 0;
  /** Regenrauschen von 0 bis 1, aus Rauschen gerechnet. Unter einem Dach dämpft es `airCut` wie jede andere Umgebung */
  rain(k: number) {
    this.rainy = k; const c = this.ctx; if (!c) return; const t = c.currentTime;
    if (!k) { const o = this.drops; this.drops = null; if (o) { o.g.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { for (const s of o.s) s.stop(); o.g.disconnect(); }, 1800); } return; }
    if (!this.drops) {
      const g = c.createGain(), n = c.sampleRate * 5, b = c.createBuffer(2, n, c.sampleRate), cut = c.createBiquadFilter(), s = c.createBufferSource(); g.gain.value = 0; cut.type = 'lowpass'; cut.frequency.value = 7500;
      // Grundrauschen, darüber einzelne Tropfen. Anfang und Ende laufen ineinander, damit die Schleife nicht zu hören ist
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), f = Math.floor(c.sampleRate * 0.3); let y = 0, e = 0, q = 0; const r = new Float32Array(n + f); for (let i = 0; i < r.length; i++) { const w = Math.random() * 2 - 1; y += (w - y) * 0.35; if (Math.random() < 0.0016) e = 0.35 + Math.random() * 0.6; e *= 0.993; q += (w * e - q) * 0.5; r[i] = (w - y) * 0.22 + q * 0.5; } for (let i = 0; i < n; i++) d[i] = i < f ? r[i] * Math.sqrt(i / f) + r[n + i] * Math.sqrt(1 - i / f) : r[i]; }
      s.buffer = b; s.loop = true; s.connect(cut).connect(g).connect(this.airBus); s.start(); this.drops = { g, s: [s] };
    }
    this.drops.g.gain.setTargetAtTime(k * 0.34, t, 0.8);
  }
  /** far: 0 schlägt fast nebenan ein, 1 grollt nur in der Ferne */
  thunder(far: number) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.airVol <= 0) return; const t = c.currentTime, len = 3.5 + far * 2, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), v = 1.5 - far * 0.8; s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.5; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.setValueAtTime(900 - far * 650, t); f.frequency.exponentialRampToValueAtTime(70, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.03 + far * 0.35); for (let i = 1; i < 7; i++) g.gain.linearRampToValueAtTime(v * (0.35 + Math.random() * 0.65) * (1 - i / 7), t + 0.1 + far * 0.35 + i * len / 8); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(f).connect(g).connect(this.airBus); s.start(t); s.stop(t + len); s.onended = () => g.disconnect();
  }

  // ---------- Ein Klang aus der Datei ----------
  private last: Record<string, number> = {};
  /** Eine von mehreren Aufnahmen, nie zweimal dieselbe hintereinander */
  private any(name: string, n: number) { const o = this.last[name] ?? 0, i = n < 2 ? 0 : (o + 1 + Math.floor(Math.random() * (n - 1))) % n; this.last[name] = i; return `${name}_${i}`; }
  private play(name: string, o: Opt = {}): Voice | null {
    const c = this.ctx, b = this.bank, part = TEILE[name]; if (!c || !b || !part || c.state !== 'running') return null;
    let g = o.g ?? 1, cut = o.cut ?? 0, wet = o.wet ?? 0; const at = o.at ?? null, rate = o.rate ?? 1, t = c.currentTime + (o.delay ?? 0); let pan: AudioNode | null = null, fine = false;
    if (at) {
      const e = this.e, d = Math.hypot(at.x - e.x, at.y + 1 - e.y, at.z - e.z); g *= falloff(d, o.range ?? THING); if (g < 0.006 || this.voices >= VOICES || (this.voices > VOICES * 0.7 && g < 0.05)) return null;
      const wall = this.map && d > 1 ? walled(this.map, e, at) : 0; cut = Math.min(cut || 20000, muffle(d, wall)); wet = (wet || 0.3) * (1 + Math.min(1.5, d / 25)) * (1 - wall * 0.3); g *= 1 - wall * 0.4;
      if (d > 0.6) { const p = pan = c.createPanner(); fine = this.space && this.sharp < SHARP; p.panningModel = fine ? 'HRTF' : 'equalpower'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = at.x; p.positionY.value = at.y + 1; p.positionZ.value = at.z; } else p.setPosition(at.x, at.y + 1, at.z); if (fine) this.sharp++; }
      this.voices++;
    } else if (o.pan) { const p = pan = c.createStereoPanner(); p.pan.value = o.pan; }
    const s = c.createBufferSource(), a = c.createGain(), nodes: AudioNode[] = [s, a]; s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; let last: AudioNode = s;
    if (cut && cut < 17000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = cut; last.connect(f); last = f; nodes.push(f); }
    last.connect(a); const bus = at ? this.world : this.near; if (pan) { a.connect(pan).connect(bus); nodes.push(pan); } else a.connect(bus);
    if (wet > 0.01) { const w = c.createGain(); w.gain.value = wet; a.connect(w).connect(this.wet); nodes.push(w); }
    s.start(t, Math.max(0, part[0] + this.shift), part[1]); s.onended = () => { for (const n of nodes) n.disconnect(); if (at) { this.voices--; if (fine) this.sharp--; } };
    return { a, s };
  }
  /** Kurz nach einem lauten eigenen Schuss oder Knall tritt alles andere etwas zurück */
  private duck(to: number, back: number) { const c = this.ctx!, g = this.world.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1.15 * to, t, 0.008); g.setTargetAtTime(1.15, t + 0.05, back); }

  // ---------- Waffen ----------
  private tails = new Map<number, Voice[]>();
  /** Echo draußen. Pro Schütze klingt immer nur das letzte aus, sonst wird Dauerfeuer zu Brei */
  private tail(w: number, who: number, at: Spot, g: number) {
    const k = TAIL[w], c = this.ctx; if (!k || !c) return; const v = g * (0.15 + 0.85 * this.sky); for (const o of this.tails.get(who) ?? []) { o.a.gain.setTargetAtTime(0, c.currentTime, 0.05); o.s.stop(c.currentTime + 0.25); }
    const l = (at ? [this.play(this.any('h_' + k, 2), { at, g: v, range: [30, 150] })] : [this.play(`h_${k}_0`, { g: v * 0.75, pan: -0.75, delay: 0.02 }), this.play(`h_${k}_1`, { g: v * 0.75, pan: 0.75, delay: 0.028 })]).filter((a) => !!a); this.tails.set(who, l);
  }
  /** who: wer schießt. left: Rest im Magazin, 0..1 */
  shot(w: number, at: Spot = null, quiet = false, who = 0, left = 1) {
    // Jeder Schuss minimal anders, sonst klingt Dauerfeuer nach Schleife
    const rate = 0.97 + Math.random() * 0.06, name = this.any('s' + w, 2);
    if (at) { this.play(name, { at, rate, g: quiet ? 0.35 : 1.15, range: quiet ? [7, 40] : SHOT, cut: quiet ? 3200 : 0 }); if (!quiet) this.tail(w, who, at, 0.9); return; }
    this.play(name, { rate, g: quiet ? 0.5 : 0.95, cut: quiet ? 3600 : 0, wet: quiet ? 0.1 : 0.3 }); if (!this.bank) return; if (!quiet) { this.tail(w, 0, null, 1); if (TAIL[w]) this.duck(0.72, 0.12); }
    // Das letzte Viertel im Magazin tickt immer höher
    if (left < 0.26) this.tone('square', 0.025, 0.07, 2600 - left * 4000, 1500, 0, 0.012);
  }
  private whizAt = 0; private hitAt = 0;
  /** Eine fremde Kugel fliegt von a nach b: kommt sie dicht am Ohr vorbei, pfeift es genau dort */
  bullet(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const c = this.ctx, e = this.e; if (!c) return; const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz, k = l ? ((e.x - ax) * dx + (e.y - ay) * dy + (e.z - az) * dz) / l : 0;
    if (k > 0.08 && k < 1 && c.currentTime > this.whizAt) { const x = ax + dx * k, y = ay + dy * k, z = az + dz * k, d = Math.hypot(x - e.x, y - e.y, z - e.z); if (d < 3) { this.whizAt = c.currentTime + 0.05; this.play(this.any('pfeif', 4), { at: { x, y: y - 1, z }, g: 1.3 * (1 - d / 4), range: [6, 20], rate: 0.92 + Math.random() * 0.16, wet: 0.15 }); } }
    this.impact(bx, by, bz);
  }
  /** Einschlag in der Nähe, klingt nach dem, was getroffen wurde */
  impact(x: number, y: number, z: number, mat?: Mat) {
    const c = this.ctx, w = this.map; if (!c || !w || c.currentTime < this.hitAt || Math.hypot(x - this.e.x, y - this.e.y, z - this.e.z) > HIT[1]) return; const m = mat ?? matAt(w, x, y, z); if (!m) return; this.hitAt = c.currentTime + 0.03;
    const at = { x, y: y - 1, z }, n = IMPACT[m] ?? 'ein_stein'; this.play(this.any(n, 3), { at, g: 0.75, range: HIT, rate: 0.9 + Math.random() * 0.2 }); if (n !== 'ein_weich' && n !== 'ein_holz' && Math.random() < (n === 'ein_metall' ? 0.3 : 0.1)) this.play(this.any('quer', 3), { at, g: 0.6, range: HIT, rate: 0.85 + Math.random() * 0.35, delay: 0.01 });
  }
  /** Hülse fällt neben einem auf den Boden */
  casing(shell: boolean) { this.play(shell ? this.any('patrone', 2) : this.any('huelse', 3), { g: 0.4, rate: 0.9 + Math.random() * 0.25, delay: 0.38 + Math.random() * 0.12, pan: 0.45, wet: 0.2 }); }
  /** Explosion. size: Radius in Metern */
  boom(at: Spot = null, g = 1, size = 4) {
    const k = clamp(size / 4, 0.35, 1.6); this.play(this.any('knall', 3), { at, g: g * (0.55 + k * 0.5), range: [BLAST[0] * k, BLAST[1]], rate: (1.18 - k * 0.2) * (0.95 + Math.random() * 0.1), wet: 0.35 }); if (!at || !this.ctx) return;
    // Ganz nah: für einen Moment sind die Ohren zu
    const d = Math.hypot(at.x - this.e.x, at.y - this.e.y, at.z - this.e.z); if (d < size * 1.3 && size > 2) { const f = this.ear.frequency, t = this.ctx.currentTime + 0.12; f.cancelScheduledValues(t); f.setTargetAtTime(900, t, 0.03); f.setTargetAtTime(this.hurtCut, t + 0.35, 0.3); }
  }
  hole(at: Spot) { this.play('loch', { at, g: 1.1, range: BLAST }); }
  zap(at: Spot) { this.play(this.any('blitz', 2), { at, rate: 0.9 + Math.random() * 0.2 }); }
  clink(at: Spot = null, g = 1) { this.play('klirr', { at, g: g * 0.8, rate: 0.95 + Math.random() * 0.1 }); }

  // ---------- Bewegung ----------
  /** Schritt: power 0..1, bei fremden Schritten mit Ort */
  step(ground: Ground, at: Spot = null, power = 1, rate = 1) { this.play(this.any('sch_' + ground, 5), at ? { at, g: 1.9 * power, range: power < 0.5 ? [STEP[0] * 0.7, STEP[1] * 0.6] : STEP, rate: rate * (0.94 + Math.random() * 0.12), wet: 0.22 } : { g: 0.42 * power, rate: 0.94 + Math.random() * 0.12, pan: this.foot = this.foot > 0 ? -0.12 : 0.12, wet: 0.18 }); }
  private foot = 0.12;
  under(x: number, y: number, z: number): Ground { return this.map ? groundAt(this.map, x, y, z) : 'stein'; }
  jump(at: Spot = null) { this.play(this.any('sprung', 2), at ? { at, g: 1, range: STEP } : { g: 0.9 }); }
  land(at: Spot = null, power = 1) { this.play(this.any('landen', 2), at ? { at, g: 1.3 * power, range: STEP, wet: 0.25 } : { g: 0.35 + 0.45 * power, wet: 0.2 }); }
  slide(at: Spot = null) { this.play('rutschen', at ? { at, g: 1.3, range: STEP } : { g: 0.75, rate: 0.95 + Math.random() * 0.1, wet: 0.15 }); }
  dash(at: Spot = null) { this.play(this.any('dash', 2), at ? { at, g: 1, range: [7, 36] } : { g: 0.8, wet: 0.12 }); }
  /** Abpraller: mit jedem weiteren etwas höher */
  bounce(n: number, at: Spot = null) { const rate = 1 + n * 0.14; this.play(this.any('wumms', 2), { at, g: 0.55, rate: rate * 1.25, range: [7, 36] }); this.play('dash_1', { at, g: 0.6, rate: rate * 1.15, range: [7, 36], delay: 0.03 }); }
  stamp(k: number, at: Spot = null) { this.play(this.any('wumms', 2), { at, g: 0.6 + k * 0.55, rate: 1.1 - k * 0.2, range: [9, 45], wet: 0.3 }); }
  release(at: Spot = null) { this.play('dash_0', { at, g: 0.9, rate: 1.3, range: [7, 36] }); if (!at) { this.tone('sine', 0.3, 0.14, 150, 880, 0); this.tone('triangle', 0.34, 0.05, 440, 1900, 0, 0.02); } }
  /** Kurzes Zischen bei jeder Vierteldrehung im Flug */
  click(q: number) { if (this.ctx) this.hiss(0.09, 0.14, 1200 + q * 500, 2200 + q * 700, 1.4, 0); }
  /** Jeder Trick am Stück ist ein Ton höher */
  link(n: number) { this.play('klang', { g: 0.55, rate: 0.56 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] / 12), wet: 0.15 }); }
  hot() { if (!this.ctx) return; this.hiss(0.4, 0.26, 500, 5000, 1, 0); [0, 7, 12, 16].forEach((s, i) => this.play('klang', { g: 0.5, rate: 0.56 * 2 ** (s / 12), delay: 0.1 + i * 0.045, wet: 0.2 })); }

  // ---------- Treffer ----------
  /** Treffer klingen höher, je mehr Leben schon fehlt. part 0..1 */
  hit(head: boolean, part = 0) { this.play(head ? 'kopf' : 'treffer', { g: head ? 0.85 : 0.8, rate: 1 + part * 0.45 }); }
  /** Abschuss: in einer Serie steigt der Ton mit. */
  kill(chain = 1, head = false) {
    const f = 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, Math.max(0, chain - 1))] / 12); this.play('abschuss', { g: 0.95, wet: 0.12 }); this.play('klang', { g: 0.75, rate: f * 0.5, delay: 0.02, wet: 0.15 }); this.play('klang', { g: 0.7, rate: f * 0.75, delay: 0.075, pan: 0.2, wet: 0.15 });
    if (chain > 1) this.play('klang', { g: 0.5, rate: f, delay: 0.13, pan: -0.2, wet: 0.2 }); if (head) this.play('kopf', { g: 0.75, delay: 0.015, wet: 0.15 });
  }
  /** Magazin rastet nach einem Abschuss ein */
  rewind() { this.play('g_in', { g: 0.45, rate: 1.25, delay: 0.14 }); }
  hurt() { this.play(this.any('aua', 3), { g: 0.85, rate: 0.94 + Math.random() * 0.12 }); }
  die() { this.play('aus', { g: 1, wet: 0.3 }); }
  private beat = 0; private hurtCut = 20000;
  /** Wenig Leben: das Herz klopft, die Welt wird dumpfer. part 0..1 */
  pulse(dt: number, part: number) {
    const low = part > 0 && part < 0.3, cut = low ? 3500 + part * 20000 : 20000; if (cut !== this.hurtCut && this.ctx) { this.hurtCut = cut; this.ear.frequency.setTargetAtTime(cut, this.ctx.currentTime, 0.25); }
    if (!low) { this.beat = 0; return; } if ((this.beat -= dt) <= 0) { this.beat = 0.62 + part * 1.1; this.play('herz', { g: 1.1 - part * 1.6 }); }
  }

  // ---------- Handgriffe ----------
  reload(done: boolean) { this.play(done ? 'g_bolt' : 'g_out', { g: 0.8 }); }
  /** Handgriffe an der Waffe, passend zur Animation */
  gear(c: Cue) { this.play('g_' + c, { g: c === 'raise' || c === 'look' ? 0.7 : 0.9, rate: 0.95 + Math.random() * 0.1, pan: c === 'out' || c === 'in' || c === 'cell' ? -0.15 : 0.1, wet: 0.08 }); }
  empty() { this.play('g_leer', { g: 0.8 }); }

  // ---------- Zombies ----------
  /** Knurren: große klingen tiefer */
  growl(at: Spot, size = 1) { if (size > 1.8) { this.play(this.any('bruell', 2), { at, g: 1, rate: clamp(1.5 / size, 0.55, 1), range: BLAST }); return; } this.play(this.any('knurr', 5), { at, g: 1.2, rate: clamp(1 / size, 0.6, 1.4) * (0.88 + Math.random() * 0.24), range: [6, 34], wet: 0.25 }); }
  scream(at: Spot) { this.play('schrei', { at, g: 1, rate: 0.92 + Math.random() * 0.16, range: [12, 70] }); }
  /** Ein Zombie geht zu Boden */
  splat(at: Spot, size = 1) { this.play(this.any('matsch', 4), { at, g: 1, rate: clamp(1.1 / size, 0.6, 1.3) * (0.9 + Math.random() * 0.2), range: [7, 40] }); }

  // ---------- Hinweise und Melodien ----------
  /** Knopf im Menü: gedrückt oder nur überfahren */
  ui(press: boolean) { this.play(press ? 'ui_klick' : 'ui_rauf', { g: press ? 0.9 : 0.5, rate: 0.98 + Math.random() * 0.04 }); }
  /** Abzeichen: Schlag und heller Ton, im Takt der Anzeige */
  stamps(n: number) { for (let i = 0; i < n; i++) { const t = 0.12 + i * 0.085; this.play('treffer', { g: 0.5, rate: 0.7, delay: t }); this.play('klang', { g: 0.8, rate: 0.749 * 2 ** ([0, 4, 7, 12][i] / 12), delay: t, wet: 0.2 }); } }
  /** Eine Ente in der Nähe. loud = gefunden */
  quack(at: Spot, loud = false) { for (let i = 0; i < (loud ? 3 : 2); i++) this.play(`quak_${i % 2}`, { at, g: 0.8, rate: 0.96 + Math.random() * 0.08, delay: i * 0.17, range: [3, 15] }); }
  level() { if (!this.ctx) return; [587, 740, 880, 1175].forEach((f, i) => this.tone('sine', 0.5, 0.16, f, f, 0, 0.05 + i * 0.09)); }
  finish(won: boolean) { if (!this.ctx) return; (won ? [587, 740, 880, 1175, 880, 1175, 1480] : [880, 740, 659, 587]).forEach((f, i) => { this.tone('sine', 0.7, 0.2, f, f, 0, 0.5 + i * (won ? 0.13 : 0.24)); this.tone('triangle', 0.2, 0.05, f * 3, f * 3, 0, 0.5 + i * (won ? 0.13 : 0.24)); }); }
  /** Neue Welle: zwei Hörner, beim Boss eines tiefer */
  horn(boss: boolean) { if (!this.ctx) return; (boss ? [87, 65, 65] : [131, 98]).forEach((f, i) => { this.tone('sawtooth', 0.9, 0.13, f, f * 0.97, 0, i * 0.32); this.tone('square', 0.9, 0.05, f * 2.01, f * 1.95, 0, i * 0.32); }); }
  pickup() { if (!this.ctx) return; [523, 784, 1047, 1568].forEach((f, i) => { this.tone('triangle', 0.25, 0.14, f, f, 0, i * 0.045); this.tone('sine', 0.4, 0.07, f * 2, f * 2, 0, i * 0.045); }); }
  stage() { [0, 4, 7, 12].forEach((s, i) => this.play('klang', { g: 0.7, rate: 0.42 * 2 ** (s / 12), delay: i * 0.055, wet: 0.15 })); }
  /** Zündschnur der Bombe */
  tick(at: Spot, hot: boolean) { this.play('tick', { at, g: 0.9, rate: hot ? 1.45 : 1 }); }
  /** Pfiff aus dem Versteck */
  whistle(at: Spot) {
    const c = this.ctx; if (!c) return; let pan = 0, g = 1; if (at) { const e = this.e, dx = at.x - e.x, dz = at.z - e.z, l = c.listener, d = Math.hypot(dx, dz) || 1, fx = l.forwardX?.value ?? 0, fz = l.forwardZ?.value ?? -1; pan = clamp((dz * fx - dx * fz) / d, -1, 1) * 0.8; g = Math.max(0.12, clamp(1 - d / 70, 0, 1) ** 2); }
    this.tone('sine', 0.16, 0.34 * g, 1500, 2350, pan); this.tone('sine', 0.3, 0.34 * g, 2500, 1350, pan, 0.2);
  }
  /** Schweres Tor rollt */
  gate() { this.play('tor', { g: 1, wet: 0.3 }); }
  /** Strom springt an */
  power() { this.play('strom', { g: 0.9, wet: 0.2 }); }
  bell() { if (!this.ctx) return; for (const f of [523, 1307, 2090]) this.tone('sine', 1.4, 0.16, f, f * 0.998, 0); }
  volume(v: number) { this.vol = v; if (this.ctx) this.out.gain.value = v; }

  // ---------- Menümusik: Bass, Arpeggio und leises Schlagzeug, alle acht Takte kommt die Melodie dazu ----------
  private loop = 0; private at = 0; private pos = 0; private mus: GainNode | null = null; private musVol = 0.5;
  music(on: boolean) {
    if (!on || !this.musVol) { clearInterval(this.loop); this.loop = 0; const m = this.mus; if (m && this.ctx) { m.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12); this.mus = null; setTimeout(() => m.disconnect(), 1500); } return; }
    if (this.loop || !this.ctx) return;
    const c = this.ctx, S = 60 / 104 / 4; this.mus = c.createGain(); this.mus.gain.value = this.musVol; this.mus.connect(this.out); this.at = c.currentTime + 0.15; this.pos = 0;
    this.loop = window.setInterval(() => {
      if (document.hidden) { this.at = Math.max(this.at, c.currentTime + 0.3); return; }
      if (this.at < c.currentTime) this.at = c.currentTime + 0.05;
      while (this.at < c.currentTime + 0.5) {
        const i = this.pos++, k = i % 16, bar = Math.floor(i / 16), ch = CHORDS[bar % 4], t = this.at + (k % 2 ? S * 0.12 : 0), full = bar % 16 >= 4;
        if (BASS[k]) this.note(ch[0], 0.15, t, S * 2.6, 'sawtooth', 420);
        if (ARP[k] !== _) this.note(ch[ARP[k]] + 12, 0.05, t, 0.32, 'square', 900 + 700 * Math.sin(i / 64 * Math.PI));
        if (k === 0) for (const n of ch.slice(1)) this.note(n + 12, 0.022, t, S * 15, 'sawtooth', 700);
        if (full && k % 8 === 0) this.kick(t); if (full && k % 8 === 4) this.brush(t, 0.12, 0.13, 1800); if (k % 2 === 0) this.brush(t, k % 4 ? 0.035 : 0.018, 0.04, 7500);
        const l = LEAD[(bar % 8) * 8 + k / 2]; if (bar % 16 >= 8 && k % 2 === 0 && l !== _) this.note(l, 0.07, t, 0.55, 'triangle', 3000);
        this.at += S;
      }
    }, 180);
  }
  musicVolume(v: number, playing: boolean) { this.musVol = v; if (this.mus) this.mus.gain.value = v; this.music(playing); }
  private note(semi: number, g: number, t: number, len: number, type: OscillatorType, cut: number) {
    const c = this.ctx!, o = c.createOscillator(), f = c.createBiquadFilter(), a = c.createGain(); o.type = type; o.frequency.value = 110 * 2 ** (semi / 12); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(cut * 2, t); f.frequency.exponentialRampToValueAtTime(cut * 0.6, t + len);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.008); a.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(f).connect(a).connect(this.mus!); o.start(t); o.stop(t + len);
  }
  private kick(t: number) { const c = this.ctx!, o = c.createOscillator(), a = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); a.gain.setValueAtTime(0.3, t); a.gain.exponentialRampToValueAtTime(0.0006, t + 0.22); o.connect(a).connect(this.mus!); o.start(t); o.stop(t + 0.22); }
  private brush(t: number, g: number, len: number, f: number) { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; b.type = 'highpass'; b.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(b).connect(a).connect(this.mus!); s.start(t, Math.random() * 0.8, len); }

  // ---------- Live erzeugte Töne für Melodien ----------
  private hiss(len: number, g: number, f0: number, f1: number, q: number, pan: number, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx!; if (this.live > 40) return; this.live++; const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(), p = c.createStereoPanner(), t = c.currentTime;
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); p.pan.value = pan; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f).connect(a).connect(p).connect(this.near); s.start(0, Math.random()); s.stop(t + len); s.onended = () => { this.live--; p.disconnect(); };
  }
  private tone(type: OscillatorType, len: number, g: number, f0: number, f1: number, pan: number, delay = 0) {
    const c = this.ctx!; if (this.live > 64) return; this.live++;
    const o = c.createOscillator(), t = c.currentTime + delay, a = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    a.gain.setValueAtTime(0.0001, c.currentTime); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(p).connect(this.near); o.start(t); o.stop(t + len); o.onended = () => { this.live--; p.disconnect(); };
  }
}
