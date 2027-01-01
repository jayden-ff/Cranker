import { forget, social } from './social';
import { cleanName, json, nowS, random, sha } from './web';

/** Wer gerade anfragt. Der Raum bekommt das vom Worker, nie vom Browser. */
export interface Who { id: string; name: string; player: string; /** Kürzel des Clans */ tag?: string | null }
/** Kennung des Admin-Kontos. Nicht der Name: den könnte sich nach dem Löschen jeder nehmen */
const ADMIN = '38fc22557b72';
export const isAdmin = (id: string) => id === ADMIN;
interface Row extends Who { rev: number; push: string; data: string }

const COOKIE = 'cranker_konto', DAY = 86400, KEEP = 390 * DAY;
/** So groß darf ein Fortschritt höchstens sein. Ein voller liegt weit darunter. */
const MAX_DATA = 50000;
const WRONG = 'Name oder Passwort stimmt nicht.', WAIT = 'Zu viele Versuche. Warte ein paar Minuten.', OUT = 'Du bist nicht mehr angemeldet.';

const token = (req: Request) => new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('Cookie') ?? '')?.[1] ?? null;
/** Skripte auf der Seite kommen an dieses Cookie nicht heran, fremde Seiten schicken es nicht mit */
const cookie = (v: string, age: number) => ({ 'set-cookie': `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
/** Aus dem Browser kommt nie das Passwort, sondern ein daraus gerechneter Schlüssel, siehe client/account.ts */
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v);
export const handleOf = (name: string) => name.normalize('NFKC').toLowerCase();

export async function whoIs(req: Request, db: D1Database | undefined): Promise<Who | null> {
  const t = token(req); if (!t || !db) return null;
  try { return await db.prepare('SELECT a.id, a.name, a.player, c.tag FROM sessions s JOIN accounts a ON a.id = s.account LEFT JOIN clans c ON c.id = a.clan WHERE s.id = ?1').bind(await sha(t)).first<Who>(); }
  catch (e) { console.error('Konto', e); return null; }
}

/** Zählt mit und sagt, ob es zu viel war */
export async function tooMany(db: D1Database, id: string, max: number, seconds: number) {
  const now = nowS(), r = await db.prepare(`INSERT INTO tries (id, n, until) VALUES (?1, 1, ?2)
    ON CONFLICT(id) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n`).bind(id, now + seconds, now).first<{ n: number }>();
  return (r?.n ?? 0) > max;
}

async function open(db: D1Database, account: string) {
  const t = random(32);
  await db.batch([db.prepare('INSERT INTO sessions (id, account, used) VALUES (?1, ?2, ?3)').bind(await sha(t), account, nowS()), db.prepare('DELETE FROM sessions WHERE used < ?1').bind(nowS() - KEEP)]);
  return cookie(t, KEEP);
}

const pack = (v: unknown) => { if (!v || typeof v !== 'object' || Array.isArray(v)) return null; const s = JSON.stringify(v); return s.length <= MAX_DATA ? s : null; };
const view = (r: Row) => ({ me: { id: r.id, name: r.name, admin: isAdmin(r.id) || undefined }, rev: r.rev, push: r.push, data: JSON.parse(r.data) as unknown });
const ROW = 'SELECT id, name, player, rev, push, data FROM accounts WHERE id = ?1';

export type Body = Record<string, unknown>;
async function readBody(req: Request): Promise<Body | null> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_DATA * 2) return null;
  try { const t = await req.text(), b: unknown = t.length > MAX_DATA + 2000 ? null : JSON.parse(t); return b && typeof b === 'object' && !Array.isArray(b) ? (b as Body) : null; } catch { return null; }
}

/** Alles rund ums Konto. null = diese Adresse gehört nicht hierher */
export async function accountApi(req: Request, db: D1Database, path: string): Promise<Response | null> {
  if (path === '/api/me') {
    const w = await whoIs(req, db); if (!w) return json({ me: null });
    const r = await db.prepare(ROW).bind(w.id).first<Row>(); if (!r) return json({ me: null });
    const t = token(req)!, u = await db.prepare('UPDATE sessions SET used = ?1 WHERE id = ?2 AND used < ?3').bind(nowS(), await sha(t), nowS() - DAY).run();
    return json(view(r), 200, u.meta.changes ? cookie(t, KEEP) : {});
  }
  if (!['/api/register', '/api/login', '/api/logout', '/api/progress', '/api/password', '/api/unregister', '/api/social'].includes(path)) return null;
  const b = await readBody(req); if (!b) return json({ error: 'Das hat nicht geklappt.' }, 400);
  const ip = (await sha(`ip ${req.headers.get('CF-Connecting-IP') ?? ''}`)).slice(0, 24);

  if (path === '/api/register') {
    const name = cleanName(b.name), data = pack(b.data);
    if (name.length < 3) return json({ error: 'Der Name braucht mindestens 3 Zeichen.' }, 400);
    if (!isKey(b.key) || !data) return json({ error: 'Das hat nicht geklappt.' }, 400);
    if (await tooMany(db, `neu ${ip}`, 20, DAY)) return json({ error: WAIT }, 429);
    await db.prepare('DELETE FROM tries WHERE until < ?1').bind(nowS()).run();
    const id = random(6), salt = random(16), mine = isUuid(b.token) ? await sha(b.token) : random(32);
    // Teilen sich zwei Leute einen Browser, bekommt der zweite eine eigene Zeile in der Rangliste
    const player = (await db.prepare('SELECT 1 FROM accounts WHERE player = ?1').bind(mine).first()) ? random(32) : mine;
    const r = await db.prepare('INSERT INTO accounts (id, name, handle, salt, pass, player, data, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT DO NOTHING').bind(id, name, handleOf(name), salt, await sha(salt + b.key), player, data, nowS()).run();
    if (!r.meta.changes) return json({ error: 'Den Namen gibt es schon. Nimm einen anderen oder melde dich an.' }, 409);
    return json({ me: { id, name }, rev: 1, push: '', data: JSON.parse(data) }, 200, await open(db, id));
  }
  if (path === '/api/login') {
    const h = handleOf(cleanName(b.name)); if (!h || !isKey(b.key)) return json({ error: WRONG }, 401);
    const pair = `an ${ip} ${h}`;
    if ((await tooMany(db, pair, 10, 900)) || (await tooMany(db, `an ${ip}`, 60, 900)) || (await tooMany(db, `an ${h}`, 100, 900))) return json({ error: WAIT }, 429);
    const a = await db.prepare('SELECT id, salt, pass FROM accounts WHERE handle = ?1').bind(h).first<{ id: string; salt: string; pass: string }>();
    if (!a || (await sha(a.salt + b.key)) !== a.pass) return json({ error: WRONG }, 401);
    await db.prepare('DELETE FROM tries WHERE id = ?1').bind(pair).run();
    return json(view((await db.prepare(ROW).bind(a.id).first<Row>())!), 200, await open(db, a.id));
  }
  if (path === '/api/logout') {
    const t = token(req); if (t) await db.prepare('DELETE FROM sessions WHERE id = ?1').bind(await sha(t)).run();
    return json({ ok: true }, 200, cookie('', 0));
  }

  const w = await whoIs(req, db);
  // for: in einem anderen Tab kann sich inzwischen jemand anderes angemeldet haben
  if (!w || (b.for !== undefined && b.for !== w.id)) return json({ error: OUT }, 401);
  if (path === '/api/social') return social(db, w, b);
  if (path === '/api/progress') {
    const data = pack(b.data); if (!data || !Number.isInteger(b.rev) || !isUuid(b.push)) return json({ error: 'Das hat nicht geklappt.' }, 400);
    const r = await db.prepare('UPDATE accounts SET data = ?1, push = ?2, rev = rev + 1 WHERE id = ?3 AND rev = ?4').bind(data, b.push, w.id, b.rev).run();
    if (r.meta.changes) return json({ rev: (b.rev as number) + 1 });
    // Ein anderes Gerät war schneller: der Browser rechnet beides zusammen und versucht es noch einmal
    const row = await db.prepare(ROW).bind(w.id).first<Row>(); return row ? json(view(row), 409) : json({ error: OUT }, 401);
  }
  if (path === '/api/password') {
    if (!isKey(b.key)) return json({ error: 'Das hat nicht geklappt.' }, 400);
    const salt = random(16);
    await db.batch([db.prepare('UPDATE accounts SET salt = ?1, pass = ?2 WHERE id = ?3').bind(salt, await sha(salt + b.key), w.id), db.prepare('DELETE FROM sessions WHERE account = ?1 AND id <> ?2').bind(w.id, await sha(token(req)!))]);
    return json({ ok: true });
  }
  // Konto löschen: danach ist nichts mehr davon da
  if (await tooMany(db, `weg ${w.id}`, 10, 900)) return json({ error: WAIT }, 429);
  const a = await db.prepare('SELECT salt, pass FROM accounts WHERE id = ?1').bind(w.id).first<{ salt: string; pass: string }>();
  if (!a || !isKey(b.key) || (await sha(a.salt + b.key)) !== a.pass) return json({ error: 'Das Passwort stimmt nicht.' }, 403);
  await forget(db, w.id); await db.batch(['DELETE FROM sessions WHERE account = ?1', 'DELETE FROM players WHERE id = (SELECT player FROM accounts WHERE id = ?1)', 'DELETE FROM accounts WHERE id = ?1'].map((s) => db.prepare(s).bind(w.id)));
  return json({ ok: true }, 200, cookie('', 0));
}
