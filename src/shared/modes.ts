export type ModeId = 'ffa' | 'team' | 'zone' | 'gungame' | 'marken' | 'krone' | 'infektion' | 'zombies' | 'story' | 'abwehr' | 'roboter' | 'flucht' | 'bosse' | 'sturm'
  | 'bombe' | 'einekugel' | 'zufall' | 'schubsen' | 'lava' | 'riese' | 'eis' | 'verstecken' | 'letzter' | 'flagge' | 'mix' | 'skyblock' | 'royale'
  | 'lauf' | 'ziele' | 'duell' | 'einleben' | 'tag';
/** Wonach die Moduswahl sortiert: Party, das Übliche, zusammen gegen Gegner und allein */
export type ModeGroup = 'party' | 'klassisch' | 'koop' | 'solo';
/** Namen der Gruppen in der Moduswahl */
export const GROUPS: Record<ModeGroup, string> = { party: 'Party', klassisch: 'Klassisch', koop: 'Zusammen', solo: 'Allein' };
export interface Side { name: string; color: number; wins: string }
export interface Mode { id: ModeId; group: ModeGroup; name: string; blurb: string; teams: boolean; goal: number; time: number; unit: string; sides: [Side, Side] }

const RB: [Side, Side] = [{ name: 'Rot', color: 0xd8432b, wins: 'Rot gewinnt' }, { name: 'Blau', color: 0x2a78b5, wins: 'Blau gewinnt' }];
const INFECTED: [Side, Side] = [{ name: 'Infizierte', color: 0x7fb52a, wins: 'Alle sind infiziert' }, { name: 'Überlebende', color: 0x2a78b5, wins: 'Die Überlebenden gewinnen' }];
const SEEK: [Side, Side] = [{ name: 'Sucher', color: 0xf08a24, wins: 'Alle gefunden, die Sucher gewinnen' }, { name: 'Versteckte', color: 0x2f9e8f, wins: 'Die Versteckten gewinnen' }];
const UNDEAD: [Side, Side] = [{ name: 'Zombies', color: 0x7fa05a, wins: '' }, { name: 'Überlebende', color: 0x2a78b5, wins: '' }];

const BOTS: [Side, Side] = [{ name: 'Bots', color: 0xd8432b, wins: '' }, { name: 'Ihr', color: 0x2a78b5, wins: 'Geschafft! Alle Zonen erobert' }];

export const MODES: Record<ModeId, Mode> = {
  ffa: { id: 'ffa', group: 'klassisch', name: 'Jeder gegen jeden', blurb: 'Wer zuerst 25 Abschüsse hat, gewinnt.', teams: false, goal: 25, time: 300, unit: 'Abschüsse', sides: RB },
  team: { id: 'team', group: 'klassisch', name: 'Rot gegen Blau', blurb: 'Zwei Teams, 50 Abschüsse zum Sieg.', teams: true, goal: 50, time: 420, unit: 'Abschüsse', sides: RB },
  zone: { id: 'zone', group: 'klassisch', name: 'Zone halten', blurb: 'Haltet die Zone, bis ihr 100 Punkte habt. Alle 45 Sekunden wandert sie.', teams: true, goal: 100, time: 420, unit: 'Punkte', sides: RB },
  skyblock: { id: 'skyblock', group: 'klassisch', name: 'Skyblock', blurb: 'Jeder startet auf einer eigenen fliegenden Insel. Waffen liegen in Truhen, die besten auf der Insel in der Mitte. Wer als Letzter steht, gewinnt.', teams: false, goal: 0, time: 240, unit: 'Abschüsse', sides: RB },
  royale: { id: 'royale', group: 'klassisch', name: 'Battle Royale', blurb: 'Spring über einer riesigen Map ab, such dir Waffen aus Truhen und bleib im Kreis. Ein Leben, der Letzte gewinnt.', teams: false, goal: 0, time: 340, unit: 'Abschüsse', sides: RB },
  gungame: { id: 'gungame', group: 'klassisch', name: 'Gun Game', blurb: '38 Waffen, jeder Abschuss bringt die nächste. Wer am Ende mit dem Messer trifft, gewinnt.', teams: false, goal: 38, time: 900, unit: 'Stufen', sides: RB },
  marken: { id: 'marken', group: 'klassisch', name: 'Marken sammeln', blurb: 'Ausgeschaltete Gegner lassen ihre Marke fallen. Bring sie zur Abgabe: je mehr auf einmal, desto mehr Punkte.', teams: true, goal: 60, time: 420, unit: 'Punkte', sides: RB },
  krone: { id: 'krone', group: 'klassisch', name: 'Kronenjagd', blurb: 'Alle jagen eine Krone. Wer sie trägt, sammelt Sekunden, aber nur solange er rennt.', teams: false, goal: 30, time: 300, unit: 'Sekunden', sides: RB },
  infektion: { id: 'infektion', group: 'klassisch', name: 'Infektion', blurb: 'Einer ist infiziert und steckt mit dem Messer alle an. Bleib gesund, bis die Zeit um ist.', teams: true, goal: 0, time: 90, unit: 'Punkte', sides: INFECTED },
  zombies: { id: 'zombies', group: 'koop', name: 'Zombie-Wellen', blurb: 'Haltet zusammen durch, solange es geht. Nach jeder Welle suchst du dir ein Upgrade aus, jede fünfte bringt einen Boss.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  story: { id: 'story', group: 'koop', name: 'Zombie-Story', blurb: 'Eingesperrt im Bergwerk: Verdient Punkte, kauft Türen frei, löst die Rätsel und besiegt am Ende den Boss.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  abwehr: { id: 'abwehr', group: 'koop', name: 'Generator verteidigen', blurb: 'Die Zombies wollen euren Generator kaputt machen. Haltet ihn zehn Wellen lang am Laufen.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  roboter: { id: 'roboter', group: 'koop', name: 'Begleitschutz', blurb: 'Bringt einen Roboter quer über die Map. Er fährt nur, wenn jemand bei ihm ist, und die Zombies hören nicht auf.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  flucht: { id: 'flucht', group: 'koop', name: 'Flucht', blurb: 'Sammelt acht Kanister, tankt damit am Landeplatz auf und haltet durch, bis der Hubschrauber euch holt.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  bosse: { id: 'bosse', group: 'koop', name: 'Boss-Jagd', blurb: 'Sechs Runden, nur Bosse, am Ende drei auf einmal. Nach jeder Runde gibt es zwei Upgrades.', teams: true, goal: 0, time: 0, unit: 'Abschüsse', sides: UNDEAD },
  sturm: { id: 'sturm', group: 'koop', name: 'Team gegen Bots', blurb: 'Alle Spieler gegen alle Bots. Erobert fünf Zonen, aber ihr teilt euch die Leben.', teams: true, goal: 5, time: 0, unit: 'Zonen', sides: BOTS },
  flagge: { id: 'flagge', group: 'klassisch', name: 'Flagge klauen', blurb: 'Hol die Flagge aus der Basis der anderen und bring sie zu eurer. Drei Flaggen gewinnen.', teams: true, goal: 3, time: 480, unit: 'Flaggen', sides: RB },
  mix: { id: 'mix', group: 'party', name: 'Party-Mix', blurb: 'Jede Runde ein anderer Party-Modus auf einer anderen Map. Kurze Runden, viel Chaos.', teams: false, goal: 0, time: 0, unit: 'Punkte', sides: RB },
  bombe: { id: 'bombe', group: 'party', name: 'Heiße Bombe', blurb: 'Einer hat die Bombe und muss sie loswerden: hinrennen und berühren. Wer nicht mit hochgeht, bekommt einen Punkt.', teams: false, goal: 10, time: 300, unit: 'Punkte', sides: RB },
  einekugel: { id: 'einekugel', group: 'party', name: 'Eine Kugel', blurb: 'Jeder Treffer schaltet aus, aber du hast nur eine Kugel. Daneben? Dann bleibt das Messer. Jeder Abschuss gibt eine neue.', teams: false, goal: 15, time: 300, unit: 'Abschüsse', sides: RB },
  zufall: { id: 'zufall', group: 'party', name: 'Zufallsregeln', blurb: 'Alle 25 Sekunden gilt eine neue Regel für alle: Mondsprünge, Riesen, nur Messer, Raketen und mehr.', teams: false, goal: 25, time: 300, unit: 'Abschüsse', sides: RB },
  schubsen: { id: 'schubsen', group: 'party', name: 'Rausschubsen', blurb: 'Alle haben nur die Luftkanone. Bleib im Kreis und schubs die anderen raus. Allein im Kreis gibt es am meisten.', teams: false, goal: 40, time: 300, unit: 'Punkte', sides: RB },
  lava: { id: 'lava', group: 'party', name: 'Boden ist Lava', blurb: 'Lava steigt aus dem Boden. Rette dich nach oben und schubs die anderen runter. Jede überlebte Flut gibt Punkte.', teams: false, goal: 12, time: 330, unit: 'Punkte', sides: RB },
  riese: { id: 'riese', group: 'party', name: 'Riesenjagd', blurb: 'Einer ist ein Riese mit Raketenwerfer, alle anderen jagen ihn. Wer ihn fällt, wird selbst zum Riesen.', teams: false, goal: 60, time: 300, unit: 'Punkte', sides: RB },
  verstecken: { id: 'verstecken', group: 'party', name: 'Verstecken', blurb: 'Du bist eine Kiste, ein Fass oder eine Topfpflanze. Stell dich unauffällig hin, bevor die Sucher kommen.', teams: true, goal: 0, time: 190, unit: 'Punkte', sides: SEEK },
  letzter: { id: 'letzter', group: 'party', name: 'Letzter übrig', blurb: 'Ein Leben pro Runde, und der Kreis wird immer enger. Wer als Letzter steht, holt drei Punkte.', teams: false, goal: 12, time: 480, unit: 'Punkte', sides: RB },
  eis: { id: 'eis', group: 'party', name: 'Einfrieren', blurb: 'Zwei Teams. Wer getroffen wird, friert ein, Mitspieler tauen ihn auf. Ist ein ganzes Team eingefroren, gibt es einen Punkt.', teams: true, goal: 5, time: 420, unit: 'Punkte', sides: RB },
  lauf: { id: 'lauf', group: 'solo', name: 'Zeitlauf', blurb: 'Zehn Kontrollpunkte, so schnell du kannst. Dein bester Lauf läuft als Gegner mit.', teams: false, goal: 10, time: 0, unit: 'Punkte', sides: RB },
  ziele: { id: 'ziele', group: 'solo', name: 'Zielübung', blurb: 'Eine Minute, fünf Ziele, jeder Treffer zählt. Kopftreffer und Serien bringen mehr Punkte.', teams: false, goal: 950, time: 60, unit: 'Punkte', sides: RB },
  duell: { id: 'duell', group: 'solo', name: 'Duell-Leiter', blurb: 'Acht Gegner, einer nach dem anderen, jeder stärker als der davor. Du hast drei Leben.', teams: false, goal: 8, time: 0, unit: 'Siege', sides: RB },
  einleben: { id: 'einleben', group: 'solo', name: 'Ein Leben', blurb: 'Alle gegen dich, und nichts heilt von selbst. Nur Abschüsse geben Leben zurück. Wie weit kommst du?', teams: false, goal: 35, time: 0, unit: 'Abschüsse', sides: RB },
  tag: { id: 'tag', group: 'solo', name: 'Tagesaufgabe', blurb: 'Jeden Tag ein anderer Modus mit eigener Map und einer besonderen Regel.', teams: false, goal: 0, time: 0, unit: 'Punkte', sides: RB },
};
/** Läuft nur im eigenen Browser, nie in einem Raum im Netz */
export const isSolo = (m: ModeId) => MODES[m].group === 'solo';
/** Alle zusammen gegen Zombies, mit Upgrades */
export const isHorde = (m: ModeId) => MODES[m].group === 'koop' && m !== 'sturm';
export const MODE_IDS = Object.keys(MODES) as ModeId[];
export const isMode = (v: unknown): v is ModeId => typeof v === 'string' && MODE_IDS.includes(v as ModeId);
export const ZONE_TIME = 45;
export const GOLD = 0xffcf33;
/** Marken sammeln: mehr kann keiner tragen */
export const MAX_KEYS = 5;
/** 1, 3, 6, 10, 15 Punkte für 1 bis 5 Marken auf einmal */
export const keyPoints = (n: number) => n * (n + 1) / 2;
/** Krone: ab diesem Tempo zählt die Zeit */
export const GOLD_SPEED = 5;
/** Infektion: so lange sind am Anfang alle noch gesund */
export const INFECT_DELAY = 8;
/** Infizierte halten weniger aus und kommen langsamer zurück. Der allererste startet mit vollem Leben. */
export const INFECT_HP = 40;
export const INFECT_RESPAWN = 6;
/** Reihenfolge im Party-Mix, eine Runde pro Modus */
export const MIX: ModeId[] = ['bombe', 'verstecken', 'lava', 'einekugel', 'riese', 'schubsen', 'letzter', 'eis', 'zufall'];
