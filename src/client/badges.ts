/**
 * Abzeichen für Abschüsse.
 * Die Form sagt, wofür es ist: eckig = mehrere auf einmal, rund = Serie, abgeschrägt = Können, Trapez = besonderer Moment.
 * Farbig = verdient, grau = fehlt noch.
 */
type Kind = 'multi' | 'serie' | 'koennen' | 'moment';
export interface Badge { kind: Kind; how: string; art: string }

// a = heller Druck mit Tuschelinie, k = nur Tusche
const a = (d: string, more = '') => `<path class="a" d="${d}" ${more}/>`, k = (d: string, more = '') => `<path class="k" d="${d}" ${more}/>`;
/** Kopf und Schultern eines Gegners */
const foe = (x: number, y: number, r = 1) => a(`M${x - 8 * r} ${y + 9 * r}v${-3 * r}a${8 * r} ${7 * r} 0 0 1 ${16 * r} 0v${3 * r}z`) + a(`M${x - 4.5 * r} ${y - 5 * r}a${4.5 * r} ${4.5 * r} 0 1 0 ${9 * r} 0a${4.5 * r} ${4.5 * r} 0 1 0 ${-9 * r} 0z`);
const num = (n: number) => `<text class="n" x="32" y="33" text-anchor="middle" dominant-baseline="central">${n}</text>`;

export const BADGES: Record<string, Badge> = {
  Kopftreffer: { kind: 'koennen', how: 'Abschuss mit einem Kopftreffer', art: a('M20 50v-6c0-3 3-5 6-6v-4a12 12 0 1 1 12 0v4c3 1 6 3 6 6v6z') + k('M31 9h2v7h-2zM31 30h2v7h-2zM18 22h7v2h-7zM39 22h7v2h-7zM30 21h4v4h-4z') },
  Doppelpack: { kind: 'multi', how: '2 Abschüsse kurz hintereinander', art: foe(22, 33) + foe(42, 33) },
  Dreierpack: { kind: 'multi', how: '3 Abschüsse kurz hintereinander', art: foe(32, 22) + foe(21, 43) + foe(43, 43) },
  Viererpack: { kind: 'multi', how: '4 Abschüsse kurz hintereinander', art: foe(21, 22) + foe(43, 22) + foe(21, 44) + foe(43, 44) },
  Fünferpack: { kind: 'multi', how: '5 oder mehr Abschüsse kurz hintereinander', art: foe(17, 20, 0.8) + foe(47, 20, 0.8) + foe(17, 46, 0.8) + foe(47, 46, 0.8) + foe(32, 33, 0.95) },
  'Zwei auf einen Streich': { kind: 'multi', how: '2 Gegner im selben Augenblick', art: `<g transform="rotate(35 32 32)">${a('M21 10h22v24H21z')}${k('M30 34h4v20h-4zM25 14h3v16h-3zM30.5 14h3v16h-3zM36 14h3v16h-3z')}</g>` },
  '5er-Serie': { kind: 'serie', how: '5 Abschüsse ohne Tod', art: num(5) },
  '10er-Serie': { kind: 'serie', how: '10 Abschüsse ohne Tod', art: num(10) },
  '15er-Serie': { kind: 'serie', how: '15 Abschüsse ohne Tod', art: num(15) },
  '20er-Serie': { kind: 'serie', how: '20 Abschüsse ohne Tod', art: num(20) },
  'Erster Abschuss': { kind: 'moment', how: 'Erster Abschuss der Runde', art: a('M32 11l6.2 12.9 14.2 1.9-10.3 9.9 2.5 14.1L32 43l-12.6 6.8 2.5-14.1-10.3-9.9 14.2-1.9z') },
  Rache: { kind: 'moment', how: 'Den erwischt, der dich ausgeschaltet hat', art: a('M18 47V29a11 11 0 0 1 22 0v5h7L36.5 47 26 34h6v-5a3 3 0 0 0-6 0v18z') },
  'Serie beendet': { kind: 'moment', how: 'Eine Serie ab 5 beendet', art: a('M24 12h16l12 12v16L40 52H24L12 40V24z') + k('M19 28h26v8H19z') },
  Blitzstart: { kind: 'moment', how: 'Abschuss in den ersten 3 Sekunden eines Lebens', art: a('M37 11L19 35h10l-3 17 19-26H34z') },
  'Knapp überlebt': { kind: 'moment', how: 'Abschuss mit höchstens 25 Leben', art: a('M32 50C16 38 12 31 12 24a10 10 0 0 1 20-3 10 10 0 0 1 20 3c0 7-4 14-20 26z') + k('M13 28h10l4-7 6 13 4-6h14v4H39l-6 9-6-13-2 4H14z') },
  'Letzter Schuss': { kind: 'koennen', how: 'Abschuss mit der letzten Kugel im Magazin', art: a('M25 47V31c0-9 4-15 7-18 3 3 7 9 7 18v16z') + k('M24 38h16v4H24z') },
  Weitschuss: { kind: 'koennen', how: 'Abschuss ab 35 Metern', art: `<g transform="rotate(-28 32 32)">${a('M12 27h12v10H12zM24 25h12v14H24zM36 22h14v20H36z')}${k('M47 21h5v22h-5zM23 25h3v14h-3z')}</g>` },
  'Im Vorbeirutschen': { kind: 'koennen', how: 'Abschuss beim Rutschen', art: k('M15 20h4v28h-4zM25 26h4v22h-4zM17 27h10v3H17zM17 35h10v3H17z') + a('M13 15h13l17 25h8v7H39L22 22h-9z') },
  'Aus der Luft': { kind: 'koennen', how: 'Abschuss in der Luft', art: a('M25 33C13 29 11 16 17 14c6-1 10 7 15 12 5-5 9-13 15-12 6 2 4 15-8 19v9H25z') + k('M24 42h16v3H24zM26 46h12v3H26z') },
  Nahkampf: { kind: 'koennen', how: 'Abschuss mit dem Messer', art: `<g transform="rotate(40 32 32)">${a('M27 38V18c0-5 3-8 9-10v30z')}${k('M22 37h19v4H22zM28 41h7v14h-7z')}</g>` },
};

const PLATE: Record<Kind, string> = {
  multi: 'M3 9l6-6h46l6 6v46l-6 6H9l-6-6z', serie: 'M2 32a30 30 0 1 0 60 0a30 30 0 1 0-60 0z',
  koennen: 'M3 19L19 3h26l16 16v26L45 61H19L3 45z', moment: 'M8 3h48l5 58H3z',
};
const cache = new Map<string, SVGElement>();
/** Zeichnung wird einmal gelesen und dann nur noch kopiert */
export function badgeArt(name: string): Node {
  let s = cache.get(name);
  if (!s) {
    const b = BADGES[name];
    const box = document.createElement('div'); box.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" class="bdg ${b.kind}"><path class="p" d="${PLATE[b.kind]}"/>${b.art}</svg>`;
    cache.set(name, (s = box.firstElementChild as SVGElement));
  }
  return s.cloneNode(true);
}
