import { SERVER_HZ } from '../shared/constants';
import { clamp } from '../shared/math';

/** So viele Ankünfte zählen für die Schätzung: gut drei Sekunden */
const KEEP = 100;
/** Grenzen des Puffers in Server-Ticks (33 ms) */
const MIN = 1.5, MAX = 7;

/**
 * Bestimmt, welchen Moment des Servers das Bild zeigt. Gegner sieht man immer ein kleines Stück in der Vergangenheit,
 * damit zwischen zwei Ständen weich übergeblendet werden kann. Wie groß das Stück sein muss, hängt davon ab, wie gleichmäßig
 * die Pakete ankommen: auf einer ruhigen Leitung reicht wenig, im wackligen WLAN braucht es mehr. Das misst diese Klasse laufend.
 */
export class Pace {
  private clock = 0; private seen = 0; private last = 0; private need: number[] = []; private at = 0; private has = false;
  /** Puffer in Ticks: gerade gezeigt und angestrebt */
  delay = 3; private want = 3;
  /** Tick des neuesten Stands, 0 = noch keiner */
  get newest() { return this.last; }
  reset() { this.has = false; this.last = 0; }
  /** Ein Stand ist angekommen. now in Sekunden */
  arrive(tick: number, now: number) {
    const t = tick - now * SERVER_HZ, gap = tick - this.last; this.last = tick;
    // Serveruhr schätzen: der schnellste Weg zählt, Verzögerungen werden langsam ausgeglichen
    // Erster Stand, oder das Spiel stand still (Pause allein, Rechner im Ruhezustand)
    if (!this.has || Math.abs(t - this.clock) > 60) { this.clock = this.seen = t; this.has = true; return; }
    this.clock += (t - this.clock) * (t > this.clock ? 0.15 : 0.02);
    // So viel Puffer hätte es gebraucht, damit dieser Stand rechtzeitig da gewesen wäre. Einzelne Ausreißer überbrückt das Spiel anders
    this.need[this.at] = Math.max(0, this.clock - t) + gap; this.at = (this.at + 1) % KEEP;
    if (this.need.length > 10) this.want = clamp([...this.need].sort((a, b) => a - b)[Math.floor(this.need.length * 0.96)] + 0.25, MIN, MAX);
  }
  /** Pro Bild: Uhr und Puffer weich nachziehen, damit Gegner dabei weder springen noch zurücklaufen */
  step(dt: number) {
    const slip = this.clock - this.seen; this.seen += Math.abs(slip) > 5 ? slip : slip * (1 - Math.exp(-dt * 3));
    this.delay += clamp(this.want - this.delay, -0.6 * dt, 3 * dt);
  }
  view(now: number) { return now * SERVER_HZ + this.seen - this.delay; }
}
