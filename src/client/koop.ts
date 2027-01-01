import { Call, pathLength, type KoopState } from '../shared/koop';
import type { ModeId } from '../shared/modes';
import type { GameEvent, ServerMsg } from '../shared/protocol';
import type { Sound } from './audio';
import type { Hud } from './hud';

type State = Extract<ServerMsg, { t: 'state' }>;
type P3 = { x: number; y: number; z: number };
const sec = (t: number, since: number) => Math.max(0, Math.ceil(t - since));

/** Große Zeile oben in der Mitte */
export function koopClock(mode: ModeId, k: KoopState, since: number): string {
  if (mode === 'abwehr') return `Welle ${Math.min(k.n + 1, k.of)} von ${k.of}`; if (mode === 'bosse') return `Runde ${Math.min(k.n + 1, k.of)} von ${k.of}`;
  if (mode === 'roboter') return `Noch ${Math.ceil(Math.max(0, pathLength(k.path!) - k.d - k.v * since))} m`;
  if (mode === 'flucht' && k.step) { const t = sec(k.t, since); return k.step === 2 ? 'Einsteigen!' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
  return mode === 'flucht' ? `${k.n} von ${k.of} Kanistern` : `Zone ${Math.min(k.n + 1, k.of)} von ${k.of}`;
}
/** Zeile unter der Uhr */
export function koopLine(mode: ModeId, k: KoopState, s: State, me: number, since: number): string {
  const left = s.wave?.left ?? 0, foes = left === 1 ? 'noch ein Zombie' : `noch ${left} Zombies`;
  if (mode === 'sturm') return `${k.lives === 1 ? 'Nur noch ein Leben' : `Noch ${k.lives} Leben`} für alle, ${s.holder === 2 ? 'Zone umkämpft' : k.hp > 0 ? `Zone zu ${Math.floor(k.hp)} % erobert` : 'ab in die Zone'}`;
  if (mode === 'abwehr') return s.wave?.pause ? `Generator bei ${k.hp} %, gleich kommt Welle ${k.n + 1}` : `Generator bei ${k.hp} %, ${foes}`;
  if (mode === 'bosse') return s.wave?.pause ? (k.n ? `Gleich kommt Runde ${k.n + 1}` : 'Gleich kommt der erste Boss') : left === 1 ? 'Noch ein Gegner' : `Noch ${left} Gegner`;
  const tries = k.lives === 1 ? ', noch ein Neuanfang' : k.lives ? '' : ', kein Neuanfang mehr';
  if (mode === 'roboter') return s.wave?.pause ? 'Gleich fährt der Roboter los' : k.fix >= 0 ? `Roboter kaputt: stellt euch dazu, ${Math.floor(k.fix * 100)} % repariert` : k.v === 0 ? 'Bleibt beim Roboter, sonst fährt er nicht' : k.v < 1 ? 'Zombies bremsen den Roboter: schießt sie weg' : `Etappe ${Math.min(k.n + 1, k.of)} von ${k.of}${tries}`;
  if (k.step === 1) return 'Haltet durch, der Hubschrauber ist unterwegs'; if (k.step === 2) return `Alle in den Kreis, Abflug in ${sec(k.t, since)} s`;
  const mine = k.cans.find((c) => c.by === me); return s.wave?.pause ? 'Gleich geht es los' : mine ? (mine.fill > 0 ? `Du füllst ein, ${Math.floor(mine.fill * 100)} %` : 'Bring den Kanister zum Landeplatz') : `Kanister holen und einfüllen${tries}`;
}
/** Balken oben, wenn gerade kein Boss da ist */
export const koopBar = (mode: ModeId, k: KoopState) => (k.hp < 0 ? null : { name: mode === 'abwehr' ? 'Generator' : mode === 'roboter' ? (k.fix >= 0 ? 'Reparatur' : 'Roboter') : 'Zone', hp: k.fix >= 0 ? Math.min(100, k.fix * 100) : k.hp });

/** Wohin der Pfeil zeigt. bot = wo der Roboter im Bild gerade ist */
export function koopMark(mode: ModeId, k: KoopState, me: number, at: P3, pause: boolean, bot: P3): (P3 & { text: string }) | null {
  const far = (p: P3) => Math.hypot(p.x - at.x, p.z - at.z);
  if (mode === 'abwehr') return k.at && far(k.at) > (pause ? 6 : 14) ? { ...k.at, text: 'Generator' } : null;
  if (mode === 'roboter') return far(bot) > 6 ? { ...bot, text: 'Roboter' } : null;
  if (mode !== 'flucht' || !k.at) return null; if (k.step) return far(k.at) > 3.6 ? { ...k.at, text: k.step === 2 ? 'Hubschrauber' : 'Landeplatz' } : null;
  const free = k.cans.filter((c) => !c.by).sort((a, b) => far(a) - far(b))[0]; if (k.cans.some((c) => c.by === me) || !free) return far(k.at) > 3.6 ? { ...k.at, text: 'Landeplatz' } : null; return { x: free.x, y: free.y, z: free.z, text: 'Kanister' };
}

/** Ansagen */
export function koopNews(e: Extract<GameEvent, { e: 'mode' }>, mode: ModeId, me: number, name: (id: number) => string, k: KoopState | undefined, hud: Hud, sound: Sound) {
  const mine = e.id === me, say = (t: string, d = 2.8) => hud.note(t, d), n = k?.n ?? 0, of = k?.of ?? 0, thing = mode === 'abwehr' ? 'Generator' : 'Roboter';
  switch (e.n) {
    case Call.GO: if (mode === 'roboter') say('Los geht es: bleibt beim Roboter', 3.2); else say('Holt die Kanister und bringt sie zum Landeplatz', 3.6); sound.horn(false); break;
    case Call.HALF: say(`Der ${thing} ist halb kaputt`); sound.horn(false); break;
    case Call.DANGER: say(`Der ${thing} hält nicht mehr lange!`); sound.horn(true); break;
    case Call.POINT: say(`Etappe ${n} von ${of} geschafft`); sound.finish(true); break;
    case Call.BROKEN: say('Der Roboter ist kaputt! Stellt euch dazu, dann repariert ihr ihn', 3.8); sound.boom(null, 0.8); break;
    case Call.FIXED: say('Der Roboter fährt wieder'); sound.power(); break;
    case Call.TAKE: if (mine) { say('Kanister! Ab zum Landeplatz'); sound.pickup(); } else sound.clink(null, 0.8); break;
    case Call.DROP: say('Ein Kanister liegt wieder am Boden', 2); sound.clink(); break;
    case Call.TANK: say(`${mine ? 'Eingefüllt' : `${name(e.id)} hat eingefüllt`}: ${n} von ${of}`, 2.2); sound.stage(); break;
    case Call.HELI: say('Aufgetankt! Haltet durch, der Hubschrauber kommt', 4); sound.finish(true); break;
    case Call.LANDED: say('Der Hubschrauber ist da: alle in den Kreis!', 3.8); sound.horn(true); break;
    case Call.WON: sound.finish(true); break;
    case Call.ZONE: say(`Zone erobert, ${n} von ${of}. Weiter zur nächsten!`, 3.2); sound.finish(true); break;
    case Call.LIFE: say(mode === 'sturm' ? 'Nur noch ein Leben übrig' : 'Alle umgefallen! Ein Neuanfang bleibt euch noch', 3.2); sound.horn(true); break;
    case Call.EMPTY: say(mode === 'sturm' ? 'Keine Leben mehr: wer jetzt umfällt, ist raus' : 'Das ist der letzte Versuch', 3.2); sound.horn(true); break;
    case Call.ROUND: say(`Runde ${e.id} von ${of}`, 3); sound.horn(true); break;
  }
}
