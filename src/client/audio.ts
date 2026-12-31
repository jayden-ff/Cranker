import type { Cue } from './render/viewmodel';

/** Rauschen: 'h', Länge, Lautstärke, Filter von/bis, Güte, Typ. Ton: Wellenform, Länge, Lautstärke, Frequenz von/bis, Verzögerung. */
type Layer = ['h', number, number, number, number, number, BiquadFilterType?] | [OscillatorType, number, number, number, number, number?];
const SHOTS: Layer[][] = [
  [['h', 0.13, 0.5, 2600, 500, 0.8], ['square', 0.06, 0.16, 320, 90], ['triangle', 0.09, 0.1, 1900, 1500]],
  [['h', 0.07, 0.38, 3800, 1400, 1.2], ['sawtooth', 0.045, 0.1, 520, 210]],
  [['h', 0.42, 0.75, 3000, 180, 0.6], ['triangle', 0.35, 0.3, 900, 60], ['sine', 0.5, 0.09, 2400, 2200]],
  [['h', 0.26, 0.9, 1500, 160, 0.5, 'lowpass'], ['square', 0.12, 0.22, 170, 45]],
  [['h', 0.2, 0.45, 700, 250, 1.5], ['sine', 0.18, 0.5, 260, 70]],
  [['h', 0.09, 0.42, 2200, 800, 0.9], ['triangle', 0.08, 0.25, 700, 180]],
  // Salvengewehr knackt hell, Maschinengewehr hämmert, Doppelflinte wummst
  [['h', 0.1, 0.46, 3000, 800, 0.9], ['square', 0.05, 0.15, 380, 120], ['triangle', 0.06, 0.1, 2300, 1700]],
  [['h', 0.12, 0.55, 1500, 380, 0.8], ['square', 0.06, 0.17, 190, 70]],
  [['h', 0.34, 1, 1100, 90, 0.4, 'lowpass'], ['square', 0.16, 0.26, 130, 36], ['triangle', 0.08, 0.12, 1700, 1500, 0.05]],
  [['h', 0.2, 0.5, 2100, 350, 0.8], ['triangle', 0.22, 0.24, 520, 110], ['sine', 0.05, 0.16, 1800, 1750, 0.1]],
  [['h', 0.2, 0.3, 1100, 380, 0.7], ['h', 0.12, 0.14, 3200, 1500, 0.8]],
  [['h', 0.05, 0.2, 1800, 900, 1.5], ['sine', 0.08, 0.34, 1400, 520], ['sine', 0.06, 0.12, 3300, 3200, 0.03]],
  [['h', 0.16, 0.35, 600, 260, 1.2], ['sine', 0.2, 0.5, 210, 70]],
  [['h', 0.5, 0.8, 4200, 500, 0.4, 'highpass'], ['sine', 0.24, 0.6, 140, 34]],
  [['h', 0.07, 0.34, 2700, 1100, 1], ['triangle', 0.06, 0.2, 830, 260], ['triangle', 0.06, 0.16, 1010, 320, 0.022]],
  [['h', 0.32, 0.85, 2200, 180, 0.6], ['sine', 0.22, 0.55, 190, 48], ['triangle', 0.12, 0.14, 1400, 500]],
  [['sawtooth', 0.22, 0.2, 2600, 130], ['h', 0.24, 0.5, 6000, 1200, 2], ['square', 0.3, 0.06, 60, 58]],
  [['h', 0.16, 0.6, 1000, 200, 0.7], ['square', 0.1, 0.3, 105, 48], ['triangle', 0.1, 0.12, 1250, 1180]],
  [['sine', 0.3, 0.26, 240, 480], ['sine', 0.3, 0.18, 362, 720], ['h', 0.1, 0.2, 1500, 800, 1]],
  [['h', 0.16, 0.34, 900, 3800, 1.3]],
  // Blitz, Laser, Frost, Schwarm, Schwerkraft, Teilchenkanone, Säure
  [['h', 0.12, 0.42, 5200, 1500, 3], ['sawtooth', 0.09, 0.16, 1700, 140], ['square', 0.05, 0.08, 95, 60, 0.02]],
  [['sawtooth', 0.07, 0.07, 420, 400], ['sine', 0.08, 0.12, 1260, 1190]],
  [['h', 0.1, 0.22, 7000, 3600, 2.5], ['sine', 0.12, 0.14, 2900, 1500], ['triangle', 0.05, 0.08, 4200, 3900, 0.015]],
  [['h', 0.2, 0.32, 900, 3200, 1.1], ['triangle', 0.12, 0.18, 330, 760]],
  [['sine', 0.5, 0.5, 320, 38], ['sawtooth', 0.35, 0.09, 90, 260], ['h', 0.24, 0.3, 700, 180, 1]],
  [['sawtooth', 0.5, 0.24, 1900, 55], ['sine', 0.6, 0.5, 150, 34], ['h', 0.42, 0.6, 7000, 500, 0.8], ['triangle', 0.5, 0.12, 2640, 660, 0.03]],
  [['h', 0.14, 0.3, 500, 1300, 2], ['sine', 0.14, 0.2, 240, 110]],
  // Revolver, Unterhebel, Automatikflinte, Armbrust, Minigun, Kompakt-MP, Bullpup, Schwert, Axt, Sägeblatt, Haftbombe, Puls
  [['h', 0.26, 0.85, 2400, 170, 0.6], ['sine', 0.2, 0.5, 175, 46], ['triangle', 0.16, 0.14, 1750, 620, 0.02]],
  [['h', 0.3, 0.8, 1700, 140, 0.5], ['square', 0.12, 0.22, 150, 44], ['triangle', 0.2, 0.12, 980, 420, 0.03]],
  [['h', 0.2, 0.9, 1300, 160, 0.5], ['sine', 0.16, 0.5, 130, 42], ['square', 0.04, 0.1, 900, 300, 0.03]],
  [['triangle', 0.16, 0.34, 210, 90], ['h', 0.09, 0.22, 2600, 900, 1.6], ['sine', 0.22, 0.12, 640, 210, 0.01]],
  [['h', 0.055, 0.48, 2100, 650, 0.8], ['square', 0.045, 0.16, 165, 70]],
  [['h', 0.055, 0.36, 3300, 1300, 1], ['triangle', 0.045, 0.16, 760, 240]],
  [['h', 0.1, 0.5, 2000, 480, 0.8], ['square', 0.055, 0.17, 240, 84], ['triangle', 0.04, 0.08, 1500, 1100, 0.01]],
  [['h', 0.2, 0.36, 1400, 4600, 1.6], ['sine', 0.26, 0.05, 2900, 2500, 0.03]],
  [['h', 0.32, 0.46, 420, 1700, 1.1], ['sine', 0.2, 0.22, 120, 60, 0.14]],
  [['h', 0.14, 0.3, 2500, 5200, 2.6], ['sawtooth', 0.26, 0.08, 1250, 2300], ['sine', 0.1, 0.4, 210, 70]],
  [['h', 0.13, 0.42, 700, 220, 1], ['sine', 0.17, 0.55, 230, 62], ['triangle', 0.05, 0.12, 900, 500, 0.02]],
  [['sine', 0.08, 0.26, 1850, 560], ['sawtooth', 0.05, 0.09, 980, 300], ['h', 0.05, 0.16, 5200, 2600, 2]],
];

// Eigene Menümusik: vier Akkorde, 16 Sechzehntel pro Takt. Zahlen sind Halbtöne über A2.
const CHORDS = [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]];
/** Reihenfolge der Akkordtöne im Arpeggio, _ ist eine Pause */
const _ = -1, ARP = [0, _, 2, 3, _, 2, 1, _, 3, _, 2, 1, _, 2, 3, 2], BASS = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
// Melodie über acht Takte, ein Eintrag pro Achtel
const LEAD = [24, _, _, 22, _, 19, _, _, 20, _, _, 19, _, 15, _, _, 22, _, _, 19, _, 15, _, 17, 17, _, _, _, 14, _, _, _, 24, _, _, 27, _, 24, _, _, 20, _, 22, _, 24, _, _, _, 27, _, _, 26, _, 22, _, 19, 22, _, _, _, 17, _, _, _];

/** Alle Geräusche werden live erzeugt. Keine Audiodateien. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private vol = 0.6; private live = 0;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  /** Menümusik: Bass, Arpeggio und leises Schlagzeug, alle acht Takte kommt die Melodie dazu */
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
  /** Abzeichen: Schlag und heller Ton, im Takt der Anzeige */
  stamps(n: number) { if (!this.ctx) return; for (let i = 0; i < n; i++) { const f = 784 * 2 ** ([0, 4, 7, 12][i] / 12), t = 0.12 + i * 0.085; this.tone('square', 0.03, 0.1, 420, 160, 0, t); this.tone('triangle', 0.22, 0.17, f, f, 0, t); this.tone('sine', 0.12, 0.06, f * 2.76, f * 2.74, 0, t); } }
  /** Eine Ente in der Nähe. loud = gefunden */
  quack(near: number, pan: number, loud = false) { if (!this.ctx || near < 0.03) return; const g = near * near; for (let i = 0; i < (loud ? 3 : 2); i++) { this.tone('sawtooth', 0.13, 0.13 * g, 520 - i * 30, 330, pan, i * 0.17); this.hiss(0.12, 0.2 * g, 1500, 900, 5, pan); } }
  level() { if (!this.ctx) return; [587, 740, 880, 1175].forEach((f, i) => this.tone('sine', 0.5, 0.16, f, f, 0, 0.05 + i * 0.09)); }
  finish(won: boolean) { if (!this.ctx) return; (won ? [587, 740, 880, 1175, 880, 1175, 1480] : [880, 740, 659, 587]).forEach((f, i) => { this.tone('sine', 0.7, 0.2, f, f, 0, 0.5 + i * (won ? 0.13 : 0.24)); this.tone('triangle', 0.2, 0.05, f * 3, f * 3, 0, 0.5 + i * (won ? 0.13 : 0.24)); }); }
  volume(v: number) { this.vol = v; if (this.ctx) this.out.gain.value = v; }

  private env(len: number, g: number, pan: number) {
    const c = this.ctx!, a = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; a.gain.setValueAtTime(g, c.currentTime); a.gain.exponentialRampToValueAtTime(0.0008, c.currentTime + len); a.connect(p).connect(this.out); return a;
  }
  private hiss(len: number, g: number, f0: number, f1: number, q: number, pan: number, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx!; if (this.live > 40) return; this.live++;
    const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, c.currentTime); f.frequency.exponentialRampToValueAtTime(f1, c.currentTime + len);
    s.connect(f).connect(this.env(len, g, pan)); s.start(0, Math.random()); s.stop(c.currentTime + len); s.onended = () => this.live--;
  }
  private tone(type: OscillatorType, len: number, g: number, f0: number, f1: number, pan: number, delay = 0) {
    const c = this.ctx!; if (this.live > 64) return; this.live++;
    const o = c.createOscillator(), t = c.currentTime + delay, a = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    a.gain.setValueAtTime(0.0001, c.currentTime); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(p).connect(this.out); o.start(t); o.stop(t + len); o.onended = () => this.live--;
  }
  /** near 0..1 = Lautstärke nach Entfernung */
  shot(w: number, near = 1, pan = 0, left = 1) {
    // Jeder Schuss minimal anders, sonst klingt Dauerfeuer nach Schleife
    if (!this.ctx || near < 0.03) return; const g = near * near, v = 0.96 + Math.random() * 0.08;
    for (const l of SHOTS[w] ?? SHOTS[0]) if (l[0] === 'h') this.hiss(l[1], l[2] * g, l[3] * v, l[4] * v, l[5], pan, l[6]); else this.tone(l[0], l[1], l[2] * g, l[3] * v, l[4] * v, pan, l[5]);
    // Das letzte Viertel im Magazin tickt immer höher
    if (left < 0.26) this.tone('square', 0.025, 0.1, 2600 - left * 4000, 1500, 0, 0.012);
  }
  clink(near: number, pan: number) { if (!this.ctx) return; const g = near * near; this.tone('sine', 0.09, 0.22 * g, 3400, 3300, pan); this.tone('sine', 0.12, 0.12 * g, 5200, 5100, pan, 0.02); }
  zap(near: number, pan: number) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.14, 0.3 * g, 6500, 2200, 3, pan); this.tone('sawtooth', 0.12, 0.09 * g, 2400, 300, pan, 0.01); }
  hole(near: number, pan: number) { if (!this.ctx || near < 0.03) return; const g = near * near; this.tone('sine', 1.05, 0.55 * g, 46, 190, pan); this.tone('sawtooth', 1, 0.06 * g, 120, 900, pan); this.hiss(1, 0.35 * g, 200, 2600, 1.4, pan); }
  /** Knurren: tief und rau, große klingen tiefer */
  growl(near: number, pan: number, size = 1) { if (!this.ctx || near < 0.05) return; const g = near * near, f = (78 + Math.random() * 34) / size, l = 0.45 + Math.random() * 0.4; this.tone('sawtooth', l, 0.16 * g, f * 1.25, f * 0.7, pan); this.tone('sawtooth', l, 0.12 * g, f * 1.31, f * 0.74, pan, 0.01); this.hiss(l, 0.32 * g, 520 / size, 240 / size, 3.5, pan); }
  /** Ein Zombie geht zu Boden */
  scream(near: number, pan: number) { if (!this.ctx || near < 0.03) return; const g = near * near; this.tone('sawtooth', 0.9, 0.16 * g, 620, 980, pan); this.tone('square', 0.9, 0.07 * g, 655, 890, pan, 0.02); this.hiss(0.9, 0.4 * g, 1800, 3200, 2.5, pan); }
  splat(near: number, pan: number, size = 1) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.18, 0.5 * g, 900 / size, 160, 0.9, pan, 'lowpass'); this.tone('sine', 0.16, 0.25 * g, 170 / size, 50, pan); }
  /** Neue Welle: zwei Hörner, beim Boss eines tiefer */
  horn(boss: boolean) { if (!this.ctx) return; (boss ? [87, 65, 65] : [131, 98]).forEach((f, i) => { this.tone('sawtooth', 0.9, 0.13, f, f * 0.97, 0, i * 0.32); this.tone('square', 0.9, 0.05, f * 2.01, f * 1.95, 0, i * 0.32); }); }
  pickup() { if (!this.ctx) return; [523, 784, 1047, 1568].forEach((f, i) => { this.tone('triangle', 0.25, 0.14, f, f, 0, i * 0.045); this.tone('sine', 0.4, 0.07, f * 2, f * 2, 0, i * 0.045); }); }
  stage() { if (!this.ctx) return; [440, 554, 659, 880].forEach((f, i) => this.tone('square', 0.09, 0.09, f, f, 0, i * 0.055)); }
  /** Zündschnur der Bombe */
  tick(near: number, pan: number, hot: boolean) { if (!this.ctx) return; const g = near * near; this.tone('square', 0.035, 0.12 * g, hot ? 1760 : 1175, hot ? 1500 : 990, pan); this.hiss(0.025, 0.14 * g, 5200, 3600, 2, pan); }
  /** Pfiff aus dem Versteck */
  whistle(near: number, pan: number) { if (!this.ctx || near < 0.03) return; const g = Math.max(0.12, near * near); this.tone('sine', 0.16, 0.34 * g, 1500, 2350, pan); this.tone('sine', 0.3, 0.34 * g, 2500, 1350, pan, 0.2); }
  boom(near: number, pan: number) { if (!this.ctx) return; const g = near * near; this.hiss(0.7, 1.1 * g, 900, 50, 0.4, pan, 'lowpass'); this.tone('sine', 0.5, 0.7 * g, 110, 28, pan); for (let i = 0; i < 3; i++) this.tone('triangle', 0.15, 0.07 * g, 1500 + i * 730, 1300 + i * 600, pan, 0.08 + i * 0.07); }
  /** Eigener Schuss: kurzer Druck im Bauch dazu, je nach Wucht der Waffe */
  thump(kick: number) { if (!this.ctx) return; const k = Math.min(1, kick / 0.05); this.tone('sine', 0.07 + k * 0.09, 0.18 + k * 0.4, 130 + k * 30, 42, 0); }
  /** Treffer klingen höher, je mehr Leben schon fehlt. part 0..1 */
  hit(head: boolean, part = 0) { if (!this.ctx) return; const f = (head ? 1900 : 1080) * (1 + part * 0.55); this.tone('triangle', 0.08, 0.32, f, f * 0.94, 0); this.tone('square', 0.018, 0.08, f * 2.4, f * 1.8, 0); if (head) this.tone('sine', 0.2, 0.2, 3150, 3100, 0, 0.02); }
  /** Abschuss: in einer Serie steigt der Ton mit. */
  kill(chain = 1, head = false) {
    if (!this.ctx) return; const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, Math.max(0, chain - 1))] / 12);
    this.hiss(0.13, 0.5, 5200, 900, 0.7, 0); this.tone('sine', 0.16, 0.6, 190, 46, 0); this.tone('triangle', 0.24, 0.26, f, f, 0, 0.02); this.tone('triangle', 0.3, 0.24, f * 1.5, f * 1.5, 0, 0.07);
    for (let i = 0; i < 4; i++) this.tone('sine', 0.045, 0.12, f * (2 + i * 0.35), f * (2.4 + i * 0.35), 0, 0.1 + i * 0.035); if (head) this.tone('sine', 0.5, 0.2, 2637, 2630, 0, 0.03);
  }
  /** Magazin rastet nach einem Abschuss ein */
  rewind() { if (!this.ctx) return; this.hiss(0.03, 0.16, 2600, 1800, 1.5, 0); this.tone('square', 0.03, 0.07, 620, 380, 0, 0.16); }
  hurt() { if (!this.ctx) return; this.tone('square', 0.1, 0.16, 190, 90, 0); this.hiss(0.1, 0.25, 900, 300, 1, 0); }
  die() { if (!this.ctx) return; for (let i = 0; i < 6; i++) this.tone('triangle', 0.12, 0.2, 900 - i * 110, 700 - i * 100, 0, i * 0.07); }
  jump() { if (this.ctx) this.tone('sine', 0.13, 0.16, 190, 420, 0); }
  land() { if (this.ctx) this.hiss(0.09, 0.3, 420, 140, 0.8, 0, 'lowpass'); }
  step(i: number) { if (this.ctx) this.hiss(0.045, 0.1, i % 2 ? 900 : 720, 380, 2, 0); }
  slide() { if (this.ctx) this.hiss(0.42, 0.24, 2400, 700, 1.3, 0); }
  dash(near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.32, 0.5 * g, 700, 3600, 0.9, pan); this.tone('sine', 0.2, 0.22 * g, 120, 300, pan); }
  /** Abpraller: mit jedem weiteren etwas höher */
  bounce(n: number, near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near, k = 1 + n * 0.16; this.tone('sine', 0.26, 0.34 * g, 170 * k, 620 * k, pan); this.tone('triangle', 0.18, 0.16 * g, 1150 * k, 480 * k, pan); this.hiss(0.08, 0.32 * g, 1800, 500, 1.2, pan); }
  stamp(k: number, near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.16, (0.4 + k * 0.4) * g, 520, 90, 0.6, pan, 'lowpass'); this.tone('sine', 0.2, 0.4 * g, 150, 46, pan); this.tone('square', 0.12, 0.05 * g, 900, 260, pan, 0.02); }
  release(near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.tone('sine', 0.3, 0.32 * g, 150, 880, pan); this.tone('triangle', 0.34, 0.1 * g, 440, 1900, pan, 0.02); }
  /** Kurzes Zischen bei jeder Vierteldrehung im Flug */
  click(q: number) { if (!this.ctx) return; this.hiss(0.09, 0.16, 1200 + q * 500, 2200 + q * 700, 1.4, 0); }
  /** Jeder Trick am Stück ist ein Ton höher */
  link(n: number) { if (!this.ctx) return; const f = 587 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] / 12); this.tone('triangle', 0.16, 0.11, f, f, 0); }
  hot() { if (!this.ctx) return; this.hiss(0.4, 0.3, 500, 5000, 1, 0); [587, 880, 1175, 1480].forEach((f, i) => this.tone('triangle', 0.4, 0.13, f, f, 0, 0.12 + i * 0.045)); }
  reload(done: boolean) { if (!this.ctx) return; if (done) { this.tone('square', 0.04, 0.13, 900, 500, 0); return; } this.hiss(0.06, 0.2, 1800, 900, 1.6, 0); this.tone('square', 0.035, 0.09, 420, 260, 0, 0.02); this.tone('square', 0.03, 0.09, 700, 420, 0, 0.42); }
  /** Handgriffe an der Waffe, passend zur Animation */
  gear(c: Cue) {
    if (!this.ctx) return; const v = 0.94 + Math.random() * 0.12, click = (f: number, g: number, d = 0) => { this.tone('square', 0.022, g, f * v, f * 0.55 * v, 0, d); this.tone('triangle', 0.045, g * 0.9, f * 2.3 * v, f * 1.9 * v, 0, d); };
    if (c === 'out') { click(620, 0.08); this.hiss(0.13, 0.2, 2600, 1100, 1.6, 0); }
    else if (c === 'in') { this.hiss(0.05, 0.3, 1500, 600, 1.1, 0); click(410, 0.15); this.tone('sine', 0.07, 0.24, 170, 80, 0); click(900, 0.06, 0.05); }
    else if (c === 'cell') { click(520, 0.12); this.tone('sine', 0.09, 0.2, 180, 90, 0); this.tone('sine', 0.34, 0.1, 330, 990, 0, 0.05); this.tone('triangle', 0.3, 0.04, 660, 1980, 0, 0.06); }
    else if (c === 'bolt') { this.hiss(0.07, 0.24, 2300, 3400, 1.8, 0); click(700, 0.1); click(480, 0.15, 0.1); this.tone('sine', 0.05, 0.16, 210, 110, 0, 0.1); }
    else if (c === 'pump') { this.hiss(0.09, 0.32, 1500, 800, 1.2, 0); click(360, 0.15); click(520, 0.17, 0.15); this.tone('sine', 0.07, 0.22, 160, 75, 0, 0.15); }
    else if (c === 'shell') { this.hiss(0.04, 0.16, 2100, 1300, 1.6, 0); click(760, 0.1, 0.02); }
    else if (c === 'open') { click(560, 0.12); this.hiss(0.08, 0.2, 1700, 900, 1.3, 0); }
    else if (c === 'close') { this.tone('sine', 0.08, 0.28, 180, 75, 0); click(430, 0.17); this.hiss(0.04, 0.26, 2600, 1200, 1.2, 0); }
    else if (c === 'raise') { this.hiss(0.14, 0.09, 700, 1500, 0.9, 0); click(880, 0.035, 0.11); }
    else if (c === 'lever') { this.hiss(0.06, 0.28, 1900, 900, 1.3, 0); click(520, 0.16); click(700, 0.17, 0.12); this.tone('sine', 0.06, 0.2, 190, 90, 0, 0.12); }
    else if (c === 'cock') { for (let i = 0; i < 4; i++) click(420 + i * 60, 0.05, i * 0.03); this.tone('triangle', 0.16, 0.12, 150, 260, 0); click(330, 0.2, 0.13); }
    else if (c === 'spin') { this.tone('sawtooth', 0.55, 0.07, 70, 330, 0); this.hiss(0.5, 0.16, 500, 1900, 1.8, 0); }
    else if (c === 'look') this.hiss(0.2, 0.07, 600, 1200, 0.9, 0);
  }
  empty() { if (this.ctx) this.tone('square', 0.03, 0.08, 1500, 1100, 0); }
  /** Schweres Tor rollt */
  gate() { if (!this.ctx) return; this.hiss(1.2, 0.4, 260, 120, 0.8, 0, 'lowpass'); for (let i = 0; i < 7; i++) this.tone('square', 0.05, 0.06, 150 + (i % 2) * 40, 90, 0, i * 0.16); this.tone('sine', 0.3, 0.4, 70, 40, 0, 1.15); }
  /** Strom springt an */
  power() { if (!this.ctx) return; this.tone('sawtooth', 1.6, 0.13, 40, 120, 0); this.tone('sine', 1.6, 0.25, 50, 100, 0); this.hiss(0.25, 0.3, 5000, 2400, 3, 0); }
  bell() { if (!this.ctx) return; for (const f of [523, 1307, 2090]) this.tone('sine', 1.4, 0.16, f, f * 0.998, 0); }
}
