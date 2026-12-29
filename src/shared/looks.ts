/** Aussehen eines Blechlings. Rein optisch: Trefferflächen und Tempo bleiben für alle gleich. */
export interface Look { name: string; level: number }
export const HATS: Look[] = [
  { name: 'Blank', level: 1 }, { name: 'Fingerhut', level: 2 }, { name: 'Trichter', level: 3 }, { name: 'Propeller', level: 5 }, { name: 'Teekessel', level: 7 },
  { name: 'Lampenschirm', level: 9 }, { name: 'Glühbirne', level: 12 }, { name: 'Klingel', level: 15 }, { name: 'Zahnkranz', level: 20 },
];
export const KEYS: Look[] = [{ name: 'Flügel', level: 1 }, { name: 'Kurbel', level: 4 }, { name: 'Kleeblatt', level: 6 }, { name: 'Ventilrad', level: 10 }, { name: 'Schraube', level: 17 }];
/** Hut und Schlüssel passen zusammen in eine Zahl, damit es im Netz fast nichts kostet. */
export const packLook = (hat: number, key: number) => hat | (key << 4);
export const hatOf = (l: number) => l & 15;
export const keyOf = (l: number) => l >> 4;
export const cleanLook = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && hatOf(v) < HATS.length && keyOf(v) < KEYS.length ? v : 0);
