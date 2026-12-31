import { isMode } from '../shared/modes';
import { cleanTag, type Asker, type Pal, type SocialDo, type SocialState } from '../shared/social';
import { handleOf, tooMany, type Body, type Who } from './accounts';
import { cleanName, json, nowS, random } from './web';

/** Der Browser meldet sich jede Minute; wer länger schweigt, ist weg */
const AWAY = 150, MAX_PALS = 100, MAX_CLAN = 40;
const id12 = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{12}$/.test(v) ? v : null);

interface Line { id: string; name: string; tag: string | null; seen: number; place: string }
const COLS = 'a.id, a.name, c.tag, a.seen, a.place FROM accounts a LEFT JOIN clans c ON c.id = a.clan';
function pal(l: Line): Pal {
  const now = nowS(), on = now - l.seen < AWAY; let p: { room?: string; mode?: string } = {}; try { p = on && l.place ? JSON.parse(l.place) : {}; } catch { /* egal */ }
  return { id: l.id, name: l.name, tag: l.tag ?? '', on, ago: l.seen ? Math.floor((now - l.seen) / 60) : -1, room: p.room ?? '', mode: isMode(p.mode) ? p.mode : '' };
}
const asker = ({ id, name, tag }: Line): Asker => ({ id, name, tag: tag ?? '' });

async function state(db: D1Database, me: string): Promise<SocialState> {
  const clan = await db.prepare('SELECT c.id, c.tag, c.owner FROM accounts a JOIN clans c ON c.id = a.clan WHERE a.id = ?1').bind(me).first<{ id: string; tag: string; owner: string }>();
  const q = (sql: string, v: string) => db.prepare(sql).bind(v).all<Line & { ok: number; mine: number }>().then((r) => r.results);
  const [mine, theirs, members, invites, asked] = await Promise.all([
    q(`SELECT f.ok, 1 AS mine, ${COLS} JOIN friends f ON f.b = a.id WHERE f.a = ?1`, me), q(`SELECT f.ok, 0 AS mine, ${COLS} JOIN friends f ON f.a = a.id WHERE f.b = ?1`, me),
    clan ? q(`SELECT ${COLS} WHERE a.clan = ?1 ORDER BY a.name`, clan.id) : [], q('SELECT c.id, c.tag FROM clan_invites i JOIN clans c ON c.id = i.clan WHERE i.account = ?1', me),
    clan ? q('SELECT account AS id FROM clan_invites WHERE clan = ?1', clan.id) : [],
  ]);
  const all = [...mine, ...theirs].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return {
    friends: all.filter((l) => l.ok).map(pal).sort((a, b) => Number(b.on) - Number(a.on)), asks: all.filter((l) => !l.ok && !l.mine).map(asker), sent: all.filter((l) => !l.ok && l.mine).map(asker),
    clan: clan ? { ...clan, members: members.map(pal).sort((a, b) => Number(b.on) - Number(a.on)), asked: asked.map((l) => l.id) } : null, invites: invites.map((l) => ({ id: l.id, tag: l.tag ?? '' })),
  };
}

/** Verlässt den Clan. Geht der Gründer, übernimmt ein anderer; geht der Letzte, gibt es ihn nicht mehr. */
export async function leaveClan(db: D1Database, me: string) {
  const c = await db.prepare('SELECT c.id, c.owner FROM accounts a JOIN clans c ON c.id = a.clan WHERE a.id = ?1').bind(me).first<{ id: string; owner: string }>(); if (!c) return;
  await db.prepare('UPDATE accounts SET clan = NULL WHERE id = ?1').bind(me).run();
  const heir = await db.prepare('SELECT id FROM accounts WHERE clan = ?1 ORDER BY created LIMIT 1').bind(c.id).first<{ id: string }>();
  if (!heir) await db.batch([db.prepare('DELETE FROM clan_invites WHERE clan = ?1').bind(c.id), db.prepare('DELETE FROM clans WHERE id = ?1').bind(c.id)]);
  else if (c.owner === me) await db.prepare('UPDATE clans SET owner = ?1 WHERE id = ?2').bind(heir.id, c.id).run();
}

/** Führt etwas aus. Rückgabe: Fehlertext oder '' */
async function act(db: D1Database, w: Who, what: SocialDo, b: Body): Promise<string> {
  const id = id12(b.id), count = async (sql: string, v: string) => (await db.prepare(sql).bind(v).first<{ n: number }>())?.n ?? 0;
  if (what === 'add') {
    if (await tooMany(db, `freund ${w.id}`, 40, 3600)) return 'Das waren viele Anfragen. Mach in einer Stunde weiter.';
    const o = id ? await db.prepare('SELECT id FROM accounts WHERE id = ?1').bind(id).first<{ id: string }>() : await db.prepare('SELECT id FROM accounts WHERE handle = ?1').bind(handleOf(cleanName(b.name))).first<{ id: string }>();
    if (!o) return 'Ein Konto mit diesem Namen gibt es nicht. Dein Freund muss sich erst eins anlegen.';
    if (o.id === w.id) return 'Das bist du selbst.';
    if (await count('SELECT count(*) n FROM friends WHERE a = ?1 OR b = ?1', w.id) >= MAX_PALS) return `Mehr als ${MAX_PALS} Freunde passen nicht in die Liste.`;
    // Hat der andere schon gefragt, seid ihr damit befreundet
    const r = await db.prepare('UPDATE friends SET ok = 1 WHERE a = ?1 AND b = ?2').bind(o.id, w.id).run();
    if (!r.meta.changes) await db.prepare('INSERT INTO friends (a, b) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(w.id, o.id).run();
    return '';
  }
  if (what === 'accept') { if (id) await db.prepare('UPDATE friends SET ok = 1 WHERE a = ?1 AND b = ?2').bind(id, w.id).run(); return ''; }
  if (what === 'remove') { if (id) await db.prepare('DELETE FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(id, w.id).run(); return ''; }

  const mine = await db.prepare('SELECT c.id, c.owner FROM accounts a JOIN clans c ON c.id = a.clan WHERE a.id = ?1').bind(w.id).first<{ id: string; owner: string }>();
  if (what === 'clan-new') {
    const tag = cleanTag(b.tag); if (mine) return 'Du bist schon in einem Clan.'; if (tag.length < 2 || tag.length > 4) return 'Das Kürzel braucht 2 bis 4 Buchstaben oder Zahlen.';
    if (await tooMany(db, `clan ${w.id}`, 10, 3600)) return 'Das waren viele Clans. Mach in einer Stunde weiter.';
    const c = random(6), r = await db.prepare('INSERT INTO clans (id, tag, handle, owner) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(c, tag, tag.toLowerCase(), w.id).run();
    if (!r.meta.changes) return 'Das Kürzel ist schon vergeben.';
    await db.prepare('UPDATE accounts SET clan = ?1 WHERE id = ?2').bind(c, w.id).run(); return '';
  }
  if (what === 'clan-invite') {
    if (!mine || !id) return 'Du bist in keinem Clan.';
    // Nur Freunde, damit niemand Fremde mit Einladungen nervt
    if (!(await db.prepare('SELECT 1 FROM friends WHERE ok = 1 AND ((a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1))').bind(w.id, id).first())) return 'Einladen kannst du nur Freunde.';
    await db.prepare('INSERT INTO clan_invites (account, clan) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(id, mine.id).run(); return '';
  }
  if (what === 'clan-join') {
    if (!id || !(await db.prepare('SELECT 1 FROM clan_invites i JOIN clans c ON c.id = i.clan WHERE i.account = ?1 AND i.clan = ?2').bind(w.id, id).first())) return 'Diese Einladung gilt nicht mehr.';
    if (mine?.id === id) return ''; if (await count('SELECT count(*) n FROM accounts WHERE clan = ?1', id) >= MAX_CLAN) return 'Der Clan ist voll.';
    if (mine) await leaveClan(db, w.id);
    await db.batch([db.prepare('UPDATE accounts SET clan = ?1 WHERE id = ?2').bind(id, w.id), db.prepare('DELETE FROM clan_invites WHERE account = ?1 AND clan = ?2').bind(w.id, id)]); return '';
  }
  if (what === 'clan-decline') { if (id) await db.prepare('DELETE FROM clan_invites WHERE account = ?1 AND clan = ?2').bind(w.id, id).run(); return ''; }
  if (what === 'clan-leave') { await leaveClan(db, w.id); return ''; }
  if (what === 'clan-kick') {
    if (!mine || mine.owner !== w.id) return 'Das kann nur, wer den Clan führt.';
    if (id && id !== w.id) await db.batch([db.prepare('UPDATE accounts SET clan = NULL WHERE id = ?1 AND clan = ?2').bind(id, mine.id), db.prepare('DELETE FROM clan_invites WHERE account = ?1 AND clan = ?2').bind(id, mine.id)]); return '';
  }
  return 'Das hat nicht geklappt.';
}

/** Lebenszeichen, Freundesliste und alles, was man damit tun kann */
export async function social(db: D1Database, w: Who, b: Body): Promise<Response> {
  if (b.off === true) { await db.prepare("UPDATE accounts SET seen = ?1, place = '' WHERE id = ?2").bind(nowS() - AWAY, w.id).run(); return json({ ok: true }); }
  if (typeof b.do === 'string') { const error = await act(db, w, b.do as SocialDo, b); if (error) return json({ error }, 400); }
  else {
    const room = typeof b.room === 'string' && /^[A-Z0-9]{4,12}$/.test(b.room) ? b.room : '', mode = isMode(b.mode) ? b.mode : '';
    await db.prepare('UPDATE accounts SET seen = ?1, place = ?2 WHERE id = ?3').bind(nowS(), JSON.stringify({ room, mode }), w.id).run();
  }
  return json(await state(db, w.id));
}

/** Vor dem Löschen eines Kontos: überall austragen */
export async function forget(db: D1Database, me: string) {
  await leaveClan(db, me);
  await db.batch([db.prepare('DELETE FROM friends WHERE a = ?1 OR b = ?1').bind(me), db.prepare('DELETE FROM clan_invites WHERE account = ?1').bind(me)]);
}
