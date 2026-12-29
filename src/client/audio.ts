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

/** Alle Geräusche werden live erzeugt: Blech, Federn, Dampf. Keine Audiodateien. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private vol = 0.6; private live = 0;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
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
    const c = this.ctx!; if (this.live > 40) return; this.live++;
    const o = c.createOscillator(), t = c.currentTime + delay, a = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    a.gain.setValueAtTime(0.0001, c.currentTime); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(p).connect(this.out); o.start(t); o.stop(t + len); o.onended = () => this.live--;
  }
  /** near 0..1 = Lautstärke nach Entfernung */
  shot(w: number, near = 1, pan = 0) {
    if (!this.ctx || near < 0.03) return; const g = near * near;
    for (const l of SHOTS[w] ?? SHOTS[0]) if (l[0] === 'h') this.hiss(l[1], l[2] * g, l[3], l[4], l[5], pan, l[6]); else this.tone(l[0], l[1], l[2] * g, l[3], l[4], pan, l[5]);
  }
  clink(near: number, pan: number) { if (!this.ctx) return; const g = near * near; this.tone('sine', 0.09, 0.22 * g, 3400, 3300, pan); this.tone('sine', 0.12, 0.12 * g, 5200, 5100, pan, 0.02); }
  stage() { if (!this.ctx) return; [440, 554, 659, 880].forEach((f, i) => this.tone('square', 0.09, 0.09, f, f, 0, i * 0.055)); }
  boom(near: number, pan: number) { if (!this.ctx) return; const g = near * near; this.hiss(0.7, 1.1 * g, 900, 50, 0.4, pan, 'lowpass'); this.tone('sine', 0.5, 0.7 * g, 110, 28, pan); for (let i = 0; i < 3; i++) this.tone('triangle', 0.15, 0.07 * g, 1500 + i * 730, 1300 + i * 600, pan, 0.08 + i * 0.07); }
  hit(head: boolean) { if (!this.ctx) return; this.tone('triangle', 0.09, 0.3, head ? 2100 : 1250, head ? 2050 : 1150, 0); if (head) this.tone('triangle', 0.16, 0.22, 3150, 3100, 0, 0.03); }
  kill() { if (!this.ctx) return; [660, 990, 1320].forEach((f, i) => this.tone('triangle', 0.16, 0.26, f, f, 0, i * 0.06)); }
  hurt() { if (!this.ctx) return; this.tone('square', 0.1, 0.16, 190, 90, 0); this.hiss(0.1, 0.25, 900, 300, 1, 0); }
  die() { if (!this.ctx) return; for (let i = 0; i < 6; i++) this.tone('triangle', 0.12, 0.2, 900 - i * 110, 700 - i * 100, 0, i * 0.07); }
  jump() { if (this.ctx) this.tone('sine', 0.13, 0.16, 190, 420, 0); }
  land() { if (this.ctx) this.hiss(0.09, 0.3, 420, 140, 0.8, 0, 'lowpass'); }
  step(i: number) { if (this.ctx) this.hiss(0.045, 0.1, i % 2 ? 900 : 720, 380, 2, 0); }
  slide() { if (this.ctx) this.hiss(0.42, 0.24, 2400, 700, 1.3, 0); }
  dash() { if (!this.ctx) return; this.hiss(0.32, 0.4, 700, 3600, 0.9, 0); for (let i = 0; i < 5; i++) this.tone('square', 0.025, 0.09, 1500 + i * 180, 1200, 0, i * 0.022); }
  reload(done: boolean) { if (!this.ctx) return; if (done) { this.tone('square', 0.04, 0.13, 900, 500, 0); return; } for (let i = 0; i < 7; i++) this.tone('square', 0.02, 0.07, 1300 + (i % 2) * 300, 900, 0, 0.1 + i * 0.085); }
  empty() { if (this.ctx) this.tone('square', 0.03, 0.08, 1500, 1100, 0); }
  bell() { if (!this.ctx) return; for (const f of [523, 1307, 2090]) this.tone('sine', 1.4, 0.16, f, f * 0.998, 0); }
}
