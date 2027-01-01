import { Btn } from '../shared/constants';
import { clamp, wrapAngle } from '../shared/math';
import type { Action, Settings } from './settings';

const MAP: Partial<Record<Action, number>> = { vor: Btn.F, zurueck: Btn.B, links: Btn.L, rechts: Btn.R, sprung: Btn.JUMP, rutschen: Btn.CROUCH, stoss: Btn.DASH, laden: Btn.RELOAD, lehnenL: Btn.LEAN_L, lehnenR: Btn.LEAN_R };
/** Rutscht immer mit, wenn die Taste sonst nichts tut: für Browser, in denen Strg + W den Tab schließt */
const SPARE = 'KeyC';

type Keyboard = { lock(codes?: string[]): Promise<void> };
const keyboard = (navigator as unknown as { keyboard?: Partial<Keyboard> }).keyboard;
/** Kann dieser Browser Strg + W an die Seite geben? Bisher nur Chrome, Edge und Verwandte, und nur im Vollbild. */
export const canGuard = typeof keyboard?.lock === 'function';
export async function guardKeys() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Escape fehlt absichtlich: es soll wie gewohnt sofort aus dem Spiel führen
    await keyboard?.lock?.([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => 'Key' + c).concat([...'0123456789'].map((c) => 'Digit' + c), 'Tab', 'Space', 'ControlLeft', 'ShiftLeft', 'F4'));
  } catch { /* Vollbild verboten, zum Beispiel in einer Vorschau: dann hilft die Nachfrage beim Schließen */ }
}

export class Input {
  yaw = 0; pitch = 0; slot = 0; dx = 0; dy = 0; locked = false; touch = matchMedia('(pointer: coarse)').matches; board = false; zoom = 1;
  private down = new Set<string>(); private mouse = 0; private tapped = 0; private tb = 0; private stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; private look = { id: -1, x: 0, y: 0 };
  get aiming() { return this.locked && ((this.mouse & 4) !== 0 || (this.tb & Btn.AIM) !== 0); }
  /** Eigener Zeiger am Rundenende. Die Maus bleibt dabei gefangen, sonst bräuchte die nächste Runde erst wieder einen Klick */
  point: { x: number; y: number } | null = null; onPoint: () => void = () => {}; /** Mausrad, solange der Zeiger da ist */ onScroll: (y: number) => void = () => {}; /** Cheat-Knopf am Handy */ onCheats: () => void = () => {};
  onLock: (l: boolean) => void = () => {}; /** Waffe ansehen */ onLook: () => void = () => {}; /** Tür, Hebel, Automat. Gleiche Taste wie Ansehen, true = hier gab es etwas zu tun */ onUse: () => boolean = () => false;

  constructor(private s: Settings) {
    addEventListener('keydown', (e) => {
      if (!this.locked) return;
      if (e.ctrlKey || e.code === 'Tab' || e.code === 'Space' || e.code === 'Quote' || e.code === 'Slash') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code); const k = this.s.keys;
      for (const [a, b] of Object.entries(MAP)) if (k[a as Action] === e.code) this.tapped |= b; if (this.spare(e.code)) this.tapped |= Btn.CROUCH;
      if (e.code === k.waffe1) this.slot = 0; if (e.code === k.waffe2) this.slot = 1; if (e.code === k.tafel) this.board = true; if (e.code === k.ansehen && !this.onUse()) this.onLook();
    });
    addEventListener('keyup', (e) => { this.down.delete(e.code); if (e.code === this.s.keys.tafel) this.board = false; });
    addEventListener('mousedown', (e) => { if (!this.locked) return; if (this.point) { e.preventDefault(); if (e.button === 0) this.onPoint(); return; } this.mouse |= 1 << e.button; if (e.button === 0) this.tapped |= Btn.FIRE; if (e.button > 2) { e.preventDefault(); this.tapped |= Btn.DASH; } });
    addEventListener('mouseup', (e) => { this.mouse &= ~(1 << e.button); if (e.button > 2) e.preventDefault(); });
    addEventListener('contextmenu', (e) => { if (this.locked) e.preventDefault(); });
    // Strg + Mausrad würde die Seite zoomen, deshalb nicht passiv
    addEventListener('wheel', (e) => { if (!this.locked) return; e.preventDefault(); if (this.point) this.onScroll(e.deltaY); else this.slot = 1 - this.slot; }, { passive: false });
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      // einzelne Ausreißer mancher Browser verwerfen
      if (!this.locked || Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return;
      const p = this.point; if (p) { p.x = clamp(p.x + e.movementX, 0, innerWidth - 1); p.y = clamp(p.y + e.movementY, 0, innerHeight - 1); return; }
      this.turn(e.movementX, e.movementY, 0.0022);
    });
    document.addEventListener('pointerlockchange', () => { if (this.touch) return; this.locked = !!document.pointerLockElement; if (!this.locked) this.release(); this.onLock(this.locked); });
  }
  private spare(code: string) { return code === SPARE && !Object.values(this.s.keys).includes(SPARE); }
  private turn(x: number, y: number, k: number) {
    const s = k * this.s.sens * (this.zoom < 1 ? this.zoom * this.s.aimSens : 1);
    this.yaw = wrapAngle(this.yaw - x * s); this.pitch = clamp(this.pitch - y * s, -1.54, 1.54); this.dx += x; this.dy += y;
  }
  private release() { this.down.clear(); this.mouse = 0; this.board = false; this.tapped = 0; this.tb = 0; this.stick.id = this.look.id = -1; this.stick.dx = this.stick.dy = 0; }
  async lock(el: HTMLElement): Promise<boolean> {
    if (this.touch) { this.locked = true; this.onLock(true); return true; }
    try { await (el.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void>); return true; } catch { try { await (el.requestPointerLock() as unknown as Promise<void>); return true; } catch { return false; } }
  }
  unlock() { if (this.touch) { this.locked = false; this.release(); this.onLock(false); } else document.exitPointerLock(); }

  /** Tasten für den nächsten Schritt. Kurze Tipper zwischen zwei Schritten gehen nicht verloren. */
  take(): number {
    let b = this.tapped | this.tb; this.tapped = 0;
    if (!this.locked) return 0;
    for (const [a, v] of Object.entries(MAP)) if (this.down.has(this.s.keys[a as Action])) b |= v;
    if (this.down.has(SPARE) && this.spare(SPARE)) b |= Btn.CROUCH;
    if (this.mouse & 1) b |= Btn.FIRE; if (this.mouse & 4) b |= Btn.AIM; if (this.mouse & 24) b |= Btn.DASH;
    if (this.stick.dy < -0.35) b |= Btn.F; if (this.stick.dy > 0.35) b |= Btn.B; if (this.stick.dx < -0.35) b |= Btn.L; if (this.stick.dx > 0.35) b |= Btn.R;
    return b;
  }

  /** Touch: links steuern, rechts zielen, Knöpfe für den Rest. */
  bindTouch(area: HTMLElement, knob: HTMLElement, buttons: NodeListOf<HTMLElement>) {
    if (!this.touch) return;
    area.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of Array.from(e.changedTouches)) if (t.clientX < innerWidth * 0.42 && this.stick.id < 0) Object.assign(this.stick, { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0 }); else if (this.look.id < 0) Object.assign(this.look, { id: t.identifier, x: t.clientX, y: t.clientY }); }, { passive: false });
    area.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stick.id) { const x = t.clientX - this.stick.x, y = t.clientY - this.stick.y, l = Math.max(48, Math.hypot(x, y)); this.stick.dx = x / l; this.stick.dy = y / l; knob.style.cssText = `display:block;left:${this.stick.x + this.stick.dx * 40}px;top:${this.stick.y + this.stick.dy * 40}px`; }
        else if (t.identifier === this.look.id) { this.turn(t.clientX - this.look.x, t.clientY - this.look.y, 0.0058); this.look.x = t.clientX; this.look.y = t.clientY; }
      }
    }, { passive: false });
    const end = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.stick.id) { this.stick.id = -1; this.stick.dx = this.stick.dy = 0; knob.style.display = 'none'; } if (t.identifier === this.look.id) this.look.id = -1; } };
    area.addEventListener('touchend', end); area.addEventListener('touchcancel', end);
    buttons.forEach((b) => {
      const act = b.dataset.btn!; let fx = 0, fy = 0;
      // Auf dem Feuerknopf wischen dreht die Kamera weiter, sonst bräuchte man zum Zielen einen dritten Daumen
      if (act === 'FIRE') b.addEventListener('touchmove', (e) => { e.preventDefault(); const t = e.targetTouches[0]; if (!t) return; this.turn(t.clientX - fx, t.clientY - fy, 0.0058); fx = t.clientX; fy = t.clientY; }, { passive: false });
      b.addEventListener('touchstart', (e) => { e.preventDefault(); fx = e.targetTouches[0].clientX; fy = e.targetTouches[0].clientY; if (act === 'swap') this.slot = 1 - this.slot; else if (act === 'menu') this.unlock(); else if (act === 'cheats') this.onCheats(); else if (act === 'AIM') this.tb ^= Btn.AIM; else { this.tb |= Btn[act as keyof typeof Btn]; this.tapped |= Btn[act as keyof typeof Btn]; } }, { passive: false });
      const up = () => { if (act in Btn && act !== 'AIM') this.tb &= ~Btn[act as keyof typeof Btn]; };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    });
  }
}
