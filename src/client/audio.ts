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
    if (w === 0) { this.hiss(0.13, 0.5 * g, 2600, 500, 0.8, pan); this.tone('square', 0.06, 0.16 * g, 320, 90, pan); this.tone('triangle', 0.09, 0.1 * g, 1900, 1500, pan); }
    else if (w === 1) { this.hiss(0.07, 0.38 * g, 3800, 1400, 1.2, pan); this.tone('sawtooth', 0.045, 0.1 * g, 520, 210, pan); }
    else if (w === 2) { this.hiss(0.42, 0.75 * g, 3000, 180, 0.6, pan); this.tone('triangle', 0.35, 0.3 * g, 900, 60, pan); this.tone('sine', 0.5, 0.09 * g, 2400, 2200, pan); }
    else if (w === 3) { this.hiss(0.26, 0.9 * g, 1500, 160, 0.5, pan, 'lowpass'); this.tone('square', 0.12, 0.22 * g, 170, 45, pan); }
    else if (w === 4) { this.hiss(0.2, 0.45 * g, 700, 250, 1.5, pan); this.tone('sine', 0.18, 0.5 * g, 260, 70, pan); }
    else { this.hiss(0.09, 0.42 * g, 2200, 800, 0.9, pan); this.tone('triangle', 0.08, 0.25 * g, 700, 180, pan); }
  }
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
