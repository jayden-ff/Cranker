import type { Account } from './account';
import { el } from './hud';
import { levelOf } from './profile';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Die Schublade "Konto": anlegen, anmelden, abmelden */
export class AccountUi {
  private fresh = true; private busy = false; private skipped = false; private said = '';
  constructor(private acc: Account, private token: () => string, private guestName: () => string) {}

  private button(text: string, run: () => void) { const b = el('button', '', text) as HTMLButtonElement; b.type = 'button'; b.disabled = this.busy; b.onclick = run; return b; }
  private field(label: string, id: string, type: string, auto: string, more: Partial<HTMLInputElement> = {}) { const l = el('label', 'field'), i = el('input') as HTMLInputElement; Object.assign(i, { id, type, autocomplete: auto, spellcheck: false, required: true, ...more }); l.append(el('span', '', label), i); return l; }
  private async run(job: () => Promise<string>, done = '') { if (this.busy) return; this.busy = true; this.say('Einen Moment'); this.lock(); const e = await job().catch(() => 'Das hat nicht geklappt.'); this.busy = false; this.said = e || done; if (e) { this.say(e); this.lock(); } else this.paint(); }
  private lock() { $('account').querySelectorAll('button').forEach((b) => (b.disabled = this.busy)); }
  private say(t: string) { const p = $('account').querySelector<HTMLElement>('[role=status]'); if (p) p.textContent = t; }
  private form(...parts: (HTMLElement | null)[]) { const f = document.createElement('form'); f.append(...parts.filter((p) => p !== null)); return f; }
  private status() { const p = el('p', 'note', this.said || this.acc.note); p.setAttribute('role', 'status'); return p; }

  /** Läuft auch nebenbei, zum Beispiel wenn gesichert wurde. Wer gerade tippt, behält sein Formular. */
  refresh() { if (this.busy || $('account').contains(document.activeElement) && document.activeElement!.tagName === 'INPUT') { const s = $('syncstate'); if (s) s.textContent = this.sync(); return; } this.paint(); }
  open() { this.said = ''; this.skipped = false; this.paint(); }
  private sync() { return this.acc.saved ? 'Fortschritt gesichert' : 'Fortschritt wird gesichert'; }

  private paint() {
    const box = $('account'), me = this.acc.me; if (!me) { box.replaceChildren(...this.outside()); return; }
    const head = el('div', 'who'), state = el('span', '', this.sync()); state.id = 'syncstate'; head.append(el('b', '', me.name), state);
    const g = this.skipped ? null : this.acc.guest, extra: HTMLElement[] = [];
    if (g) { const d = el('div', 'ask'), r = el('div', 'acts'); r.append(this.button('Dazurechnen', () => { this.acc.adopt(); this.said = 'Der Fortschritt steckt jetzt in deinem Konto.'; this.paint(); }), this.button('Nicht meiner', () => { this.skipped = true; this.paint(); })); d.append(el('p', '', `In diesem Browser liegt noch Fortschritt ohne Konto: Level ${levelOf(g.xp)}, ${g.kills} Abschüsse. Gehört der dir?`), r); extra.push(d); }
    const change = this.form(this.user(me.name), this.field('Neues Passwort', 'newpass', 'password', 'new-password', { minLength: 8, maxLength: 100 }), this.submit('Passwort ändern'));
    change.onsubmit = (e) => { e.preventDefault(); void this.run(() => this.acc.password($<HTMLInputElement>('newpass').value), 'Neues Passwort gilt. Alle anderen Geräte sind abgemeldet.'); };
    const gone = this.form(this.user(me.name), this.field('Passwort zur Bestätigung', 'delpass', 'password', 'current-password'), this.submit('Konto endgültig löschen'));
    gone.onsubmit = (e) => { e.preventDefault(); void this.run(() => this.acc.remove($<HTMLInputElement>('delpass').value)); };
    const more = (t: string, f: HTMLElement) => { const d = document.createElement('details'); d.append(el('summary', '', t), f); return d; };
    box.replaceChildren(head, this.status(), ...extra, el('p', '', 'Level, Skins, Aufsätze, Enten und Zahlen liegen in deinem Konto. Melde dich auf einem anderen Gerät an und spiel dort weiter.'), this.button('Abmelden', () => void this.run(() => this.acc.logout(), 'Du bist abgemeldet. Dein Fortschritt liegt im Konto.')), more('Passwort ändern', change), more('Konto löschen', gone));
  }
  /** Für Passwort-Manager: zu welchem Namen gehört das Passwort */
  private user(name: string) { const i = el('input') as HTMLInputElement; Object.assign(i, { type: 'text', autocomplete: 'username', value: name, hidden: true, readOnly: true }); return i; }
  private submit(t: string) { const b = el('button', 'main', t) as HTMLButtonElement; b.type = 'submit'; b.disabled = this.busy; return b; }

  private outside(): HTMLElement[] {
    const seg = el('div', 'seg'), tab = (t: string, on: boolean) => { const b = this.button(t, () => { this.fresh = on; this.said = ''; this.paint(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(this.fresh === on)); return b; };
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Konto'); seg.append(tab('Neues Konto', true), tab('Anmelden', false));
    const f = this.form(this.field('Name', 'accname', 'text', 'username', { maxLength: 16, minLength: 3, value: this.guestName(), autocapitalize: 'off' }), this.field('Passwort', 'accpass', 'password', this.fresh ? 'new-password' : 'current-password', { maxLength: 100, ...(this.fresh ? { minLength: 8 } : {}) }), this.submit(this.fresh ? 'Konto anlegen' : 'Anmelden'));
    f.onsubmit = (e) => { e.preventDefault(); const n = $<HTMLInputElement>('accname').value, p = $<HTMLInputElement>('accpass').value; void this.run(() => (this.fresh ? this.acc.register(n, p, this.token()) : this.acc.login(n, p))); };
    return [el('p', '', 'Mit einem Konto hast du Level, Skins und Aufsätze auf jedem Gerät, und nichts geht mehr verloren.'), seg, f, this.status(),
      el('p', 'note', this.fresh ? 'Dein bisheriger Fortschritt aus diesem Browser zieht mit um. Den Namen sehen alle, er lässt sich später nicht ändern. Eine E-Mail brauchst du nicht. Merk dir das Passwort gut. Vergisst du es, kannst du es nur dort ersetzen, wo du noch angemeldet bist.' : 'Passwort vergessen? Wo du noch angemeldet bist, kannst du unter Konto ein neues setzen.')];
  }
}
