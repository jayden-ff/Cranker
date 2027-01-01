import type { MapDef } from '../shared/maps';
import type { Mode } from '../shared/modes';

export const TRICKS = [
  ['Abpraller', 'Dash gegen eine Wand: du prallst ab und bekommst Energie zurück. Schau nach oben, dann geht es höher.'],
  ['Stampfer', 'In der Luft auf Rutschen drücken: du stampfst runter. Gleich danach springen schleudert dich hoch, ein Dash nach vorn.'],
  ['Drehung', 'Dreh dich im Flug um dich selbst. Ab einer halben Drehung lädt das deine Energie.'],
  ['Turbo', 'Fünf verschiedene Tricks am Stück: vier Sekunden mehr Tempo, und die Energie lädt sich schneller.'],
] as const;

/** Erst weitermachen, wenn das eben Geänderte auf dem Bildschirm steht. Im Hintergrund malt der Browser nicht, dann nach kurzer Zeit trotzdem */
export function afterPaint(f: () => void) { let done = false; const go = () => { if (!done) { done = true; f(); } }; requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 250); }

/** So weit ist die Anzeige, wenn die Map gebaut ist und nur noch Shader und Oberflächen fehlen */
const BUILT = 0.4;

/**
 * Ladescreen: das Bild der Map ist grau und wird von links nach rechts farbig. Im Menü liegt es ohne Text dahinter.
 * Bewegt wird nur transform: das läuft auch weiter, während der Aufbau der Map das Fenster blockiert.
 * Er wartet nie selbst: sobald die Map steht, ist er weg.
 */
export class Lader {
  on = false; /** Der Aufbau hat angefangen. Vorher zählt ein Fertig noch für die alte Map */ building = false; private run = 0; private p = 0; private tip = Math.floor(Math.random() * TRICKS.length);
  private box = document.getElementById('lader')!; private color = document.getElementById('ladefarbe')!; private inner = this.color.firstElementChild as HTMLElement;
  private text(id: string, t: string) { const e = document.getElementById(id)!; if (e.textContent !== t) e.textContent = t; }

  /** map = null: der Raum sagt erst noch, wo gespielt wird */
  show(map: MapDef | null, mode: Mode, what = 'Map wird aufgebaut') {
    this.run++; this.building = false; const s = this.box.style; s.setProperty('--bild', map ? `url(/maps/${map.id}.webp)` : 'none'); if (map) s.setProperty('--map', map.accent); else s.removeProperty('--map');
    this.text('ladename', map?.name ?? mode.name); this.text('ladeinfo', map?.blurb ?? ''); this.mode(mode, !!map); this.text('ladewas', what);
    if (!this.on) { const [a, b] = TRICKS[this.tip++ % TRICKS.length]; this.text('ladetipp', `${a}: ${b}`); }
    this.on = true; this.box.hidden = false; this.box.classList.remove('weg');
    // Ohne Übergang auf Anfang, dann gleich losfahren
    this.p = 0; this.move(0, 0); void this.box.offsetWidth; if (map) this.to(BUILT, 1.4);
  }
  mode(m: Mode, title = true) { this.text('lademodus', title ? m.name : ''); this.text('laderegel', m.blurb); }
  /** Fortschritt von 0 bis 1, läuft nie zurück */
  to(p: number, sec = 0.25) { if (!this.on || p <= this.p + 0.004) return; this.p = p; this.move(p, sec); }
  /** Anteil der fertigen Shader und Oberflächen */
  rest(part: number) { if (this.building && part > 0) this.to(BUILT + (0.97 - BUILT) * part); }
  private move(p: number, sec: number) {
    const t = sec ? `transform ${sec}s cubic-bezier(.2,.7,.4,1)` : 'none'; for (const e of [this.color, this.inner]) e.style.transition = t;
    // Der Rahmen schiebt sich auf, das Bild darin schiebt sich genauso weit zurück und steht deshalb still
    this.color.style.transform = `translateX(${(p - 1) * 100}%)`; this.inner.style.transform = `translateX(${(1 - p) * 100}%)`;
  }
  /** Fertig. Das erste Bild der neuen Map ruckelt noch, deshalb erst danach aufdecken */
  done() { if (!this.on || !this.building) return; this.to(1, 0.12); const n = this.run; afterPaint(() => afterPaint(() => { if (n === this.run) this.hide(); })); }
  hide() { if (!this.on) return; const n = ++this.run; this.on = false; this.box.classList.add('weg'); setTimeout(() => { if (n === this.run) this.box.hidden = true; }, 260); }
}
