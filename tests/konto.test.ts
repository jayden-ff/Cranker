import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Account } from '../src/client/account';
import { blank, GUEST, merge, Profile } from '../src/client/profile';
import { accountApi, isAdmin } from '../src/server/accounts';
import { d1 } from './d1';

let db = d1(), online = true, loseAnswer = false;
/** Ein Browser mit eigenem Speicher und eigenem Cookie. Alle reden mit demselben Server. */
class Browser {
  store = new Map<string, string>(); cookie = '';
  use() {
    vi.stubGlobal('window', globalThis); vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('localStorage', { getItem: (k: string) => this.store.get(k) ?? null, setItem: (k: string, v: string) => this.store.set(k, v), removeItem: (k: string) => this.store.delete(k) });
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
      if (!online) throw new Error('offline');
      const r = (await accountApi(new Request(`https://x${path}`, { method: init.method, body: init.body, headers: { Cookie: this.cookie } }), db as never, path))!, c = r.headers.get('set-cookie');
      if (c) this.cookie = c.split(';')[0]; if (loseAnswer) { loseAnswer = false; throw new Error('weg'); } return r;
    });
  }
  open() { this.use(); const me = new Profile(), acc = new Account(me); return { me, acc }; }
}
const guest = (b: Browser, d: object) => b.store.set(GUEST, JSON.stringify({ ...blank(), ...d }));
beforeEach(() => { db = d1(); online = true; loseAnswer = false; });
const PW = 'ganz geheim 1', TOKEN = '00000000-0000-4000-8000-000000000001';

describe('Fortschritt zusammenrechnen', () => {
  it('addiert Gezähltes, vereint Gefundenes und behält eigene Auswahl', () => {
    const base = { ...blank(), xp: 1000, kills: 10, look: 1, guns: { 0: [10, 2] as [number, number] } };
    const a = { ...structuredClone(base), xp: 1300, kills: 14, streak: 7, ducks: { hafen: 1 }, guns: { 0: [14, 3] as [number, number] } }, b = { ...structuredClone(base), xp: 1100, kills: 11, streak: 3, look: 2, ducks: { hafen: 6 }, guns: { 0: [11, 2] as [number, number], 3: [5, 0] as [number, number] } };
    const m = merge(base, a, b); expect(m).toMatchObject({ xp: 1400, kills: 15, streak: 7, look: 2, ducks: { hafen: 7 }, guns: { 0: [15, 3], 3: [5, 0] } });
    expect(merge(base, base, b)).toEqual(b); expect(merge(b, b, b)).toEqual(b);
  });
});

describe('Konto', () => {
  it('der Name allein macht keinen Admin', async () => {
    const r = await accountApi(new Request('https://x/api/register', { method: 'POST', body: JSON.stringify({ name: 'admin', key: 'a'.repeat(64), data: {} }) }), db as never, '/api/register'), b = (await r!.json()) as { me: { id: string; admin?: boolean } };
    expect(b.me.id).toBeTruthy(); expect(isAdmin(b.me.id)).toBe(false); expect(b.me.admin).toBeUndefined();
  });
  it('nimmt den alten Fortschritt mit und zeigt ihn auf einem zweiten Gerät', async () => {
    const pc = new Browser(); guest(pc, { xp: 5000, kills: 321, wins: 3 }); const a = pc.open(); expect(a.me.d.xp).toBe(5000);
    expect(await a.acc.register('Jayden', PW, TOKEN)).toBe(''); expect(a.me.d).toMatchObject({ xp: 5000, kills: 321 }); expect(a.acc.saved).toBe(true);
    expect(pc.store.has(GUEST)).toBe(false); expect(JSON.parse(pc.store.get('cranker.profil.alt')!).xp).toBe(5000);
    const phone = new Browser(), b = phone.open(); expect(await b.acc.login('JAYDEN', 'falsch falsch')).toMatch(/stimmt nicht/); expect(await b.acc.login('JAYDEN', PW)).toBe(''); expect(b.me.d.xp).toBe(5000);
    // Beide spielen gleichzeitig weiter: nichts geht verloren, nichts zählt doppelt
    b.me.add(100); b.me.save(); expect(await b.acc.push()).toBe(true); pc.use(); a.me.add(30); a.me.save(); expect(await a.acc.push()).toBe(true); expect(a.me.d.xp).toBe(5130);
    phone.use(); const c = phone.open(); expect(c.me.d.xp).toBe(5100); await c.acc.start(); expect(c.me.d.xp).toBe(5130);
    expect(JSON.stringify(db.raw.prepare('SELECT * FROM accounts').all())).not.toContain(PW);
  });
  it('zählt nicht doppelt, wenn nur die Antwort verloren geht, und holt Offline-Runden nach', async () => {
    const pc = new Browser(), a = pc.open(); await a.acc.register('Kim', PW, TOKEN);
    a.me.add(50); loseAnswer = true; expect(await a.acc.push()).toBe(false); a.me.add(5); expect(await a.acc.push()).toBe(true); expect(a.me.d.xp).toBe(55);
    online = false; a.me.add(10); a.me.save(); expect(await a.acc.push()).toBe(false); expect(await a.acc.logout()).not.toBe(''); expect(a.acc.me).not.toBeNull();
    online = true; const b = pc.open(); await b.acc.start(); await b.acc.push(); expect(b.me.d.xp).toBe(65); expect(b.acc.saved).toBe(true);
  });
  it('mischt zwei Leute an einem Browser nicht', async () => {
    const pc = new Browser(), a = pc.open(); await a.acc.register('Eins', PW, TOKEN); a.me.add(500); a.me.save(); expect(await a.acc.logout()).toBe(''); expect(a.me.d.xp).toBe(0);
    a.me.add(40); a.me.save(); await a.acc.register('Zwei', PW, TOKEN); expect(a.me.d.xp).toBe(40); await a.acc.logout();
    a.me.add(7); a.me.save(); expect(await a.acc.login('Eins', PW)).toBe(''); expect(a.me.d.xp).toBe(500); expect(a.acc.guest?.xp).toBe(7); a.acc.adopt(); await a.acc.push(); expect(a.me.d.xp).toBe(507); expect(a.acc.guest).toBeNull();
    expect(new Set(db.raw.prepare('SELECT player FROM accounts').all().map((r: { player: string }) => r.player)).size).toBe(2);
  });
  it('neues Passwort wirft andere Geräte raus, deren Fortschritt wartet auf die Anmeldung', async () => {
    const pc = new Browser(), a = pc.open(); await a.acc.register('Mia', PW, TOKEN); const alt = new Browser(), b = alt.open(); await b.acc.login('Mia', PW);
    pc.use(); expect(await a.acc.password('noch geheimer')).toBe(''); alt.use(); b.me.add(20); b.me.save(); expect(await b.acc.push()).toBe(false); expect(b.acc.me).toBeNull(); expect(b.me.d.xp).toBe(0);
    expect(await b.acc.login('Mia', PW)).not.toBe(''); expect(await b.acc.login('Mia', 'noch geheimer')).toBe(''); await b.acc.push(); expect(b.me.d.xp).toBe(20);
    expect(await b.acc.remove(PW)).not.toBe(''); expect(await b.acc.remove('noch geheimer')).toBe(''); expect(db.raw.prepare('SELECT count(*) n FROM accounts').get().n).toBe(0); expect(db.raw.prepare('SELECT count(*) n FROM sessions').get().n).toBe(0);
  });
  it('lässt keinen Namen doppelt zu und bremst Raten', async () => {
    const a = new Browser().open(); await a.acc.register('Tom', PW, TOKEN); const x = new Browser().open(); expect(await x.acc.register('tom', PW, TOKEN)).toMatch(/gibt es schon/); expect(await x.acc.register('a', PW, TOKEN)).toMatch(/3 Zeichen/);
    const send = async () => (await accountApi(new Request('https://x/api/login', { method: 'POST', body: JSON.stringify({ name: 'Tom', key: 'a'.repeat(64) }) }), db as never, '/api/login'))!.status;
    for (let i = 0; i < 10; i++) expect(await send()).toBe(401); expect(await send()).toBe(429);
  });
});
