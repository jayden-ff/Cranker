import type { GameEvent, ServerMsg } from '../shared/protocol';
import { formOf, Form, propOf, PROPS } from '../shared/looks';
import { LAVA, RING, RULES } from '../shared/party';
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
  if (mode === 'lava' && p?.lava) {
    const t = p.lava.t + since, end = LAVA.CALM + LAVA.RISE + LAVA.HIGH;
    return t < LAVA.CALM ? `Lava steigt in ${Math.ceil(LAVA.CALM - t)} s` : t < end ? `Bleib oben, noch ${Math.ceil(end - t)} s` : 'Die Lava sinkt';
  }
  if (mode === 'riese') return !s.gold ? 'Gleich kommt der nächste Riese' : s.gold === id ? 'Du bist der Riese: bleib am Leben' : `${name()} ist der Riese, alle drauf`;
  if (mode === 'eis') {
    const me = s.players.find((q) => q.id === id), iced = (q: { look?: number }) => formOf(q.look) === Form.ICE; if (!me) return null;
    if (iced(me)) return 'Eingefroren: deine Mitspieler müssen zu dir';
    const n = s.players.filter((q) => q.team === me.team && iced(q)).length; return `bis 5, du bist ${me.team ? 'Blau' : 'Rot'}${n ? `, ${n} aus deinem Team ${n === 1 ? 'ist' : 'sind'} eingefroren` : ''}`;
  }
  if (mode === 'letzter' && p?.ring) { const t = p.ring.t + since; return `${t < RING.WAIT ? 'Der Kreis wird gleich enger' : 'Der Kreis wird enger'}, du hast ${s.players.find((q) => q.id === id)?.score ?? 0} von 12`; }
  if (mode === 'verstecken') {
    const me = s.players.find((q) => q.id === id), wait = Math.max(0, Math.ceil((p?.hide ?? 0) - since)), k = propOf(me?.look); if (!me) return null;
    if (me.team === 0) return wait ? `Du suchst, los geht es in ${wait} s` : 'Finde sie alle. Daneben kostet Leben';
    return `${wait ? `Versteck dich, noch ${wait} s` : 'Nicht bewegen'}. Du bist: ${PROPS[k]?.name ?? ''}`;
  }
  if (mode === 'flagge' && p?.flags) {
    const me = s.players.find((q) => q.id === id); if (!me || me.team < 0) return null; const mine = p.flags[me.team], foe = p.flags[1 - me.team];
    return foe.by === id ? 'Du hast die Flagge: ab nach Hause' : !mine.home ? 'Eure Flagge ist weg, holt sie zurück' : foe.by ? 'Ihr habt die Flagge, deckt den Träger' : `bis 3, du bist ${me.team ? 'Blau' : 'Rot'}`;
  }
  if (mode === 'zufall' && p?.rule !== undefined && RULES[p.rule]) return `${RULES[p.rule].name}, noch ${Math.max(0, Math.ceil((p.left ?? 0) - since))} s`;
  return null;
}

/** Ansagen der Party-Modi. true = war eine davon */
export function partyNews(e: Extract<GameEvent, { e: 'mode' }>, me: number, name: (id: number) => string, hud: Hud, sound: Sound, team = -1): boolean {
  if (e.k === 'bomb') {
    if (e.id === me) { hud.note(e.n ? `${name(e.n)} hat dir die Bombe gegeben: weg damit!` : 'Du hast die Bombe: weg damit!', 2.4); sound.horn(false); }
    else { hud.note(e.n === me ? `Losgeworden! Jetzt hat ${name(e.id)} die Bombe` : `${name(e.id)} hat die Bombe`, 1.8); if (e.n === me) sound.stage(); else sound.clink(1, 0); }
  } else if (e.k === 'bang') hud.note(e.id === me ? 'Die Bombe ist bei dir geplatzt' : `${name(e.id)} ist mit der Bombe hochgegangen`, 2.4);
  else if (e.k === 'rule') { const r = RULES[e.n]; if (r) hud.note(`${r.name}: ${r.text}`, 3.4); sound.bell(); }
  else if (e.k === 'rise') { hud.note('Die Lava kommt: rauf auf etwas Hohes!', 3); sound.horn(false); }
  else if (e.k === 'sink') { hud.note('Überstanden, die Lava sinkt', 2); sound.stage(); }
  else if (e.k === 'giant') { hud.note(e.id === me ? 'Du bist der Riese!' : `${name(e.id)} ist jetzt der Riese`, 2.6); sound.horn(true); }
  else if (e.k === 'frozen') { if (e.id === me) { hud.note('Du bist eingefroren', 2.4); sound.die(); } else { hud.note(`${name(e.id)} ist eingefroren`, 1.5); if (e.n === me) sound.kill(1, false); else sound.clink(0.7, 0); } }
  else if (e.k === 'thaw') { if (e.id === me) { hud.note(e.n ? `${name(e.n)} hat dich aufgetaut` : 'Du bist aufgetaut', 1.8); sound.release(); } else if (e.n === me) { hud.note(`${name(e.id)} aufgetaut`, 1.6); sound.stage(); } }
  else if (e.k === 'allice') { hud.note(`Alle eingefroren: Punkt für ${e.n ? 'Blau' : 'Rot'}`, 3); sound.bell(); }
  else if (e.k === 'solo') { hud.note(!e.id ? 'Keiner ist übrig' : e.id === me ? 'Du bist als Letzter übrig!' : `${name(e.id)} ist als Letzter übrig`, 3); sound.finish(e.id === me); }
  else if (e.k === 'seeker') { if (e.id === me) hud.note('Du suchst. Gleich geht es los', 3); else if (team !== 0) hud.note(`${name(e.id)} sucht. Laden wechselt den Gegenstand, Schießen pfeift`, 4.5); sound.bell(); }
  else if (e.k === 'seek') { hud.note(team === 0 ? 'Los, such sie' : 'Die Sucher kommen: stillhalten', 2.6); sound.horn(false); }
  else if (e.k === 'found') { if (e.id === me) hud.note('Gefunden! Jetzt suchst du mit', 2.6); }
  else if (e.k === 'ftake') { hud.note(e.id === me ? 'Du hast die Flagge: ab nach Hause' : e.n === team ? `${name(e.id)} klaut eure Flagge!` : `${name(e.id)} hat die Flagge`, 2.4); if (e.n === team) sound.horn(false); else sound.stage(); }
  else if (e.k === 'fdrop') { hud.note(e.n === team ? 'Eure Flagge liegt am Boden' : 'Die Flagge liegt am Boden', 2); sound.clink(1, 0); }
  else if (e.k === 'fback') { hud.note(e.n === team ? 'Eure Flagge ist wieder da' : 'Die Flagge ist wieder in ihrer Basis', 2); sound.clink(1, 0); }
  else if (e.k === 'fscore') { hud.note(e.id === me ? 'Flagge abgegeben!' : `${name(e.id)} hat die Flagge abgegeben`, 2.8); sound.finish(e.n === team); }
  else return false;
  return true;
}

/** Ticken der Bombe: wird zum Ende hin schneller und ist nur in der Nähe zu hören */
export class Ticker {
  private t = 0;
  update(dt: number, left: number, near: number, pan: number, sound: Sound) { if ((this.t -= dt) > 0 || left <= 0) return; this.t = Math.max(0.09, Math.min(1, left / 9)); if (near > 0.05) sound.tick(near, pan, left < 4); }
}
