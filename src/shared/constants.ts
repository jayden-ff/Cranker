export const DT = 1 / 60;
/** Der Server rechnet mit 30 Hz, jeder Eingabe-Schritt der Spieler mit 60 Hz. */
export const SERVER_HZ = 30;
/** Eingaben pro Paket. 4 = 15 Pakete/s, das schont das kostenlose Cloudflare-Kontingent: 100.000 Anfragen am Tag, 20 Pakete zählen als eine. */
export const CMDS_PER_PACKET = 4;
/** Wer still steht und nichts drückt, schickt noch seltener. Der erste Tastendruck geht dafür sofort raus. */
export const CMDS_IDLE = 10;

export const HALF_W = 0.4;
export const HEIGHT = 1.8;
export const HEIGHT_CROUCH = 1.1;
export const EYE = 1.62;
export const EYE_CROUCH = 0.92;
export const HEAD_H = 0.42;
/** So weit rückt das Auge beim Lehnen zur Seite. Der Kopf der Figur und seine Trefferfläche gehen genauso weit mit. */
export const LEAN_OUT = 0.6;

export const MAX_HP = 100;
export const REGEN_DELAY = 5;
export const REGEN_RATE = 22;
export const RESPAWN_TIME = 2.2;

export const Btn = {
  F: 1, B: 2, L: 4, R: 8,
  JUMP: 16, CROUCH: 32, DASH: 64,
  FIRE: 128, AIM: 256, RELOAD: 512,
  LEAN_L: 1024, LEAN_R: 2048,
} as const;

export interface Cmd {
  seq: number;
  buttons: number;
  yaw: number;
  pitch: number;
  /** 0 = Hauptwaffe, 1 = Zweitwaffe */
  slot: number;
  /** Server-Tick, den der Spieler gerade auf dem Bildschirm sieht (für Lag-Ausgleich) */
  viewTick: number;
}
