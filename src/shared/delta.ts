import { PROJ_BYTES, REMOTE_BYTES, SNAP_HEAD } from './protocol';

/**
 * Schickt von jedem Stand nur die Bytes, die sich seit dem letzten geändert haben.
 * Das geht ohne Quittung, weil ein WebSocket alles vollständig und in der richtigen Reihenfolge zustellt.
 * Aufbau: 4 (3 ist die Killcam), Kopf, Anzahl Spieler, je Spieler Id und Rest, Anzahl Geschosse, je Geschoss Id und Rest.
 * Vor jedem Block steht eine Maske, ein Bit pro Byte: gesetzt heißt, das neue Byte folgt.
 */
const FULL = 2, DELTA = 4;
const none = new Uint8Array(Math.max(SNAP_HEAD, REMOTE_BYTES, PROJ_BYTES));
/** Wo in einem vollen Stand die Blöcke anfangen, nach Id */
function index(b: Uint8Array) {
  const players = new Map<number, number>(), shots = new Map<number, number>(); let o = SNAP_HEAD;
  for (let n = b[o++]; n > 0; n--, o += REMOTE_BYTES) players.set(b[o], o);
  for (let n = b[o++]; n > 0; n--, o += PROJ_BYTES) shots.set(b[o], o);
  return { b, players, shots };
}
type Known = ReturnType<typeof index>;

/** Serverseite, einer pro Verbindung */
export class Packer {
  private old: Known | null = null;
  pack(full: ArrayBuffer): ArrayBuffer {
    const now = index(new Uint8Array(full)), old = this.old; this.old = now; if (!old) return full;
    const src = now.b, out = new Uint8Array(src.length + (src.length >> 3) + 64 + src[SNAP_HEAD] * 4); let w = 0, r = 0; out[w++] = DELTA;
    const block = (from: Uint8Array, at: number, skip: number, size: number) => {
      const mask = w; w += Math.ceil((size - skip) / 8);
      for (let i = skip; i < size; i++) if (src[r + i] !== from[at + i]) { out[mask + ((i - skip) >> 3)] |= 1 << ((i - skip) & 7); out[w++] = src[r + i]; }
      r += size;
    };
    const list = (size: number, known: Map<number, number>) => {
      const n = (out[w++] = src[r++]);
      for (let i = 0; i < n; i++) { const at = known.get(src[r]); out[w++] = src[r]; if (at === undefined) block(none, 0, 1, size); else block(old.b, at, 1, size); }
    };
    block(old.b, 0, 1, SNAP_HEAD); list(REMOTE_BYTES, old.players); list(PROJ_BYTES, old.shots);
    return out.slice(0, w).buffer;
  }
}

/** Gegenstück im Browser: macht aus jedem Paket wieder den vollen Stand. Muss jedes Paket sehen, auch wenn es keiner braucht. */
export class Unpacker {
  private old: Known | null = null;
  unpack(data: ArrayBuffer): ArrayBuffer | null {
    const src = new Uint8Array(data), old = this.old;
    if (src[0] === FULL) { this.old = index(src); return data; }
    if (src[0] !== DELTA || !old) return null;
    const out = new Uint8Array(SNAP_HEAD + 2 + 255 * (REMOTE_BYTES + PROJ_BYTES)); let w = 0, r = 1; out[0] = FULL;
    const block = (from: Uint8Array, at: number, skip: number, size: number) => {
      const mask = r; r += Math.ceil((size - skip) / 8);
      for (let i = skip; i < size; i++) out[w + i] = src[mask + ((i - skip) >> 3)] & (1 << ((i - skip) & 7)) ? src[r++] : from[at + i];
      w += size;
    };
    const list = (size: number, known: Map<number, number>) => {
      const n = (out[w++] = src[r++]);
      for (let i = 0; i < n; i++) { const id = (out[w] = src[r++]), at = known.get(id); if (at === undefined) block(none, 0, 1, size); else block(old.b, at, 1, size); }
    };
    block(old.b, 0, 1, SNAP_HEAD); list(REMOTE_BYTES, old.players); list(PROJ_BYTES, old.shots);
    const full = out.slice(0, w); this.old = index(full); return full.buffer;
  }
}
