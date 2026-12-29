/**
 * Abzeichen sind bedruckte Blechplättchen mit Biegelaschen, wie sie Blechspielzeug zusammenhalten.
 * Die Form sagt, wofür es ist: eckig = mehrere auf einmal, rund = Serie, abgeschrägt = Können, Trapez = besonderer Moment.
 * Lackiert = verdient, blankes Blech = fehlt noch.
 */
type Kind = 'multi' | 'serie' | 'koennen' | 'moment';
export interface Badge { kind: Kind; how: string; art: string; tabs?: number }

// a = heller Druck mit Tuschelinie, k = nur Tusche
const a = (d: string, more = '') => `<path class="a" d="${d}" ${more}/>`, k = (d: string, more = '') => `<path class="k" d="${d}" ${more}/>`;
const can = (x: number, y: number) => a(`M${x - 7} ${y - 6}h14v14h-14z`) + k(`M${x - 8} ${y - 8}h16v3h-16zM${x - 7} ${y}h14v3h-14z`);
const cog = (r: number, n: number) => { let d = ''; for (let i = 0; i < n * 4; i++) { const w = i / (n * 4) * Math.PI * 2, q = i % 4 === 1 || i % 4 === 2 ? r : r * 0.78; d += `${i ? 'L' : 'M'}${(32 + Math.cos(w) * q).toFixed(1)} ${(32 + Math.sin(w) * q).toFixed(1)}`; } return d + 'zM27 32a5 5 0 1 0 10 0a5 5 0 1 0-10 0z'; };

export const BADGES: Record<string, Badge> = {
  Kopftreffer: { kind: 'koennen', how: 'Abschuss mit einem Kopftreffer', art: a('M19 47V34a13 13 0 0 1 26 0v13z') + k('M22 35h20v6H22zM26 11h12v4h-4v9h-4v-9h-4z') },
  Doppelpack: { kind: 'multi', tabs: 2, how: '2 Abschüsse kurz hintereinander', art: can(23, 32) + can(41, 32) },
  Dreierpack: { kind: 'multi', tabs: 3, how: '3 Abschüsse kurz hintereinander', art: can(32, 23) + can(23, 41) + can(41, 41) },
  Viererpack: { kind: 'multi', tabs: 4, how: '4 Abschüsse kurz hintereinander', art: can(23, 23) + can(41, 23) + can(23, 41) + can(41, 41) },
  Kettenreaktion: { kind: 'multi', tabs: 5, how: '5 oder mehr Abschüsse kurz hintereinander', art: [[20, 44], [32, 32], [44, 20]].map(([x, y]) => `<g transform="rotate(-45 ${x} ${y})"><rect class="k" x="${x - 12}" y="${y - 7}" width="24" height="14" rx="7"/><rect class="l" x="${x - 9.5}" y="${y - 4.5}" width="19" height="9" rx="4.5"/></g>`).join('') },
  'Zwei auf einen Streich': { kind: 'multi', tabs: 2, how: '2 Gegner im selben Augenblick', art: `<g transform="rotate(35 32 32)">${a('M21 10h22v24H21z')}${k('M30 34h4v20h-4zM25 14h3v16h-3zM30.5 14h3v16h-3zM36 14h3v16h-3z')}</g>` },
  'Läuft wie geölt': { kind: 'serie', how: 'Serie von 5', art: a('M32 12c8 11 12 17 12 23a12 12 0 0 1-24 0c0-6 4-12 12-23z') + k('M25 35h4a5 5 0 0 0 5 6v4a9 9 0 0 1-9-10z') },
  Heißgelaufen: { kind: 'serie', how: 'Serie von 10', art: a('M27 15a5 5 0 0 1 10 0v18a9 9 0 1 1-10 0z') + k('M30.5 20h3v16a5 5 0 1 1-3 0zM41 16h7v3h-7zM41 23h5v3h-5zM41 30h7v3h-7z') },
  'Nicht zu bremsen': { kind: 'serie', how: 'Serie von 15', art: a('M24 32a12 12 0 1 0 24 0a12 12 0 1 0-24 0z') + k('M32 32a4 4 0 1 0 8 0a4 4 0 1 0-8 0zM12 23h12v3H12zM9 31h11v3H9zM12 39h12v3H12z') },
  'Reif fürs Museum': { kind: 'serie', how: 'Serie von 20', art: a('M20 27h6v16h-6zM29 27h6v16h-6zM38 27h6v16h-6z') + k('M14 26L32 13l18 13zM15 43h34v4H15z') },
  'Erster Schrott': { kind: 'moment', how: 'Erster Abschuss der Runde', art: a('M18 16h10v15a4 4 0 0 0 8 0V16h10v15a14 14 0 0 1-28 0z') + k('M17 14h12v7H17zM35 14h12v7H35z') },
  Retourkutsche: { kind: 'moment', how: 'Den erwischt, der dich zerlegt hat', art: a('M18 47V29a11 11 0 0 1 22 0v5h7L36.5 47 26 34h6v-5a3 3 0 0 0-6 0v18z') },
  'Sand im Getriebe': { kind: 'moment', how: 'Eine Serie ab 5 beendet', art: `<path class="a" fill-rule="evenodd" d="${cog(18, 8)}"/>` + k('M37 17h4v4h-4zM42 24h4v4h-4zM34 23h3v3h-3zM45 15h3v3h-3zM39 29h3v3h-3z') },
  Blitzstart: { kind: 'moment', how: 'Abschuss in den ersten 3 Sekunden eines Lebens', art: a('M37 11L19 35h10l-3 17 19-26H34z') },
  'Letzte Drehung': { kind: 'moment', how: 'Abschuss mit höchstens 25 Leben', art: a('M88 146V96C60 122 18 108 18 68S64 16 100 46C136 16 182 28 182 68S140 122 112 96V146ZM58 51a17 17 0 1 0 0 34a17 17 0 1 0 0-34zM142 51a17 17 0 1 0 0 34a17 17 0 1 0 0-34z', 'fill-rule="evenodd" vector-effect="non-scaling-stroke" transform="translate(10.5 14) scale(.215)"') },
  'Letzter Schuss': { kind: 'koennen', how: 'Abschuss mit der letzten Kugel im Magazin', art: a('M25 47V31c0-9 4-15 7-18 3 3 7 9 7 18v16z') + k('M24 38h16v4H24z') },
  Weitschuss: { kind: 'koennen', how: 'Abschuss ab 35 Metern', art: `<g transform="rotate(-28 32 32)">${a('M12 27h12v10H12zM24 25h12v14H24zM36 22h14v20H36z')}${k('M47 21h5v22h-5zM23 25h3v14h-3z')}</g>` },
  'Im Vorbeirutschen': { kind: 'koennen', how: 'Abschuss beim Rutschen', art: k('M15 20h4v28h-4zM25 26h4v22h-4zM17 27h10v3H17zM17 35h10v3H17z') + a('M13 15h13l17 25h8v7H39L22 22h-9z') },
  'Aus der Luft': { kind: 'koennen', how: 'Abschuss in der Luft', art: a('M25 33C13 29 11 16 17 14c6-1 10 7 15 12 5-5 9-13 15-12 6 2 4 15-8 19v9H25z') + k('M24 42h16v3H24zM26 46h12v3H26z') },
  Handarbeit: { kind: 'koennen', how: 'Abschuss mit dem Schraubenschlüssel', art: `<g transform="rotate(40 32 32)">${a('M28 53V31a11 11 0 0 1-4-19v10l8 4 8-4V12a11 11 0 0 1-4 19v22z')}</g>` },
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
    const b = BADGES[name], n = b.tabs ?? 2, t = Array.from({ length: n }, (_, i) => `M${(32 + (i - (n - 1) / 2) * (n > 3 ? 10 : 15) - 3.5).toFixed(1)} 56h7v13h-7z`).join('');
    const box = document.createElement('div'); box.innerHTML = `<svg viewBox="0 0 64 72" aria-hidden="true" class="bdg ${b.kind}"><path class="t" d="${t}"/><path class="p" d="${PLATE[b.kind]}"/>${b.art}</svg>`;
    cache.set(name, (s = box.firstElementChild as SVGElement));
  }
  return s.cloneNode(true);
}
