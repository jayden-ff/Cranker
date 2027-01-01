import { blank, GUEST, guestDisk, merge, type Data, type Disk, type Profile } from './profile';

export interface Me { id: string; name: string; /** darf im eigenen Raum cheaten; im Netz prüft das der Server selbst */ admin?: boolean }
/** Der letzte Stand, den der Server kennt, und der eigene. Immer zusammen gespeichert, damit auch zwei Tabs sich nicht durcheinanderbringen. */
interface Local { me: Me; rev: number; /** Kennungen eigener Speicherungen, auf die noch keine Antwort kam */ sent: string[]; base: string; data: string }
interface Remote { me: Me | null; rev: number; push: string; data: Partial<Data> }
interface Answer { ok: boolean; status: number; body: Partial<Remote> & { error?: string } }

const KEY = 'cranker.konto', OLD = 'cranker.profil.alt', OFFLINE = 'Keine Verbindung zum Server. Versuch es gleich noch mal.';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* voll oder privat */ } };
const drop = (k: string) => { try { localStorage.removeItem(k); } catch { /* egal */ } };
const parse = <T>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };

export async function call(path: string, body?: unknown, keepalive = false): Promise<Answer> {
  try {
    const r = await fetch(path, body === undefined ? { cache: 'no-store', signal: AbortSignal.timeout(12000) } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive, ...(keepalive ? {} : { signal: AbortSignal.timeout(12000) }) });
    return { ok: r.ok, status: r.status, body: ((await r.json().catch(() => null)) as Answer['body']) ?? { error: OFFLINE } };
  } catch { return { ok: false, status: 0, body: { error: OFFLINE } }; }
}

/** Das Passwort verlässt den Browser nie. Der Server bekommt nur diesen Schlüssel, und der ist absichtlich langsam zu rechnen, damit sich Raten nicht lohnt. */
async function keyOf(name: string, password: string) {
  const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const salt = enc.encode(`cranker:${name.replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim().normalize('NFKC').toLowerCase()}`);
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, k, 256))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hält den Fortschritt im Browser und auf dem Server gleich. Gespielt wird immer mit dem Stand im Browser, der Server darf also ruhig mal weg sein. */
export class Account {
  private s: Local | null = null; private timer = 0; private due = Infinity; private busy: Promise<boolean> | null = null; private tried = 0;
  /** Anmeldung oder Fortschritt hat sich geändert */ onChange: () => void = () => {};
  /** Läuft gerade eine Runde? Dann wird seltener gesichert */ playing: () => boolean = () => false;
  /** Text, falls man von selbst abgemeldet wurde */ note = '';
  constructor(private profile: Profile) {
    const s = parse<Local>(get(KEY)); if (s?.me?.id && typeof s.data === 'string' && Array.isArray(s.sent)) { this.s = s; profile.use(this.disk); }
    profile.onSave = () => this.soon();
    // In einem anderen Tab an- oder abgemeldet
    addEventListener('storage', (e) => { if (e.key !== KEY || parse<Local>(e.newValue)?.me.id === this.me?.id || this.playing()) return; location.reload(); });
  }
  get me(): Me | null { return this.s?.me ?? null; }
  get saved() { return !!this.s && this.s.data === this.s.base; }

  private disk: Disk = { read: () => this.s?.data ?? null, write: (d) => { if (this.s) { this.s.data = d; this.store(); } } };
  private store() { if (this.s) put(KEY, JSON.stringify(this.s)); }

  /** Beim Öffnen der Seite: Stand vom Server holen */
  async start() {
    if (!this.s) return; const id = this.s.me.id, r = await call('/api/me'); if (this.me?.id !== id || !r.ok) return;
    if (r.body.me?.id !== id) { this.lost(); return; }
    this.take(r.body as Remote); this.onChange(); void this.push();
  }

  /** Stand vom Server übernehmen, ohne zu verlieren, was hier noch nicht gesichert war */
  private take(r: Remote) {
    const s = this.s!; if (r.me) s.me = { id: r.me.id, name: r.me.name, admin: r.me.admin }; if (r.rev === s.rev) { this.store(); return; }
    const theirs = JSON.stringify(r.data);
    // Die eigene Speicherung kam an, nur die Antwort ging verloren: dann nicht doppelt zählen
    if (!s.sent.includes(r.push)) this.profile.put(merge(parse<Partial<Data>>(s.base) ?? {}, this.profile.d, r.data));
    s.rev = r.rev; s.sent = []; s.base = theirs; s.data = JSON.stringify(this.profile.d); this.store();
  }

  /** Bald sichern: im Menü nach kurzer Ruhe, in der Runde höchstens einmal pro Minute */
  private soon() {
    if (!this.s) return; const at = Math.max(Date.now() + 2500, this.playing() ? this.tried + 60000 : 0); if (this.timer && this.due <= at) return;
    clearTimeout(this.timer); this.due = at; this.timer = window.setTimeout(() => { this.timer = 0; void this.push(); }, at - Date.now());
  }
  /** true = alles ist gesichert */
  push(): Promise<boolean> { return (this.busy ??= this.send().finally(() => (this.busy = null))); }
  private async send(): Promise<boolean> {
    for (let i = 0; i < 4; i++) {
      const s = this.s; if (!s) return false; s.data = JSON.stringify(this.profile.d); if (this.saved) return true;
      const data = s.data, push = crypto.randomUUID(); s.sent = [...s.sent.slice(-9), push]; this.store(); this.tried = Date.now();
      const r = await call('/api/progress', { for: s.me.id, rev: s.rev, push, data: JSON.parse(data) }); if (this.s !== s) return false;
      if (r.ok) { s.rev = r.body.rev!; s.sent = []; s.base = data; this.store(); this.onChange(); if (this.saved) return true; continue; }
      if (r.status === 409) { this.take(r.body as Remote); this.onChange(); continue; }
      if (r.status === 401) { this.lost(); return false; }
      if (r.status !== 400) { clearTimeout(this.timer); this.due = Date.now() + 60000; this.timer = window.setTimeout(() => { this.timer = 0; void this.push(); }, 60000); }
      return false;
    }
    return false;
  }
  /** Seite wird geschlossen: der Browser schickt das noch hinterher */
  flush() {
    const s = this.s; if (!s || this.busy || this.saved) return;
    const push = crypto.randomUUID(), data = s.data; s.sent = [...s.sent.slice(-9), push]; this.store(); void call('/api/progress', { for: s.me.id, rev: s.rev, push, data: JSON.parse(data) }, true).then((r) => { if (r.ok && this.s === s) { s.rev = r.body.rev!; s.sent = []; s.base = data; this.store(); } });
  }

  private enter(r: Remote) {
    clearTimeout(this.timer); this.timer = 0; const me: Me = { id: r.me!.id, name: r.me!.name, admin: r.me!.admin }, theirs = JSON.stringify(r.data), left = parse<Local>(get(`${KEY}.${me.id}`));
    this.s = left ? { ...left, me } : { me, rev: r.rev, sent: [], base: theirs, data: theirs }; this.profile.use(this.disk);
    // Hier lag noch etwas, das vor dem letzten Abmelden nicht gesichert war
    if (left) { this.take(r); drop(`${KEY}.${me.id}`); }
    this.note = ''; this.store(); this.onChange(); void this.push();
  }
  /** Von selbst abgemeldet, zum Beispiel weil das Passwort geändert wurde. Was noch nicht gesichert ist, wartet auf die nächste Anmeldung. */
  private lost() {
    const s = this.s; if (!s) return; this.note = 'Du wurdest abgemeldet. Melde dich wieder an, dann geht es mit deinem Fortschritt weiter.';
    if (!this.saved) put(`${KEY}.${s.me.id}`, JSON.stringify(s)); this.leave();
  }
  private leave() {
    const id = this.me?.id; clearTimeout(this.timer); this.timer = 0; this.s = null; if (parse<Local>(get(KEY))?.me.id === id) drop(KEY);
    this.profile.use(guestDisk); this.onChange();
  }

  // ---- Was man im Menü tun kann. Rückgabe: Fehlertext oder '' ----

  /** Neues Konto. Der Fortschritt aus diesem Browser zieht mit um. */
  async register(name: string, password: string, token: string): Promise<string> {
    const r = await call('/api/register', { name, key: await keyOf(name, password), token, data: this.profile.d }); if (!r.ok) return r.body.error ?? OFFLINE;
    this.enter(r.body as Remote); this.retire(); return '';
  }
  async login(name: string, password: string): Promise<string> {
    const r = await call('/api/login', { name, key: await keyOf(name, password) }); if (!r.ok) return r.body.error ?? OFFLINE;
    this.enter(r.body as Remote); return '';
  }
  async logout(): Promise<string> {
    if (!(await this.push())) return this.s ? 'Dein Fortschritt ließ sich gerade nicht sichern. Versuch es gleich noch mal.' : '';
    const r = await call('/api/logout', {}); if (!r.ok) return r.body.error ?? OFFLINE; this.note = ''; this.leave(); return '';
  }
  async password(next: string): Promise<string> { const r = await call('/api/password', { for: this.me!.id, key: await keyOf(this.me!.name, next) }); if (r.status === 401) this.lost(); return r.ok ? '' : r.body.error ?? OFFLINE; }
  async remove(password: string): Promise<string> {
    const r = await call('/api/unregister', { for: this.me!.id, key: await keyOf(this.me!.name, password) }); if (!r.ok) return r.body.error ?? OFFLINE; this.note = 'Dein Konto ist gelöscht.'; this.leave(); return '';
  }

  /** Fortschritt, der ohne Konto in diesem Browser entstanden ist und noch in keinem Konto steckt */
  get guest(): Data | null { if (!this.s) return null; const g = parse<Data>(get(GUEST)); return g && (g.xp > 0 || g.kills > 0) ? { ...blank(), ...g } : null; }
  /** Diesen Fortschritt zum Konto dazurechnen */
  adopt() { const g = this.guest; if (!g) return; this.profile.put(merge({}, g, this.profile.d, 'theirs')); this.profile.save(); this.retire(); this.onChange(); void this.push(); }
  /** Steckt jetzt im Konto. Eine Kopie bleibt liegen, falls doch etwas schiefging. */
  private retire() { const g = get(GUEST); if (g) { put(OLD, g); drop(GUEST); } }
}
