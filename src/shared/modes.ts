export type ModeId = 'ffa' | 'team' | 'kurbel' | 'kette';
export interface Mode { id: ModeId; name: string; blurb: string; teams: boolean; goal: number; time: number; unit: string }

export const MODES: Record<ModeId, Mode> = {
  ffa: { id: 'ffa', name: 'Jeder gegen jeden', blurb: 'Wer zuerst 25 Abschüsse hat, gewinnt.', teams: false, goal: 25, time: 300, unit: 'Abschüsse' },
  team: { id: 'team', name: 'Rot gegen Blau', blurb: 'Zwei Teams, 50 Abschüsse zum Sieg.', teams: true, goal: 50, time: 420, unit: 'Abschüsse' },
  kurbel: { id: 'kurbel', name: 'Kurbelzone', blurb: 'Haltet die Zone und kurbelt eure Uhr auf 100. Alle 45 Sekunden wandert sie.', teams: true, goal: 100, time: 420, unit: 'Punkte' },
  kette: { id: 'kette', name: 'Waffenkette', blurb: 'Jeder zweite Abschuss bringt die nächste Waffe. Einmal durch alle sechs gewinnt.', teams: false, goal: 12, time: 420, unit: 'Stufen' },
};
export const MODE_IDS = Object.keys(MODES) as ModeId[];
export const isMode = (v: unknown): v is ModeId => typeof v === 'string' && MODE_IDS.includes(v as ModeId);
export const ZONE_TIME = 45;
