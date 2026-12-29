export type ModeId = 'ffa' | 'team' | 'kurbel' | 'kette' | 'schluessel' | 'feder' | 'rost';
export interface Side { name: string; color: number; wins: string }
export interface Mode { id: ModeId; name: string; blurb: string; teams: boolean; goal: number; time: number; unit: string; sides: [Side, Side] }

const RB: [Side, Side] = [{ name: 'Rot', color: 0xd8432b, wins: 'Rot gewinnt' }, { name: 'Blau', color: 0x2a78b5, wins: 'Blau gewinnt' }];
const RUST: [Side, Side] = [{ name: 'Rost', color: 0x9c4a1c, wins: 'Alles verrostet' }, { name: 'Lack', color: 0x1fb0a0, wins: 'Der Lack hat gehalten' }];

export const MODES: Record<ModeId, Mode> = {
  ffa: { id: 'ffa', name: 'Jeder gegen jeden', blurb: 'Wer zuerst 25 Abschüsse hat, gewinnt.', teams: false, goal: 25, time: 300, unit: 'Abschüsse', sides: RB },
  team: { id: 'team', name: 'Rot gegen Blau', blurb: 'Zwei Teams, 50 Abschüsse zum Sieg.', teams: true, goal: 50, time: 420, unit: 'Abschüsse', sides: RB },
  kurbel: { id: 'kurbel', name: 'Kurbelzone', blurb: 'Haltet die Zone und kurbelt eure Uhr auf 100. Alle 45 Sekunden wandert sie.', teams: true, goal: 100, time: 420, unit: 'Punkte', sides: RB },
  kette: { id: 'kette', name: 'Gun Game', blurb: '20 Waffen, jeder Abschuss bringt die nächste. Wer mit dem Schraubenschlüssel trifft, gewinnt.', teams: false, goal: 20, time: 600, unit: 'Stufen', sides: RB },
  schluessel: { id: 'schluessel', name: 'Schlüsseldienst', blurb: 'Zerlegte Gegner verlieren ihren Aufziehschlüssel. Bring ihn ins Schließfach: je mehr auf einmal, desto mehr Punkte.', teams: true, goal: 60, time: 420, unit: 'Punkte', sides: RB },
  feder: { id: 'feder', name: 'Goldene Feder', blurb: 'Alle jagen eine Feder. Wer sie hat, sammelt Sekunden, aber nur solange er rennt.', teams: false, goal: 30, time: 300, unit: 'Sekunden', sides: RB },
  rost: { id: 'rost', name: 'Rostbefall', blurb: 'Einer rostet und steckt mit dem Schraubenschlüssel alle an. Rette deinen Lack, bis die Zeit um ist.', teams: true, goal: 0, time: 100, unit: 'Punkte', sides: RUST },
};
export const MODE_IDS = Object.keys(MODES) as ModeId[];
export const isMode = (v: unknown): v is ModeId => typeof v === 'string' && MODE_IDS.includes(v as ModeId);
export const ZONE_TIME = 45;
export const GOLD = 0xffcf33;
/** Schlüsseldienst: mehr passen nicht an den Gürtel */
export const MAX_KEYS = 5;
/** 1, 3, 6, 10, 15 Punkte für 1 bis 5 Schlüssel auf einmal */
export const keyPoints = (n: number) => n * (n + 1) / 2;
/** Goldene Feder: ab diesem Tempo zählt die Zeit */
export const GOLD_SPEED = 5;
/** Rostbefall: so lange haben am Anfang alle noch Lack */
export const RUST_DELAY = 8;
/** Wer rostet, hält weniger aus und braucht länger zum Aufziehen. Der allererste startet mit vollem Leben. */
export const RUST_HP = 50;
export const RUST_RESPAWN = 5;
