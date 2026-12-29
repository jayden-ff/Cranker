import { SERVER_HZ } from '../shared/constants';
import { isMap, MAP_IDS } from '../shared/maps';
import { isMode, type ModeId } from '../shared/modes';
import type { ClientMsg } from '../shared/protocol';
import { Room, type MatchResult } from '../shared/room';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  /** Bestenliste. Ohne D1 läuft das Spiel trotzdem, nur eben ohne Liste. */
  DB?: D1Database;
}

const MAX_PLAYERS = 10;
const ROOM_ID = /^[A-Z0-9]{4,12}$/;
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const cleanName = (n: unknown) => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16) : '') || 'Blechling';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return json({ ok: true });
    if (url.pathname === '/api/join') {
      const mode = url.searchParams.get('mode');
      if (!isMode(mode)) return json({ error: 'mode' }, 400);
      return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(`https://lobby/find?mode=${mode}`);
    }
    if (url.pathname === '/api/online') return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch('https://lobby/count');
    if (url.pathname === '/api/leaderboard') {
      if (!env.DB) return json([]);
      const r = await env.DB.prepare('SELECT name, kills, deaths, wins FROM players ORDER BY kills DESC LIMIT 20').all();
      return json(r.results);
    }
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
      // Nur von der eigenen Seite aus verbinden
      const origin = req.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);
      const room = url.searchParams.get('room') ?? '';
      if (!ROOM_ID.test(room) || !isMode(url.searchParams.get('mode'))) return json({ error: 'room' }, 400);
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

/** Ein Objekt pro Spielraum. Rechnet nur, solange jemand drin ist. */
export class RoomObject implements DurableObject {
  private room: Room | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0; private debt = 0; private pending = 0; private told = 0;

  constructor(private ctx: DurableObjectState, private env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), id = url.searchParams.get('room')!, mode = url.searchParams.get('mode') as ModeId, map = url.searchParams.get('map');
    if ((this.room?.humans ?? 0) + this.pending >= MAX_PLAYERS) return json({ error: 'voll' }, 409);
    if (!this.room) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      this.room = new Room({ id, mode, map: isMap(map) ? map : MAP_IDS[seed % MAP_IDS.length], fill: 6, botSkill: 0.45, rotate: true, seed, onResult: (r) => this.ctx.waitUntil(this.save(r)) });
    }
    const { 0: client, 1: ws } = new WebSocketPair();
    ws.accept();
    ws.binaryType = 'arraybuffer';
    this.pending++;
    let pid = 0, done = false, count = 0, since = Date.now();
    // Wer sich nach dem Verbinden nicht meldet, belegt keinen Platz
    const hello = setTimeout(() => ws.close(1008, 'join'), 8000);
    const bye = () => {
      if (done) return;
      done = true; clearTimeout(hello);
      if (pid) this.room?.leave(pid); else this.pending--;
      this.afterChange(mode, id);
    };
    ws.addEventListener('message', (e) => {
      if (done) return;
      const now = Date.now();
      if (now - since > 1000) { since = now; count = 0; }
      if (++count > 80) { ws.close(1008, 'flood'); bye(); return; }
      const data = e.data as string | ArrayBuffer;
      if ((typeof data === 'string' ? data.length : data.byteLength) > 512) return;
      if (pid) { this.room?.receive(pid, data); return; }
      if (typeof data !== 'string' || !this.room) return;
      let m: ClientMsg; try { m = JSON.parse(data); } catch { return; }
      if (m?.t !== 'join') return;
      clearTimeout(hello); this.pending--;
      const token = typeof m.token === 'string' && /^[0-9a-f-]{36}$/.test(m.token) ? m.token : null;
      pid = this.room.join(cleanName(m.name), Number(m.primary), token, (d) => { try { ws.send(d); } catch { bye(); } }, null, m.look).id;
      this.afterChange(mode, id);
    });
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  private afterChange(mode: string, id: string) {
    const n = this.room?.humans ?? 0;
    if (n > 0 && !this.timer) {
      this.last = Date.now(); this.debt = 0;
      this.timer = setInterval(() => {
        const now = Date.now(); this.debt = Math.min(this.debt + (now - this.last) / 1000, 0.25); this.last = now;
        while (this.debt >= 1 / SERVER_HZ) { this.debt -= 1 / SERVER_HZ; this.room?.step(); }
        // Lebenszeichen, damit die Raumsuche weiß, dass hier noch gespielt wird
        if (now - this.told > 60000) this.report(mode, id);
      }, 1000 / SERVER_HZ / 2);
    } else if (n === 0) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      if (!this.pending) this.room = null;
    }
    this.report(mode, id);
  }

  private report(mode: string, id: string) {
    const n = this.room?.humans ?? 0; this.told = Date.now();
    this.ctx.waitUntil(this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch(`https://lobby/report?room=${id}&mode=${mode}&n=${n}`).then(() => {}, () => {}));
  }

  private async save(list: MatchResult[]) {
    // Private Räume zählen nicht, sonst wäre die Rangliste leicht zu füllen
    if (!this.env.DB || !this.room?.opt.id.startsWith('OFFEN')) return;
    const q = this.env.DB.prepare(`INSERT INTO players (id, name, kills, deaths, wins, updated) VALUES (?1, ?2, ?3, ?4, ?5, unixepoch())
      ON CONFLICT(id) DO UPDATE SET name = ?2, kills = kills + ?3, deaths = deaths + ?4, wins = wins + ?5, updated = unixepoch()`);
    try {
      const rows = await Promise.all(list.map(async (r) => q.bind(await sha(r.token), r.name, r.kills, r.deaths, r.won ? 1 : 0)));
      await this.env.DB.batch(rows);
    } catch (e) { console.error('Bestenliste', e); }
  }
}

/** Der Schlüssel des Spielers wird nie im Klartext gespeichert. */
async function sha(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Merkt sich, welche offenen Räume noch Platz haben. */
export class LobbyObject implements DurableObject {
  private rooms = new Map<string, { mode: string; n: number; at: number }>();
  /** Cloudflare räumt das Objekt weg, wenn es kurz nichts zu tun hat. Ohne Speicher fänden sich Spieler danach nicht mehr. */
  constructor(private ctx: DurableObjectState, _env: Env) {
    void ctx.blockConcurrencyWhile(async () => { this.rooms = (await ctx.storage.get<typeof this.rooms>('rooms')) ?? this.rooms; });
  }

  async fetch(req: Request): Promise<Response> {
    const u = new URL(req.url), mode = u.searchParams.get('mode')!, now = Date.now();
    if (u.pathname === '/report') {
      const room = u.searchParams.get('room')!, n = Number(u.searchParams.get('n'));
      // Private Räume (kurzer Code) tauchen in der Suche nicht auf
      if (room.startsWith('OFFEN')) { if (n > 0) this.rooms.set(room, { mode, n, at: now }); else this.rooms.delete(room); await this.ctx.storage.put('rooms', this.rooms); }
      return json({ ok: true });
    }
    // Räume melden sich jede Minute; wer länger schweigt, ist weg (zum Beispiel nach einem Update)
    for (const [id, r] of this.rooms) if (now - r.at > (r.n ? 150000 : 60000)) this.rooms.delete(id);
    if (u.pathname === '/count') { const c: Record<string, number> = {}; for (const r of this.rooms.values()) if (r.n) c[r.mode] = (c[r.mode] ?? 0) + r.n; return json(c); }
    let best: string | null = null, bn = -1;
    for (const [id, r] of this.rooms) if (r.mode === mode && r.n < 8 && r.n > bn) { best = id; bn = r.n; }
    if (!best) {
      best = 'OFFEN' + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
      this.rooms.set(best, { mode, n: 0, at: now });
      await this.ctx.storage.put('rooms', this.rooms);
    }
    return json({ room: best });
  }
}
