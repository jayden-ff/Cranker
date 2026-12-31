import type { GameEvent, ServerMsg } from '../shared/protocol';
import { RULES } from '../shared/party';
import type { Hud } from './hud';
import type { Sound } from './audio';

type State = Extract<ServerMsg, { t: 'state' }>;

/** Zeile unter der Uhr. null = der Modus hat nichts Eigenes zu sagen. since = Sekunden seit der letzten Nachricht vom Server */
export function partyLine(s: State, id: number, mode: string, since: number): string | null {
  const p = s.party, name = () => s.players.find((q) => q.id === s.gold)?.name ?? '';
  if (s.over) return null;
  if (mode === 'bombe') {
    if (!s.gold) return 'Gleich kommt die nächste Bombe';
    const t = Math.max(0, Math.ceil((p?.fuse ?? 0) - since));
    return s.gold === id ? `Du hast die Bombe! Noch ${t} s` : `${name()} hat die Bombe, noch ${t} s`;
  }
  if (mode === 'zufall' && p?.rule !== undefined && RULES[p.rule]) return `${RULES[p.rule].name}, noch ${Math.max(0, Math.ceil((p.left ?? 0) - since))} s`;
  return null;
}

/** Ansagen der Party-Modi. true = war eine davon */
export function partyNews(e: Extract<GameEvent, { e: 'mode' }>, me: number, name: (id: number) => string, hud: Hud, sound: Sound): boolean {
  if (e.k === 'bomb') {
    if (e.id === me) { hud.note(e.n ? `${name(e.n)} hat dir die Bombe gegeben: weg damit!` : 'Du hast die Bombe: weg damit!', 2.4); sound.horn(false); }
    else { hud.note(e.n === me ? `Losgeworden! Jetzt hat ${name(e.id)} die Bombe` : `${name(e.id)} hat die Bombe`, 1.8); if (e.n === me) sound.stage(); else sound.clink(1, 0); }
  } else if (e.k === 'bang') hud.note(e.id === me ? 'Die Bombe ist bei dir geplatzt' : `${name(e.id)} ist mit der Bombe hochgegangen`, 2.4);
  else if (e.k === 'rule') { const r = RULES[e.n]; if (r) hud.note(`${r.name}: ${r.text}`, 3.4); sound.bell(); }
  else return false;
  return true;
}

/** Ticken der Bombe: wird zum Ende hin schneller und ist nur in der Nähe zu hören */
export class Ticker {
  private t = 0;
  update(dt: number, left: number, near: number, pan: number, sound: Sound) { if ((this.t -= dt) > 0 || left <= 0) return; this.t = Math.max(0.09, Math.min(1, left / 9)); if (near > 0.05) sound.tick(near, pan, left < 4); }
}
