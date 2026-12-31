import { MODES, type ModeId } from '../shared/modes';
import { tagged, type Pal, type SocialDo, type SocialState } from '../shared/social';
import type { Account } from './account';
import { call } from './account';
import { el } from './hud';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export interface Place { room: string; mode: ModeId | '' }

/** Freunde und Clan: meldet sich beim Server, zeigt die Liste und lässt einen beitreten */
export class Social {
  state: SocialState | null = null; private at = -1e9; private told = ''; private busy = false; private wait = false; private sure = ''; private drawn: Record<string, string> = {}; private owner = '';
  constructor(private acc: Account, private o: { online: () => boolean; place: () => Place; shown: () => boolean; join: (p: Pal) => void; signIn: () => void; note: (t: string) => void; changed: () => void }) {
    $<HTMLFormElement>('addform').onsubmit = (e) => { e.preventDefault(); const i = $<HTMLInputElement>('addname'), n = i.value.trim(); if (n) void this.do('add', { name: n }, `Anfrage an ${n} ist raus.`).then((ok) => { if (ok) i.value = ''; }); };
    $('signin').onclick = () => this.o.signIn();
    setInterval(() => this.tick(), 1500); addEventListener('visibilitychange', () => this.tick());
    addEventListener('pagehide', () => { if (this.acc.me && this.state) navigator.sendBeacon?.('/api/social', JSON.stringify({ for: this.acc.me.id, off: true })); });
  }
  get tag() { return this.state?.clan?.tag ?? ''; }
  isFriend(id: string) { return !!this.state && [...this.state.friends, ...this.state.sent].some((p) => p.id === id); }

  /** Einmal pro Minute ein Lebenszeichen, sofort nach einem Wechsel, und öfter, solange die Liste offen ist */
  private tick() {
    const id = this.acc.me?.id ?? ''; if (id !== this.owner) { this.owner = id; this.state = null; this.at = -1e9; this.told = ''; this.paint(); }
    if (!id || this.busy || !this.o.online()) return; const p = this.o.place(), key = p.room + p.mode, now = performance.now(), age = now - this.at;
    // Vergessene Tabs melden sich nicht mehr
    if (document.hidden && !p.mode) return;
    if (age > (this.o.shown() ? 12000 : 60000) || (key !== this.told && age > 2500)) void this.beat(p, key);
  }
  private async beat(p: Place, key: string) {
    this.busy = true; this.at = performance.now(); this.told = key; const id = this.owner, r = await call('/api/social', { for: id, ...p }); this.busy = false;
    if (r.ok && this.acc.me?.id === id) this.take(r.body as unknown as SocialState); else if (r.status === 401) void this.acc.start();
  }
  private take(s: SocialState) {
    const was = this.state; this.state = s;
    if (was) {
      for (const a of s.asks) if (!was.asks.some((q) => q.id === a.id)) this.o.note(`${a.name} möchte mit dir befreundet sein`);
      for (const i of s.invites) if (!was.invites.some((q) => q.id === i.id)) this.o.note(`Einladung in den Clan ${i.tag}`);
      for (const f of s.friends) if (f.on && was.friends.some((q) => q.id === f.id && !q.on)) this.o.note(`${f.name} ist jetzt online`);
    }
    this.paint(); if (was?.clan?.tag !== s.clan?.tag || was?.friends.length !== s.friends.length || was?.sent.length !== s.sent.length) this.o.changed();
  }
  async do(what: SocialDo, more: Record<string, string> = {}, done = ''): Promise<boolean> {
    if (this.wait || !this.acc.me) return false; this.wait = true; const id = this.acc.me.id, r = await call('/api/social', { for: id, do: what, ...more }); this.wait = false;
    this.say(r.ok ? done : r.body.error ?? ''); if (r.status === 401) void this.acc.start(); if (r.ok && this.acc.me?.id === id) this.take(r.body as unknown as SocialState); return r.ok;
  }
  private say(t: string) { $('friendmsg').textContent = t; }

  // ---- Anzeige ----
  open() { this.sure = ''; this.say(''); this.at = Math.min(this.at, performance.now() - 57500); this.paint(); this.tick(); }
  private button(t: string, run: () => void, cls = '') { const b = el('button', cls, t) as HTMLButtonElement; b.type = 'button'; b.onclick = run; return b; }
  /** Fragt beim ersten Druck nach, statt ein Fenster aufzumachen */
  private risky(key: string, t: string, run: () => void) { return this.button(this.sure === key ? 'Wirklich?' : t, () => { if (this.sure === key) { this.sure = ''; run(); } else { this.sure = key; this.paint(); } }); }
  private where(p: Pal) {
    if (p.on) return !p.mode ? 'im Menü' : p.room ? `spielt ${MODES[p.mode].name}` : `spielt allein: ${MODES[p.mode].name}`;
    return p.ago < 0 ? 'offline' : p.ago < 60 ? 'gerade noch da' : p.ago < 1440 ? `vor ${Math.floor(p.ago / 60)} Std. da` : p.ago < 2880 ? 'gestern da' : `vor ${Math.floor(p.ago / 1440)} Tagen da`;
  }
  private row(name: string, sub: string, on: boolean, ...b: HTMLElement[]) { const r = el('li', on ? 'on' : ''), t = el('div'); t.append(el('b', '', name), el('span', '', sub)); r.append(t, ...b); return r; }
  private joinable(p: Pal) { return p.on && p.room && p.room !== this.o.place().room; }
  /** Nur neu bauen, was sich geändert hat, sonst verschwindet ein Knopf unter der Maus */
  private part(id: string, of: unknown, make: () => HTMLElement[]) { const k = JSON.stringify([of, this.sure]); if (this.drawn[id] === k) return; this.drawn[id] = k; const l = make(); $(id).replaceChildren(...l); $(id).hidden = !l.length; }

  paint() {
    const me = this.acc.me, s = this.state, here = this.o.place().room; $('friendsout').hidden = !!me; $('friendsin').hidden = !me;
    const n = (s?.asks.length ?? 0) + (s?.invites.length ?? 0), on = s?.friends.filter((p) => p.on).length ?? 0; $('friendcount').textContent = `${on} online`; $('friendcount').hidden = !on; $('friendbtn').dataset.n = n ? String(n) : ''; $('friendbtn').setAttribute('aria-label', `Freunde${on ? `, ${on} online` : ''}${n ? `, ${n} neu` : ''}`);
    if (!me) return; if (!s) { this.part('friendlist', null, () => [this.row('Einen Moment', 'Liste wird geladen', false)]); this.part('asklist', null, () => []); this.part('clanbox', null, () => []); return; }
    this.part('asklist', [s.asks, s.invites], () => [
      ...s.asks.map((a) => this.row(tagged(a.tag, a.name), 'möchte mit dir befreundet sein', true, this.button('Annehmen', () => void this.do('accept', { id: a.id }), 'main'), this.button('Ablehnen', () => void this.do('remove', { id: a.id })))),
      ...s.invites.map((i) => this.row(`Clan ${i.tag}`, s.clan ? 'lädt dich ein, dafür verlässt du deinen' : 'lädt dich ein', true, this.button('Beitreten', () => void this.do('clan-join', { id: i.id }), 'main'), this.button('Ablehnen', () => void this.do('clan-decline', { id: i.id })))),
    ]);
    this.part('friendlist', [s.friends, s.sent, here, s.clan?.id, s.clan?.asked, s.clan?.members.length], () => (s.friends.length + s.sent.length ? [
      ...s.friends.map((p) => {
        const c = s.clan, b: HTMLElement[] = []; if (this.joinable(p)) b.push(this.button('Beitreten', () => this.o.join(p), 'main'));
        if (c && !c.members.some((m) => m.id === p.id)) { const i = this.button(c.asked.includes(p.id) ? 'Eingeladen' : 'In den Clan', () => void this.do('clan-invite', { id: p.id }, `${p.name} ist in den Clan eingeladen.`)); i.disabled = c.asked.includes(p.id); b.push(i); }
        return this.row(tagged(p.tag, p.name), here && p.room === here ? 'spielt mit dir' : this.where(p), p.on, ...b, this.risky(`f${p.id}`, 'Entfernen', () => void this.do('remove', { id: p.id })));
      }),
      ...s.sent.map((a) => this.row(tagged(a.tag, a.name), 'hat noch nicht geantwortet', false, this.button('Zurückziehen', () => void this.do('remove', { id: a.id })))),
    ] : [this.row('Noch keine Freunde', 'Gib oben den Namen ein, den dein Freund in seinem Konto hat.', false)]));
    this.part('clanbox', [s.clan, here], () => {
      const c = s.clan;
      if (!c) {
        const f = el('form', 'line') as HTMLFormElement, i = el('input') as HTMLInputElement, b = el('button', 'main', 'Clan gründen'); Object.assign(i, { id: 'clantag', maxLength: 4, placeholder: '2 bis 4 Zeichen', autocomplete: 'off', spellcheck: false }); i.setAttribute('aria-label', 'Kürzel des Clans'); f.append(i, b);
        f.onsubmit = (e) => { e.preventDefault(); void this.do('clan-new', { tag: i.value }, 'Dein Clan steht. Lade jetzt deine Freunde ein.'); };
        return [el('p', '', 'Mit einem Clan steht euer Kürzel vor euren Namen, zum Beispiel [ABC] Name.'), f];
      }
      const boss = c.owner === me.id, l = el('ul', 'pals');
      l.append(...c.members.map((p) => this.row(tagged(c.tag, p.name), [p.id === c.owner ? 'führt den Clan' : '', p.id === me.id ? 'du' : this.where(p)].filter(Boolean).join(', '), p.on || p.id === me.id, ...(p.id !== me.id && this.joinable(p) ? [this.button('Beitreten', () => this.o.join(p), 'main')] : []), ...(boss && p.id !== me.id ? [this.risky(`c${p.id}`, 'Rauswerfen', () => void this.do('clan-kick', { id: p.id }))] : []))));
      return [l, el('p', 'note', 'Einladen kannst du Freunde aus der Liste oben. Das Kürzel gilt ab dem nächsten Raum.'), this.risky('leave', 'Clan verlassen', () => void this.do('clan-leave'))];
    });
  }
}
