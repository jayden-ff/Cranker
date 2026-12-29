/** Rauschen: 'h', Länge, Lautstärke, Filter von/bis, Güte, Typ. Ton: Wellenform, Länge, Lautstärke, Frequenz von/bis, Verzögerung. */
type Layer = ['h', number, number, number, number, number, BiquadFilterType?] | [OscillatorType, number, number, number, number, number?];
const SHOTS: Layer[][] = [
  [['h', 0.13, 0.5, 2600, 500, 0.8], ['square', 0.06, 0.16, 320, 90], ['triangle', 0.09, 0.1, 1900, 1500]],
  [['h', 0.07, 0.38, 3800, 1400, 1.2], ['sawtooth', 0.045, 0.1, 520, 210]],
  [['h', 0.42, 0.75, 3000, 180, 0.6], ['triangle', 0.35, 0.3, 900, 60], ['sine', 0.5, 0.09, 2400, 2200]],
  [['h', 0.26, 0.9, 1500, 160, 0.5, 'lowpass'], ['square', 0.12, 0.22, 170, 45]],
  [['h', 0.2, 0.45, 700, 250, 1.5], ['sine', 0.18, 0.5, 260, 70]],
  [['h', 0.09, 0.42, 2200, 800, 0.9], ['triangle', 0.08, 0.25, 700, 180]],
  // Dreiklang klingt nach Pfeife, Kaffeemühle knirscht, Doppelkolben wummst
  [['h', 0.08, 0.34, 2400, 900, 1], ['square', 0.09, 0.11, 587, 570], ['square', 0.09, 0.07, 880, 860]],
  [['h', 0.1, 0.45, 1100, 420, 2.2], ['sawtooth', 0.05, 0.12, 150, 95]],
  [['h', 0.34, 1, 1100, 90, 0.4, 'lowpass'], ['square', 0.16, 0.26, 130, 36], ['triangle', 0.08, 0.12, 1700, 1500, 0.05]],
  [['h', 0.2, 0.5, 2100, 350, 0.8], ['triangle', 0.22, 0.24, 520, 110], ['sine', 0.05, 0.16, 1800, 1750, 0.1]],
  [['h', 0.08, 0.24, 5200, 3600, 3], ['sawtooth', 0.06, 0.05, 940, 1020]],
  [['h', 0.05, 0.2, 1800, 900, 1.5], ['sine', 0.08, 0.34, 1400, 520], ['sine', 0.06, 0.12, 3300, 3200, 0.03]],
  [['h', 0.16, 0.35, 600, 260, 1.2], ['sine', 0.2, 0.4, 210, 90], ['triangle', 0.05, 0.1, 2400, 2400, 0.09], ['triangle', 0.05, 0.1, 2400, 2400, 0.17]],
  [['h', 0.5, 0.8, 4200, 500, 0.4, 'highpass'], ['sine', 0.24, 0.6, 140, 34]],
  [['h', 0.07, 0.34, 2700, 1100, 1], ['triangle', 0.06, 0.2, 830, 260], ['triangle', 0.06, 0.16, 1010, 320, 0.022]],
  [['sine', 0.07, 0.8, 380, 900], ['h', 0.12, 0.6, 1300, 300, 0.7], ['h', 0.35, 0.09, 5200, 6800, 1]],
  [['sawtooth', 0.22, 0.2, 2600, 130], ['h', 0.24, 0.5, 6000, 1200, 2], ['square', 0.3, 0.06, 60, 58]],
  [['h', 0.16, 0.6, 1000, 200, 0.7], ['square', 0.1, 0.3, 105, 48], ['triangle', 0.1, 0.12, 1250, 1180]],
  [['sine', 0.3, 0.26, 240, 480], ['sine', 0.3, 0.18, 362, 720], ['h', 0.1, 0.2, 1500, 800, 1]],
  [['h', 0.2, 0.3, 500, 1500, 1.6], ['triangle', 0.18, 0.14, 1950, 1900, 0.06]],
];

// Eigene Melodie der Spieluhr: ein Walzer, sechs Achtel pro Takt. Zahlen sind Halbtöne über D5, _ ist eine Pause.
const _ = -99, TUNE = [
  4, _, 7, _, 12, _, 11, _, 9, _, 7, _, 9, _, 12, _, 5, _, 7, _, _, _, _, _, 5, _, 9, _, 14, _, 12, _, 11, _, 9, _, 7, 9, 7, _, 4, _, 2, _, _, _, _, _,
  4, 7, 12, _, 16, _, 14, _, 11, _, 7, _, 9, 12, 17, _, 16, _, 14, _, _, _, 12, _, 5, _, 9, _, 12, _, 11, 12, 14, _, 11, _, 12, _, 7, _, 4, _, 0, _, _, _, _, _,
];
// Begleitung je Takt: Basston und zwei Akkordtöne
const D = [-24, -5, 0], A = [-29, -10, -5], G = [-19, -7, 0], E = [-22, -7, -3], BASS = [D, A, G, D, E, G, D, A, D, A, G, A, G, A, D, D];

/** Alle Geräusche werden live erzeugt: Blech, Federn, Dampf. Keine Audiodateien. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private vol = 0.6; private live = 0;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  /** Spieluhr im Menü. Sie läuft gegen Ende langsamer und wird dann hörbar neu aufgezogen. */
  private box = 0; private at = 0; private pos = 0; private mus: GainNode | null = null; private musVol = 0.5;
  music(on: boolean) {
    if (!on || !this.musVol) { clearInterval(this.box); this.box = 0; const m = this.mus; if (m && this.ctx) { m.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12); this.mus = null; setTimeout(() => m.disconnect(), 1500); } return; }
    if (this.box || !this.ctx) return;
    const c = this.ctx; this.mus = c.createGain(); this.mus.gain.value = this.musVol; this.mus.connect(this.out); this.at = c.currentTime + 0.15; this.pos = 0;
    this.box = window.setInterval(() => {
      if (document.hidden) { this.at = Math.max(this.at, c.currentTime + 0.3); return; }
      if (this.at < c.currentTime) this.at = c.currentTime + 0.05;
      while (this.at < c.currentTime + 0.5) {
        const i = this.pos, bar = Math.floor(i / 6), b = BASS[bar], k = i % 6, slow = Math.max(0, i - 78) / 18;
        if (TUNE[i] !== _) this.pluck(TUNE[i], 0.13, this.at); if (k % 2 === 0) this.pluck(b[k / 2], k ? 0.045 : 0.08, this.at + 0.008);
        this.at += 0.205 * (1 + slow * slow * 1.3);
        if (++this.pos >= TUNE.length) { this.pos = 0; for (let j = 0; j < 9; j++) this.pluck(31 + (j % 2) * 3, 0.02, this.at + 0.5 + j * 0.09, 0.03); this.at += 1.7; }
      }
    }, 180);
  }
  musicVolume(v: number, playing: boolean) { this.musVol = v; if (this.mus) this.mus.gain.value = v; this.music(playing); }
  /** Zinke der Spieluhr: Grundton und ein heller, schnell verklingender Oberton */
  private pluck(semi: number, g: number, t: number, len = 1.5) {
    const c = this.ctx!, f = 587.33 * 2 ** (semi / 12);
    for (const [m, v, l] of [[1, 1, len], [3.01, 0.22, len * 0.3]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g * v, t + 0.004); a.gain.exponentialRampToValueAtTime(0.0004, t + l); o.connect(a).connect(this.mus!); o.start(t); o.stop(t + l); }
  }
  /** Abzeichen werden eingestanzt: Schlag und heller Blechton, im Takt der Anzeige */
  stamps(n: number) { if (!this.ctx) return; for (let i = 0; i < n; i++) { const f = 784 * 2 ** ([0, 4, 7, 12][i] / 12), t = 0.12 + i * 0.085; this.tone('square', 0.03, 0.1, 420, 160, 0, t); this.tone('triangle', 0.22, 0.17, f, f, 0, t); this.tone('sine', 0.12, 0.06, f * 2.76, f * 2.74, 0, t); } }
  level() { if (!this.ctx) return; for (let i = 0; i < 6; i++) this.tone('square', 0.02, 0.05, 1500, 1200, 0, i * 0.05); [587, 740, 880, 1175].forEach((f, i) => this.tone('sine', 0.5, 0.16, f, f, 0, 0.32 + i * 0.09)); }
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
  stage() { if (!this.ctx) return; [440, 554, 659, 880].forEach((f, i) => this.tone('square', 0.09, 0.09, f, f, 0, i * 0.055)); }
  boom(near: number, pan: number) { if (!this.ctx) return; const g = near * near; this.hiss(0.7, 1.1 * g, 900, 50, 0.4, pan, 'lowpass'); this.tone('sine', 0.5, 0.7 * g, 110, 28, pan); for (let i = 0; i < 3; i++) this.tone('triangle', 0.15, 0.07 * g, 1500 + i * 730, 1300 + i * 600, pan, 0.08 + i * 0.07); }
  /** Eigener Schuss: kurzer Druck im Bauch dazu, je nach Wucht der Waffe */
  thump(kick: number) { if (!this.ctx) return; const k = Math.min(1, kick / 0.05); this.tone('sine', 0.07 + k * 0.09, 0.18 + k * 0.4, 130 + k * 30, 42, 0); }
  /** Blech klingt höher, je mehr schon fehlt. part 0..1 */
  hit(head: boolean, part = 0) { if (!this.ctx) return; const f = (head ? 1900 : 1080) * (1 + part * 0.55); this.tone('triangle', 0.08, 0.32, f, f * 0.94, 0); this.tone('square', 0.018, 0.08, f * 2.4, f * 1.8, 0); if (head) this.tone('sine', 0.2, 0.2, 3150, 3100, 0, 0.02); }
  /** Abschuss: Blech platzt, Feder springt raus. In einer Kette steigt der Ton mit. */
  kill(chain = 1, head = false) {
    if (!this.ctx) return; const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, Math.max(0, chain - 1))] / 12);
    this.hiss(0.13, 0.5, 5200, 900, 0.7, 0); this.tone('sine', 0.16, 0.6, 190, 46, 0); this.tone('triangle', 0.24, 0.26, f, f, 0, 0.02); this.tone('triangle', 0.3, 0.24, f * 1.5, f * 1.5, 0, 0.07);
    for (let i = 0; i < 4; i++) this.tone('sine', 0.045, 0.12, f * (2 + i * 0.35), f * (2.4 + i * 0.35), 0, 0.1 + i * 0.035); if (head) this.tone('sine', 0.5, 0.2, 2637, 2630, 0, 0.03);
  }
  /** Magazin schnarrt wieder auf */
  rewind() { if (!this.ctx) return; for (let i = 0; i < 5; i++) this.tone('square', 0.016, 0.06, 900 + i * 220, 800 + i * 200, 0, 0.16 + i * 0.026); }
  hurt() { if (!this.ctx) return; this.tone('square', 0.1, 0.16, 190, 90, 0); this.hiss(0.1, 0.25, 900, 300, 1, 0); }
  die() { if (!this.ctx) return; for (let i = 0; i < 6; i++) this.tone('triangle', 0.12, 0.2, 900 - i * 110, 700 - i * 100, 0, i * 0.07); }
  jump() { if (this.ctx) this.tone('sine', 0.13, 0.16, 190, 420, 0); }
  land() { if (this.ctx) this.hiss(0.09, 0.3, 420, 140, 0.8, 0, 'lowpass'); }
  step(i: number) { if (this.ctx) this.hiss(0.045, 0.1, i % 2 ? 900 : 720, 380, 2, 0); }
  slide() { if (this.ctx) this.hiss(0.42, 0.24, 2400, 700, 1.3, 0); }
  dash(near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.32, 0.4 * g, 700, 3600, 0.9, pan); for (let i = 0; i < 5; i++) this.tone('square', 0.025, 0.09 * g, 1500 + i * 180, 1200, pan, i * 0.022); }
  /** Abpraller: gespannte Feder schnalzt, mit jedem weiteren etwas höher */
  bounce(n: number, near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near, k = 1 + n * 0.16; this.tone('sine', 0.26, 0.34 * g, 170 * k, 620 * k, pan); this.tone('triangle', 0.18, 0.16 * g, 1150 * k, 480 * k, pan); this.hiss(0.08, 0.32 * g, 1800, 500, 1.2, pan); }
  stamp(k: number, near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.hiss(0.16, (0.4 + k * 0.4) * g, 520, 90, 0.6, pan, 'lowpass'); this.tone('sine', 0.2, 0.4 * g, 150, 46, pan); this.tone('square', 0.12, 0.05 * g, 900, 260, pan, 0.02); }
  release(near = 1, pan = 0) { if (!this.ctx || near < 0.03) return; const g = near * near; this.tone('sine', 0.3, 0.32 * g, 150, 880, pan); this.tone('triangle', 0.34, 0.1 * g, 440, 1900, pan, 0.02); }
  /** Ratsche beim Drehen im Flug */
  click(q: number) { if (!this.ctx) return; this.tone('square', 0.022, 0.13, 1300 + q * 260, 900, 0); this.tone('square', 0.018, 0.07, 2300 + q * 260, 1600, 0, 0.018); }
  /** Jeder Kniff in der Kette ist ein Ton höher */
  link(n: number) { if (!this.ctx) return; const f = 587 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] / 12); this.tone('triangle', 0.16, 0.11, f, f, 0); }
  hot() { if (!this.ctx) return; for (let i = 0; i < 8; i++) this.tone('square', 0.02, 0.07, 1300 + i * 170, 1100, 0, i * 0.028); [587, 880, 1175, 1480].forEach((f, i) => this.tone('triangle', 0.4, 0.13, f, f, 0, 0.12 + i * 0.045)); }
  reload(done: boolean) { if (!this.ctx) return; if (done) { this.tone('square', 0.04, 0.13, 900, 500, 0); return; } for (let i = 0; i < 7; i++) this.tone('square', 0.02, 0.07, 1300 + (i % 2) * 300, 900, 0, 0.1 + i * 0.085); }
  empty() { if (this.ctx) this.tone('square', 0.03, 0.08, 1500, 1100, 0); }
  bell() { if (!this.ctx) return; for (const f of [523, 1307, 2090]) this.tone('sine', 1.4, 0.16, f, f * 0.998, 0); }
}
