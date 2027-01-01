import { SERVER_HZ } from '../shared/constants';
import { isMap, MAP_IDS } from '../shared/maps';
import { isMode, isSolo } from '../shared/modes';
import { Packer } from '../shared/delta';
import type { ClientMsg } from '../shared/protocol';
import { isClip } from '../shared/replay';
import type { Saved } from '../shared/lobby';
import { Room, type MatchResult } from '../shared/room';
import { tagged, untagged } from '../shared/social';
import { accountApi, isAdmin, whoIs, type Who } from './accounts';
import { saveStats } from './stats';
import { cleanName, json, sha } from './web';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  /** Bestenliste. Ohne D1 läuft das Spiel trotzdem, nur eben ohne Liste. */
  DB?: D1Database;
}

const MAX_PLAYERS = 10;
const ROOM_ID = /^[A-Z0-9]{4,12}$/;
/** Trägt das geprüfte Konto vom Worker zum Raum */
const WHO = 'x-cranker-konto';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return json({ ok: true });
    if (url.pathname === '/api/join') {
      const mode = url.searchParams.get('mode');
      if (!isMode(mode) || isSolo(mode)) return json({ error: 'mode' }, 400);
      return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(`https://lobby/find?mode=${mode}&from=${req.cf?.continent ?? ''}`);
    }
    if (url.pathname === '/api/online') return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch('https://lobby/count');
    if (url.pathname === '/api/leaderboard') {
      if (!env.DB) return json([]);
      const r = await env.DB.prepare('SELECT p.name, p.kills, p.deaths, p.wins, c.tag FROM players p LEFT JOIN accounts a ON a.player = p.id LEFT JOIN clans c ON c.id = a.clan ORDER BY p.kills DESC LIMIT 20').all<{ name: string; tag: string | null }>();
      return json(r.results.map(({ tag, ...p }) => ({ ...p, name: tagged(tag, p.name) })));
    }
    if (url.pathname === '/api/room') {
      const room = url.searchParams.get('room') ?? '';
      return ROOM_ID.test(room) ? env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req) : json({ error: 'room' }, 400);
    }
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
      // Nur von der eigenen Seite aus verbinden
      const origin = req.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);
      const room = url.searchParams.get('room') ?? '';
      if (!ROOM_ID.test(room)) return json({ error: 'room' }, 400);
      const to = new Request(req), who = await whoIs(req, env.DB); to.headers.delete(WHO); if (who) to.headers.set(WHO, encodeURIComponent(JSON.stringify(who)));
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(to);
    }
    if (url.pathname.startsWith('/api/')) {
      // Ändern darf nur die eigene Seite
      const origin = req.headers.get('Origin');
      if (url.pathname !== '/api/me' && (req.method !== 'POST' || !origin || new URL(origin).host !== url.host)) return json({ error: 'not found' }, 404);
      if (!env.DB) return json({ error: 'Konten gibt es hier nicht.' }, 503);
      try { return (await accountApi(req, env.DB, url.pathname)) ?? json({ error: 'not found' }, 404); } catch (e) { console.error('Konto', e); return json({ error: 'Der Server hat gerade ein Problem. Versuch es gleich noch mal.' }, 503); }
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

/** Schließ-Codes, bei denen der Browser nicht von selbst neu verbindet */
const GONE = { full: 4003, moved: 4001, idle: 4002 };
/** So lange lässt sich eine unterbrochene Runde fortsetzen */
const RESUME_MS = 180000;
/** Wer so viele Sekunden nichts tut, macht Platz. Das spart auch Kontingent, wenn jemand den Tab vergisst. */
const IDLE_S = 600;
const KEEP_MS = 7 * 86400000;
/** Normalerweise hält Cloudflare alles zurück, was ein Objekt verschickt, bis ein Speichervorgang bestätigt ist. Der Raum speichert alle 5 Sekunden, das wäre jedes Mal ein Ruckler für alle. */
const UNGATED = { allowUnconfirmed: true };

interface Link { ws: WebSocket; pid: number; seat: string; heard: number; bye: () => void }

/** Ein Objekt pro Spielraum. Rechnet nur, solange jemand drin ist. */
export class RoomObject implements DurableObject {
  private room: Room | null = null; private saved: (Saved & { at: number }) | null = null; private links = new Set<Link>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private last = 0; private debt = 0; private told = 0; private kept = 0;

  /** Nach einem Update oder einer Pause ist der Arbeitsspeicher leer, der Raum soll trotzdem weitergehen */
  constructor(private ctx: DurableObjectState, private env: Env) {
    void ctx.blockConcurrencyWhile(async () => { this.saved = (await ctx.storage.get<Saved & { at: number }>('raum')) ?? null; });
  }

  private open(url: URL): Room {
    if (this.room) return this.room;
    const id = url.searchParams.get('room')!, s = this.saved, old = s && isMode(s.mode) && isMap(s.map) ? s : null, seed = crypto.getRandomValues(new Uint32Array(1))[0], open = id.startsWith('OFFEN');
    const m = url.searchParams.get('mode'), map = url.searchParams.get('map'), num = (k: string, std: number, lo: number, hi: number) => { const v = url.searchParams.get(k), n = Number(v); return v && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : std; };
    this.room = new Room({
      id, open, mode: old?.mode ?? (isMode(m) && !isSolo(m) ? m : 'ffa'), map: old?.map ?? (isMap(map) ? map : MAP_IDS[seed % MAP_IDS.length]),
      fill: open ? 6 : old?.fill ?? Math.round(num('fill', 6, 1, 12)), botSkill: open ? 0.3 : old?.skill ?? num('skill', 0.3, 0, 1),
      rotate: true, seed, onResult: (r) => this.ctx.waitUntil(this.save(r)),
      onReport: (r) => { if (this.env.DB) this.ctx.waitUntil(saveStats(this.env.DB, r).catch((e) => console.error('Spielzahlen', e))); },
    }, old ?? undefined, !!old && Date.now() - old.at < RESUME_MS);
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + KEEP_MS));
    return this.room;
  }
  private keep() { if (!this.room) return; this.kept = Date.now(); this.saved = { ...this.room.lobby.save(), at: this.kept }; this.ctx.waitUntil(this.ctx.storage.put('raum', this.saved, UNGATED)); }
  /** Räume, die eine Woche keiner mehr braucht, verschwinden ganz */
  async alarm() { if (this.room) await this.ctx.storage.setAlarm(Date.now() + KEEP_MS); else { this.saved = null; await this.ctx.storage.deleteAll(); } }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), id = url.searchParams.get('room')!;
    if (url.pathname === '/api/room') {
      const r = this.room, names = r ? [...r.players.values()].filter((p) => !p.bot && !p.mob).map((p) => p.name) : [];
      return json({ names, mode: r?.opt.mode ?? this.saved?.mode ?? null, map: r?.map.id ?? this.saved?.map ?? null, full: names.length >= MAX_PLAYERS });
    }
    const sent = req.headers.get(WHO), who = sent ? (JSON.parse(decodeURIComponent(sent)) as Who) : null;
    const { 0: client, 1: ws } = new WebSocketPair();
    ws.accept();
    ws.binaryType = 'arraybuffer';
    let done = false, count = 0, since = Date.now();
    const link: Link = { ws, pid: 0, seat: '', heard: Date.now(), bye: () => {
      if (done) return;
      done = true; clearTimeout(hello); this.links.delete(link);
      if (link.pid) { this.room?.leave(link.pid); this.afterChange(id); }
    } };
    // Wer sich nach dem Verbinden nicht meldet, belegt keinen Platz
    const hello = setTimeout(() => { ws.close(1008, 'join'); link.bye(); }, 8000);
    ws.addEventListener('message', (e) => {
      if (done) return;
      const now = link.heard = Date.now();
      if (now - since > 1000) { since = now; count = 0; }
      if (++count > 80) { ws.close(1008, 'flood'); link.bye(); return; }
      const data = e.data as string | ArrayBuffer;
      if ((typeof data === 'string' ? data.length : data.byteLength) > 2048) return;
      if (link.pid) { this.room?.receive(link.pid, data); return; }
      if (typeof data !== 'string') return;
      let m: ClientMsg; try { m = JSON.parse(data); } catch { return; }
      if (m?.t !== 'join') return;
      // Mit Konto zählen Name und Punkte für das Konto, egal was der Browser schickt. Das @ kann kein Browser schicken
      const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v : null), token = who ? `@${who.player}` : uuid(m.token); link.seat = uuid(m.seat) ?? '';
      // Derselbe Tab noch einmal: die alte Verbindung hängt nur noch, die neue übernimmt ihren Platz
      if (link.seat) for (const l of [...this.links]) if (l !== link && l.seat === link.seat) { l.ws.close(GONE.moved, 'moved'); l.bye(); }
      const room = this.open(url);
      if (room.humans >= MAX_PLAYERS) { ws.close(GONE.full, 'full'); link.bye(); return; }
      clearTimeout(hello); this.links.add(link);
      const pack = new Packer();
      const p = room.join(this.unique(who ? tagged(who.tag, who.name) : cleanName(m.name) || 'Spieler'), Number(m.primary), token, (d) => { try { ws.send(typeof d === 'string' || isClip(d) ? d : pack.pack(d)); } catch { link.bye(); } }, null, m.look, link.seat, m.kits); p.acc = who?.id; if (who && isAdmin(who.id)) room.allow(p); link.pid = p.id;
      this.afterChange(id);
    });
    ws.addEventListener('close', link.bye); ws.addEventListener('error', link.bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Zwei Spieler mit demselben Namen kann niemand auseinanderhalten */
  private unique(name: string) { const used = new Set([...(this.room?.players.values() ?? [])].map((p) => p.name)); let n = name; for (let i = 2; used.has(n); i++) n = `${name} ${i}`; return n; }

  private afterChange(id: string) {
    const n = this.room?.humans ?? 0;
    if (n > 0 && !this.timer) {
      this.last = Date.now(); this.debt = 0;
      // Jeder Schritt bestellt den nächsten genau auf seinen Zeitpunkt. Ein fester Takt läge mal früh, mal spät, und jeder müsste mehr puffern
      const beat = () => {
        const now = Date.now(); this.debt = Math.min(this.debt + (now - this.last) / 1000, 0.25); this.last = now;
        while (this.debt >= 1 / SERVER_HZ) { this.debt -= 1 / SERVER_HZ; this.room?.step(); }
        if (now - this.kept > 5000) { this.keep(); this.sweep(now); }
        // Lebenszeichen, damit die Raumsuche weiß, dass hier noch gespielt wird
        if (now - this.told > 60000) this.report(id);
        if (this.timer) this.timer = setTimeout(beat, Math.max(1, Math.ceil((1 / SERVER_HZ - this.debt) * 1000)));
      };
      this.timer = setTimeout(beat, 1000 / SERVER_HZ);
    } else if (n === 0) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      if (this.room) { this.keep(); this.room.report(); this.room = null; }
    }
    this.report(id);
  }
  /** Verbindungen aufräumen, die tot sind oder an denen niemand mehr sitzt */
  private sweep(now: number) {
    for (const l of [...this.links]) {
      const quiet = this.room?.players.get(l.pid)?.quiet ?? 0;
      if (quiet > IDLE_S) { l.ws.close(GONE.idle, 'idle'); l.bye(); } else if (now - l.heard > 100000) { l.ws.close(1001, 'timeout'); l.bye(); }
    }
  }

  private report(id: string) {
    if (!id.startsWith('OFFEN')) return;
    const n = this.room?.humans ?? 0, mode = this.room?.opt.mode ?? this.saved?.mode; this.told = Date.now();
    this.ctx.waitUntil(this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch(`https://lobby/report?room=${id}&mode=${mode}&n=${n}`).then(() => {}, () => {}));
  }

  private async save(list: MatchResult[]) {
    // Private Räume zählen nicht, sonst wäre die Rangliste leicht zu füllen
    if (!this.env.DB || !this.room?.opt.id.startsWith('OFFEN')) return;
    const q = this.env.DB.prepare(`INSERT INTO players (id, name, kills, deaths, wins, updated) VALUES (?1, ?2, ?3, ?4, ?5, unixepoch())
      ON CONFLICT(id) DO UPDATE SET name = ?2, kills = kills + ?3, deaths = deaths + ?4, wins = wins + ?5, updated = unixepoch()`);
    try {
      const rows = await Promise.all(list.map(async (r) => q.bind(r.token.startsWith('@') ? r.token.slice(1) : await sha(r.token), untagged(r.name), r.kills, r.deaths, r.won ? 1 : 0)));
      await this.env.DB.batch(rows);
    } catch (e) { console.error('Bestenliste', e); }
  }
}

/** Merkt sich, welche offenen Räume noch Platz haben. */
export class LobbyObject implements DurableObject {
  private rooms = new Map<string, { mode: string; n: number; at: number; /** Kontinent dessen, der ihn geöffnet hat: dort steht der Server */ from?: string }>();
  /** Cloudflare räumt das Objekt weg, wenn es kurz nichts zu tun hat. Ohne Speicher fänden sich Spieler danach nicht mehr. */
  constructor(private ctx: DurableObjectState, _env: Env) {
    void ctx.blockConcurrencyWhile(async () => { this.rooms = (await ctx.storage.get<typeof this.rooms>('rooms')) ?? this.rooms; });
  }

  async fetch(req: Request): Promise<Response> {
    const u = new URL(req.url), mode = u.searchParams.get('mode')!, now = Date.now();
    if (u.pathname === '/report') {
      const room = u.searchParams.get('room')!, n = Number(u.searchParams.get('n'));
      // Private Räume (kurzer Code) tauchen in der Suche nicht auf
      if (room.startsWith('OFFEN')) { if (n > 0) this.rooms.set(room, { mode, n, at: now, from: this.rooms.get(room)?.from }); else this.rooms.delete(room); await this.ctx.storage.put('rooms', this.rooms); }
      return json({ ok: true });
    }
    // Räume melden sich jede Minute; wer länger schweigt, ist weg (zum Beispiel nach einem Update)
    for (const [id, r] of this.rooms) if (now - r.at > (r.n ? 150000 : 60000)) this.rooms.delete(id);
    if (u.pathname === '/count') { const c: Record<string, number> = {}; for (const r of this.rooms.values()) if (r.n) c[r.mode] = (c[r.mode] ?? 0) + r.n; return json(c); }
    // Erst Räume in der Nähe, dort ist der Ping gut. Weiter weg nur, wenn da wenigstens jemand spielt
    const from = u.searchParams.get('from') ?? '', rank = (r: { n: number; from?: string }) => r.n + (!from || !r.from || r.from === from ? 100 : r.n ? 0 : -100);
    let best: string | null = null, bn = -1;
    for (const [id, r] of this.rooms) if (r.mode === mode && r.n < 8 && rank(r) > bn) { best = id; bn = rank(r); }
    if (!best) {
      best = 'OFFEN' + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
      this.rooms.set(best, { mode, n: 0, at: now, from });
      await this.ctx.storage.put('rooms', this.rooms);
    }
    return json({ room: best });
  }
}
