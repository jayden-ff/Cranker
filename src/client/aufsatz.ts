import { PARTS, partOf, SLOTS } from '../shared/kits';
import { WEAPONS } from '../shared/weapons';

/** Ein Zeichen pro Platz an der Waffe: Visier, Mündung, Magazin, Griff */
const ICONS = [
  '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  '<path d="M2 10h7v4H2zM9 7h12v10H9zM13 7v5M17 7v5"/>',
  '<path d="M8 2h8l-1 8 3 10-8 2-3-11zM8 7h7M8 13l8-2"/>',
  '<path d="M2 3h20v4H2zM8 7h7l1 14H9z"/>',
];
export interface Mount { slot: number; /** leer = hier passt etwas hin, es ist aber nichts dran */ name: string }
/** Was an der Waffe steckt. free: auch die Plätze, an denen noch etwas passen würde */
export function mounts(id: number, kit: number, free = false): Mount[] {
  const w = WEAPONS[id]; if (!w || w.melee) return [];
  return SLOTS.flatMap((_, slot) => { const name = PARTS[slot][partOf(kit, slot) - 1]?.name ?? ''; return name || free && PARTS[slot].some((p) => p.fits(w)) ? [{ slot, name }] : []; });
}
export const chips = (l: Mount[]) => l.map(({ slot, name }) => {
  const e = document.createElement('span'); e.className = name ? 'chip' : 'chip leer'; e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[slot]}</svg>`; if (name) e.append(name); else e.title = `${SLOTS[slot]} frei`; return e;
});
