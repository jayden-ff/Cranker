import { beforeEach, expect, it } from 'vitest';
import { accountApi, whoIs } from '../src/server/accounts';
import { tagged, untagged, type SocialState } from '../src/shared/social';
import { d1 } from './d1';

let db = d1(); beforeEach(() => { db = d1(); });
async function user(name: string) {
  let cookie = ''; const req = (path: string, body: object) => new Request(`https://x${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Cookie: cookie } });
  const r = (await accountApi(req('/api/register', { name, key: 'a'.repeat(64), data: {} }), db as never, '/api/register'))!; cookie = r.headers.get('set-cookie')!.split(';')[0]; const id = ((await r.json()) as { me: { id: string } }).me.id;
  const post = async (path: string, body: object) => { const a = (await accountApi(req(path, body), db as never, path))!; return (await a.json()) as SocialState & { error?: string }; };
  return { id, go: (body: object = {}) => post('/api/social', body), post, who: () => whoIs(req('/x', {}), db as never) };
}

it('Freunde sehen sich erst nach dem Annehmen, samt Raum', async () => {
  const a = await user('Anna'), b = await user('Ben'), c = await user('Cem');
  await a.go({ room: 'ABCDE', mode: 'ffa' }); expect((await a.go({ do: 'add', name: 'niemand' })).error).toMatch(/gibt es nicht/); expect((await a.go({ do: 'add', name: 'anna' })).error).toMatch(/selbst/);
  expect((await a.go({ do: 'add', name: 'BEN' })).sent).toHaveLength(1); let s = await b.go(); expect(s.asks).toEqual([{ id: a.id, name: 'Anna', tag: '' }]); expect(s.friends).toEqual([]); expect(JSON.stringify(s)).not.toContain('ABCDE');
  s = await b.go({ do: 'accept', id: a.id }); expect(s.friends[0]).toMatchObject({ name: 'Anna', on: true, room: 'ABCDE', mode: 'ffa' }); expect((await a.go()).friends).toHaveLength(1);
  // Beide fragen gleichzeitig: gleich befreundet
  await a.go({ do: 'add', name: 'Cem' }); expect((await c.go({ do: 'add', id: a.id })).friends).toHaveLength(1);
  await a.go({ off: true }); s = await b.go(); expect(s.friends[0]).toMatchObject({ on: false, room: '', mode: '' });
  expect((await b.go({ do: 'remove', id: a.id })).friends).toHaveLength(0); expect((await a.go()).friends.map((p) => p.name)).toEqual(['Cem']);
  // Annehmen, was nie gefragt wurde, geht nicht
  expect((await b.go({ do: 'accept', id: c.id })).friends).toHaveLength(0);
});

it('Clan: gründen, einladen, Kürzel im Namen, übergeben, auflösen', async () => {
  const a = await user('Anna'), b = await user('Ben'), c = await user('Cem'); for (const u of [b, c]) { await a.go({ do: 'add', id: u.id }); await u.go({ do: 'accept', id: a.id }); }
  expect((await a.go({ do: 'clan-new', tag: 'x' })).error).toBeTruthy(); const id = (await a.go({ do: 'clan-new', tag: '[AB]' })).clan!.id; expect((await b.go({ do: 'clan-new', tag: 'ab' })).error).toMatch(/vergeben/);
  expect((await b.go({ do: 'clan-join', id })).error).toMatch(/gilt nicht/); await a.go({ do: 'clan-invite', id: b.id }); await a.go({ do: 'clan-invite', id: c.id });
  expect((await b.go()).invites).toEqual([{ id, tag: 'AB' }]); expect((await b.go({ do: 'clan-join', id })).clan!.members).toHaveLength(2); await c.go({ do: 'clan-join', id }); expect((await b.who())!.tag).toBe('AB');
  expect((await b.go({ do: 'clan-kick', id: c.id })).error).toBeTruthy(); expect((await a.go({ do: 'clan-kick', id: c.id })).clan!.members).toHaveLength(2);
  expect((await a.go({ do: 'clan-leave' })).clan).toBeNull(); expect((await b.go()).clan!.owner).toBe(b.id);
  // Konto weg: Freunde, Einladungen und der leere Clan auch
  await b.post('/api/unregister', { key: 'a'.repeat(64) }); expect((await a.go()).friends.map((p) => p.name)).toEqual(['Cem']); expect(db.raw.prepare('SELECT count(*) n FROM clans').get().n).toBe(0);
});

it('Kürzel lässt sich wieder vom Namen trennen', () => { expect(untagged(tagged('AB', 'Anna 2'))).toBe('Anna 2'); expect(untagged(tagged('', 'Anna'))).toBe('Anna'); });
