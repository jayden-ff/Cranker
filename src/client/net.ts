import { SERVER_HZ } from '../shared/constants';
import type { MapId } from '../shared/maps';
import type { ModeId } from '../shared/modes';
import { decodeSnap, type ServerMsg, type Snapshot } from '../shared/protocol';
import { Room } from '../shared/room';

export interface Conn {
  onMsg: (m: ServerMsg) => void; onSnap: (s: Snapshot) => void; onClose: (why: string) => void;
  send(d: string | ArrayBuffer): void;
  update(dt: number): void;
  close(): void;
  local: boolean; ping: number;
  /** nur im Übungsmodus, für automatische Tests */
  room?: Room;
}
const base = () => ({ onMsg: () => {}, onSnap: () => {}, onClose: () => {} });

/** Übungsmodus: derselbe Server-Code läuft direkt im Browser. */
export function localConn(name: string, primary: number, map: MapId, mode: ModeId, skill: number, bots: number, look = 0): Conn {
  const room = new Room({ id: 'LOKAL', map, mode, fill: bots + 1, botSkill: skill, rotate: true, seed: (Math.random() * 1e9) | 0 });
  let acc = 0, id = 0; const inbox: (string | ArrayBuffer)[] = [];
  const c: Conn = {
    ...base(), local: true, ping: 0, room,
    send: (d) => room.receive(id, d),
    update(dt) {
      if (!id) id = room.join(name, primary, null, (d) => inbox.push(d), null, look).id;
      acc = Math.min(acc + dt, 0.2);
      while (acc >= 1 / SERVER_HZ) { acc -= 1 / SERVER_HZ; room.step(); }
      for (let d; (d = inbox.shift()); ) if (typeof d === 'string') c.onMsg(JSON.parse(d)); else c.onSnap(decodeSnap(d));
    },
    close() { room.leave(id); },
  };
  return c;
}

export async function onlineAvailable(): Promise<boolean> {
  if (!location.protocol.startsWith('http')) return false;
  try { const r = await fetch('/api/health', { signal: AbortSignal.timeout(15000) }); return r.ok && ((await r.json()) as { ok?: boolean }).ok === true; } catch { return false; }
}

export async function onlineConn(name: string, token: string, primary: number, mode: ModeId, room: string | null, map: MapId | null, look = 0): Promise<Conn> {
  if (!room) { const r = await fetch(`/api/join?mode=${mode}`); if (!r.ok) throw new Error('Kein Raum gefunden'); room = ((await r.json()) as { room: string }).room; }
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${room}&mode=${mode}${map ? `&map=${map}` : ''}`);
  ws.binaryType = 'arraybuffer';
  await new Promise<void>((ok, no) => { const t = setTimeout(() => { ws.close(); no(new Error('Keine Antwort vom Server')); }, 8000); ws.onopen = () => { clearTimeout(t); ok(); }; ws.onerror = () => { clearTimeout(t); no(new Error('Raum ist voll oder nicht erreichbar')); }; });
  let t = 0;
  const c: Conn = {
    ...base(), local: false, ping: 0,
    send: (d) => { if (ws.readyState === 1) ws.send(d); },
    update(dt) { t -= dt; if (t <= 0) { t = 3; c.send(JSON.stringify({ t: 'ping', at: performance.now() })); } },
    close() { ws.onclose = null; ws.close(); },
  };
  ws.onmessage = (e) => { if (typeof e.data === 'string') { const m: ServerMsg = JSON.parse(e.data); if (m.t === 'pong') c.ping = Math.round(performance.now() - m.at); else c.onMsg(m); } else c.onSnap(decodeSnap(e.data)); };
  ws.onclose = () => c.onClose('Verbindung verloren');
  ws.send(JSON.stringify({ t: 'join', name, primary, token, look }));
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
