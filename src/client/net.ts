import { SERVER_HZ } from '../shared/constants';
import type { MapId } from '../shared/maps';
import type { ModeId } from '../shared/modes';
import { Unpacker } from '../shared/delta';
import { decodeClip, isClip, type Clip } from '../shared/replay';
import { decodeSnap, type ServerMsg, type Snapshot } from '../shared/protocol';
import { Room } from '../shared/room';

export interface Conn {
  onMsg: (m: ServerMsg) => void; onSnap: (s: Snapshot) => void; /** Killcam oder bester Abschuss */ onClip: (c: Clip) => void; onClose: (why: string) => void;
  /** Text, solange neu verbunden wird; null = wieder da */ onStatus: (t: string | null) => void;
  /** Es gibt eine neue Version, die Seite muss neu laden */ onUpdate: () => void;
  send(d: string | ArrayBuffer): void;
  update(dt: number): void;
  close(): void;
  local: boolean; ping: number;
  /** nur im Übungsmodus, für automatische Tests */
  room?: Room;
}
const base = () => ({ onMsg: () => {}, onSnap: () => {}, onClip: () => {}, onClose: () => {}, onStatus: () => {}, onUpdate: () => {} });

/** Übungsmodus: derselbe Server-Code läuft direkt im Browser. */
export function localConn(name: string, primary: number, map: MapId, mode: ModeId, skill: number, bots: number, look = 0, kits: number[] = [], admin = false): Conn {
  const room = new Room({ id: 'LOKAL', map, mode, fill: bots + 1, botSkill: skill, rotate: true, local: true, seed: (Math.random() * 1e9) | 0 });
  let acc = 0, id = 0; const inbox: (string | ArrayBuffer)[] = [];
  const c: Conn = {
    ...base(), local: true, ping: 0, room,
    send: (d) => room.receive(id, d),
    update(dt) {
      if (!id) { const p = room.join(name, primary, null, (d) => inbox.push(d), null, look, '', kits); id = p.id; if (admin) room.allow(p); }
      acc = Math.min(acc + dt, 0.2);
      while (acc >= 1 / SERVER_HZ) { acc -= 1 / SERVER_HZ; room.step(); }
      for (let d; (d = inbox.shift()); ) if (typeof d === 'string') c.onMsg(JSON.parse(d)); else if (isClip(d)) c.onClip(decodeClip(d)); else c.onSnap(decodeSnap(d));
    },
    close() { room.leave(id); },
  };
  return c;
}

export async function onlineAvailable(): Promise<boolean> {
  if (!location.protocol.startsWith('http')) return false;
  try { const r = await fetch('/api/health', { signal: AbortSignal.timeout(15000) }); return r.ok && ((await r.json()) as { ok?: boolean }).ok === true; } catch { return false; }
}

/** Was der Server über einen Raum weiß. mode null = den Raum gab es noch nie */
export interface RoomPeek { names: string[]; mode: ModeId | null; map: MapId | null; full: boolean }
export async function peekRoom(code: string): Promise<RoomPeek | null> {
  try { const r = await fetch(`/api/room?room=${code}`, { signal: AbortSignal.timeout(6000) }); return r.ok ? ((await r.json()) as RoomPeek) : null; } catch { return null; }
}

/** Kennung des Spielcodes, den diese Seite geladen hat. Ein Update ändert sie, dann muss die Seite neu laden. */
const stamp = (d: Document) => d.querySelector<HTMLMetaElement>('meta[name=stand]')?.content ?? '';
export async function outdated(): Promise<boolean> {
  const mine = stamp(document); if (!mine) return false;
  try { const r = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(6000) }), now = r.ok ? stamp(new DOMParser().parseFromString(await r.text(), 'text/html')) : ''; return now !== '' && now !== mine; } catch { return false; }
}

/** Kennung dieses Tabs: damit bekommt man nach einem Abbruch oder Neuladen seinen Platz und seine Punkte zurück */
function seatKey(): string {
  try { let k = sessionStorage.getItem('cranker.platz'); if (!k) sessionStorage.setItem('cranker.platz', (k = crypto.randomUUID())); return k; } catch { return crypto.randomUUID?.() ?? ''; }
}

/** Gründe, bei denen neu verbinden nichts bringt */
const FINAL: Record<number, string> = { 4001: 'Du spielst in einem anderen Tab weiter.', 4002: 'Du warst 10 Minuten weg und hast Platz gemacht. Mit einem Klick bist du wieder drin.', 4003: 'Der Raum ist voll.' };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Join { name: string; token: string; primary: number; look: number; kits: number[]; room: string | null; mode: ModeId; map: MapId | null; fill: number; skill: number }

/** Verbindung zu einem Raum. Reißt sie ab, verbindet sie sich von selbst neu; das Spiel merkt nur eine kurze Pause. */
export async function onlineConn(j: Join): Promise<Conn> {
  let room = j.room;
  if (!room) { const r = await fetch(`/api/join?mode=${j.mode}`); if (!r.ok) throw new Error('Kein Raum gefunden'); room = ((await r.json()) as { room: string }).room; }
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${room}&mode=${j.mode}${j.map ? `&map=${j.map}` : ''}&fill=${j.fill}&skill=${j.skill}`, seat = seatKey();
  const early: ServerMsg[] = []; let ready = false;
  /** Die letzten Messungen; angezeigt wird die mittlere, damit ein Ausreißer nicht erschreckt */
  const pings: number[] = [];
  let ws!: WebSocket, closed = false, heard = 0, beat = 0;
  /** fertig, sobald der Server einen begrüßt hat */
  const dial = () => new Promise<void>((ok, no) => {
    const s = new WebSocket(url), unpack = new Unpacker(); let in_ = false; ws = s; s.binaryType = 'arraybuffer';
    const t = setTimeout(() => { s.close(); no(new Error('Keine Antwort vom Server')); }, 8000);
    s.onopen = () => s.send(JSON.stringify({ t: 'join', name: j.name, primary: j.primary, token: j.token, look: j.look, seat, kits: j.kits }));
    s.onmessage = (e) => {
      heard = performance.now(); if (s !== ws || closed) return;
      if (typeof e.data !== 'string') {
        if (isClip(e.data)) { if (ready) c.onClip(decodeClip(e.data)); return; }
        // Auch auspacken, wenn noch keiner zuhört: das nächste Paket baut darauf auf
        const full = unpack.unpack(e.data); if (full && ready) c.onSnap(decodeSnap(full)); return;
      }
      const m: ServerMsg = JSON.parse(e.data);
      if (m.t === 'pong') { pings.push(performance.now() - m.at); if (pings.length > 5) pings.shift(); c.ping = Math.round([...pings].sort((a, b) => a - b)[pings.length >> 1]); return; }
      if (ready) c.onMsg(m); else early.push(m); if (m.t === 'welcome') { in_ = true; clearTimeout(t); pings.length = 0; s.send(JSON.stringify({ t: 'ping', at: performance.now() })); ok(); }
    };
    s.onclose = (e) => { clearTimeout(t); const why = FINAL[e.code]; if (!in_) no(Object.assign(new Error(why ?? 'Der Raum ist nicht erreichbar'), { final: !!why })); else if (s === ws && !closed) { if (why) end(why); else void again(); } };
  });
  const end = (why: string) => { closed = true; clearInterval(beat); c.onClose(why); };
  let busy = false;
  const again = async () => {
    if (busy) return; busy = true;
    for (let i = 0; i < 14 && !closed; i++) {
      c.onStatus('Verbindung weg, du bist gleich wieder drin'); await wait(i ? Math.min(4000, 700 * i) + Math.random() * 400 : 250); if (closed) return;
      // Das Spiel wurde inzwischen erneuert: die alte Seite passt nicht mehr zum Server
      if (await outdated()) { closed = true; clearInterval(beat); c.onUpdate(); return; }
      try { await dial(); busy = false; c.onStatus(null); return; } catch (e) { if ((e as { final?: boolean }).final) { end((e as Error).message); return; } }
    }
    if (!closed) end('Die Verbindung ist weg. Ein Klick auf Beitreten bringt dich zurück in den Raum.');
  };
  const c: Conn = {
    ...base(), local: false, ping: 0,
    send: (d) => { if (ws.readyState === 1 && !busy) ws.send(d); },
    // erst mit dem ersten Bild zustellen, vorher hört das Spiel noch nicht zu
    update() { if (!ready) { ready = true; for (const m of early.splice(0)) c.onMsg(m); } },
    close() { closed = true; clearInterval(beat); ws.onclose = null; ws.close(); },
  };
  await dial();
  // Läuft auch im Hintergrund weiter, wo das Bild steht. 30 Nachrichten pro Sekunde kommen immer, Stille heißt: Leitung tot
  let asleep = performance.now();
  beat = window.setInterval(() => {
    const now = performance.now(), slept = now - asleep > 4000; asleep = now; if (busy) return;
    if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', at: now }));
    if (!slept && now - heard > 6000) { ws.onclose = null; ws.close(); void again(); }
  }, 3000);
  return c;
}

/** Wie viele Menschen gerade in öffentlichen Räumen spielen, nach Modus */
export async function playing(): Promise<Record<string, number>> {
  try { const r = await fetch('/api/online', { signal: AbortSignal.timeout(6000) }); return r.ok ? ((await r.json()) as Record<string, number>) : {}; } catch { return {}; }
}

export interface Rank { name: string; kills: number; deaths: number; wins: number }
/** null = kein Server erreichbar */
export async function leaderboard(): Promise<Rank[] | null> {
  if (!location.protocol.startsWith('http')) return null;
  try { const r = await fetch('/api/leaderboard', { signal: AbortSignal.timeout(6000) }); return r.ok ? ((await r.json()) as Rank[]) : null; } catch { return null; }
}
