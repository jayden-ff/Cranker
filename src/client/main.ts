import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-700.css';
import './style.css';
import { World } from '../shared/collision';
import { ROYALE } from '../shared/room';
import { getMap, isMap, mapFor, mapsFor, type MapId } from '../shared/maps';
import { GROUPS, isHorde, isMode, isSolo, MODES, type ModeGroup, type ModeId } from '../shared/modes';
import { isMob } from '../shared/zombies';
import { DUCKS } from '../shared/secrets';
import { bestKey, daily, MEDALS, today, valueText } from '../shared/solo';
import { WEAPONS } from '../shared/weapons';
import { Account } from './account';
import { AccountUi } from './accountui';
import { Arsenal, beats } from './arsenal';
import { Sound } from './audio';
import { badgeArt, BADGES } from './badges';
import { backOf, BACKS, cleanLook, HEADS, headOf, OUTFITS, outfitOf, packLook } from '../shared/looks';
import { Feats } from './feats';
import { Game } from './game';
import { el, Hud, voteButtons } from './hud';
import { canGuard, guardKeys, Input } from './input';
import { inGroup, modeCount, shelf, SHORT, type Row } from './modepick';
import { afterPaint, Lader, TRICKS } from './lader';
import { leaderboard, localConn, onlineAvailable, onlineConn, outdated, peekRoom, playing, type RoomPeek } from './net';
import { Profile } from './profile';
import { Social } from './social';
import { tagged, type Pal } from '../shared/social';
import { View } from './render/view';
import { ACTIONS, DAYTIMES, gfxOf, keyName, loadSettings, PIC, PRESETS, PRESET_NAMES, readCaps, saveSettings, STYLES, WEATHERS, type Action, type Daytime, type Gfx, type Pic, type Preset, type Style, type Weather } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search);
const S = loadSettings();
const forced = q.get('grafik') as Preset | null;
if (forced && PRESETS[forced]) { S.preset = forced; S.gfx = { ...PRESETS[forced] }; }

type Where = 'friends' | 'public' | 'local';
let chosen = false;
const pick = { where: 'local' as Where, mode: 'ffa' as ModeId, map: mapsFor('ffa')[0], bots: 7, skill: 0.25 };
try { const p = JSON.parse(localStorage.getItem('cranker.pick') ?? '{}'); if (isMode(p.mode)) { pick.mode = p.mode; chosen = true; } if (isMap(p.map)) pick.map = p.map; if (['friends', 'public', 'local'].includes(p.where)) pick.where = p.where; if (p.bots >= 0 && p.bots <= 11) pick.bots = p.bots; if (p.skill >= 0 && p.skill <= 1) pick.skill = p.skill; } catch { /* Standard */ }

/** Hier steht die Kamera im Menü am Anfang. Die Bilder für den Ladescreen sind von derselben Stelle aufgenommen, so geht das eine ins andere über */
const START = 0.6;
const me = new Profile(), acc = new Account(me), sound = new Sound(), input = new Input(S), hud = new Hud(), lader = new Lader();
let view = newView(), game: Game | null = null, shown: MapId | null = null, orbit = 0;
sound.volume(S.volume); sound.tune(S.space, S.air); sound.musicVolume(S.music, false);

function newView() { const c = document.createElement('canvas'); $('stage').replaceChildren(c); const v = new View(c, gfxOf(S)); v.look(S.pic, S.flash); v.goal = S.cap || 60; v.onThunder = (far) => { if (game) sound.thunder(far); }; v.onReady = () => { $('loading').hidden = true; if (lader.on) orbit = START; lader.done(); }; return v; }
/** Zombie-Story, Skyblock und Battle Royale haben ihre eigene Map, die Tagesaufgabe jeden Tag eine andere */
const stage = () => (pick.mode === 'tag' ? daily(today()).map : mapFor(pick.mode, pick.map));
/** Wo gespielt wird. Die Modi für einen allein gibt es nicht im Netz */
const place = (): Where => (isSolo(pick.mode) ? 'local' : pick.where);
let stand = getMap(stage()).spawns[0];
let soon = 0;
/** Map hinter dem Menü. Kommt eine andere, erscheint erst ihr Bild, dann wird gebaut */
function backdrop(id: MapId = stage()) {
  const n = ++soon, m = getMap(id); if (view.filled && (id === shown || view.has(m, gfxOf(S)))) { build(id); return; }
  shown = id; document.body.style.setProperty('--akzent', m.accent); lader.show(m, MODES[pick.mode]); $('loading').hidden = false; afterPaint(() => { if (n === soon && !game) build(id); });
}
function build(id: MapId) { const m = getMap(id), w = new World(m.solids, ...m.area); view.load(m, w, gfxOf(S));
  lader.building = true;
  // Für die Profil: der Startpunkt mit dem weitesten freien Blick
  let far = 0; for (const s of m.spawns) { const d = w.ray(s.x, s.y + 1.4, s.z, -Math.sin(s.yaw), 0, -Math.cos(s.yaw), 40).t; if (d > far) { far = d; stand = s; } }
  view.gun.root.visible = false; if (view.ready) lader.hide(); $('loading').hidden = view.ready; shown = id; document.body.style.setProperty('--akzent', m.accent); }

// ---- Menü ----
const save = () => { saveSettings(S); try { localStorage.setItem('cranker.pick', JSON.stringify(pick)); } catch { /* egal */ } };
function radios(box: HTMLElement, items: [string, string, string?][], get: () => string, set: (v: string) => void) {
  const paint = () => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === get())));
  if (items.length) box.replaceChildren(...items.map(([v, a, b]) => { const e = el('button') as HTMLButtonElement; e.dataset.v = v; e.setAttribute('role', 'radio'); if (b) e.append(el('b', '', a), el('span', '', b)); else e.textContent = a; return e; }));
  box.onclick = (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && !b.disabled) { set(b.dataset.v!); paint(); save(); } };
  paint(); return paint;
}
/** Eine Schublade links; derselbe Knopf schließt sie wieder. */
const TITLES: Record<string, string> = { shop: 'Profil', arms: 'Arsenal', acc: 'Konto', pals: 'Freunde', set: 'Einstellungen', modes: 'Alle Modi', maps: 'Map wählen' };
let tab = 'play';
/** Seiten innerhalb einer Schublade. So steht immer nur ein Thema da, und die gewählte Seite bleibt beim nächsten Öffnen */
function pages(bar: string, items: [string, string][], turn: (v: string) => void = () => {}) {
  let at = items[0][0]; const box = $(bar), put = (v: string) => { at = v; box.parentElement!.querySelectorAll<HTMLElement>('[data-page]').forEach((p) => (p.hidden = p.dataset.page !== v)); box.parentElement!.scrollTop = 0; stopKey(); turn(v); };
  radios(box, items, () => at, put); return () => turn(at);
}
function openTab(t: string) {
  stopKey();  tab = t === tab ? 'play' : t; const open = tab !== 'play'; $('sheet').hidden = !open; document.body.classList.toggle('open', open); document.body.classList.toggle('shop', (tab === 'shop' || tab === 'arms') && !game); if (tab === 'shop') shop(); else view.show(null); if (tab === 'arms') arsenal.open(); else view.showGun(null); $('sheettitle').textContent = TITLES[tab] ?? '';
  document.querySelectorAll('[data-tab][aria-expanded]').forEach((o) => o.setAttribute('aria-expanded', String((o as HTMLElement).dataset.tab === tab)));
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== tab));
  document.body.classList.toggle('figur', tab === 'arms');  if (tab === 'shop') profilePage(); if (tab === 'acc') accUi.open(); if (tab === 'pals') pals.open(); if (tab === 'modes') { group = MODES[pick.mode].group; paintGroup(); allModes(); } if (tab === 'maps') mapList();
}
document.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => (t.onclick = () => openTab(t.dataset.tab!)));

// ---- Profil ----
/** Beim Aussehen bleibt auf dem Handy Platz für die Figur, die anderen Seiten bekommen das ganze Blatt */
const profilePage = pages('shoptabs', [['ov', 'Übersicht'], ['look', 'Aussehen'], ['badges', 'Abzeichen'], ['top', 'Rangliste']], (v) => { document.body.classList.toggle('figur', v === 'look'); if (v === 'top' && tab === 'shop') void ranking(); });
pages('settabs', [['gfx', 'Grafik'], ['snd', 'Ton'], ['game', 'Spiel'], ['ctl', 'Steuerung']]);
function looks(id: string, list: typeof HEADS, at: () => number, set: (i: number) => void) {
  const box = $(id); box.replaceChildren(...list.map((l, i) => { const b = el('button', '', l.name) as HTMLButtonElement, open = me.has(l); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(at() === i)); b.disabled = !open; if (!open) b.append(el('span', '', l.ducks ? `${l.ducks} Enten` : `Level ${l.level}`)); b.onclick = () => { set(i); me.save(); sendKit(); sound.reload(true); shop(); $(id).querySelectorAll('button')[i].focus(); }; return b; }));
}
function levelName() { $('levelname').textContent = `Level ${me.level}`; }
function shop() {
  levelName(); const d = me.d, bar = $('xp'); (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${me.part.toFixed(3)})`; bar.lastElementChild!.textContent = `Level ${me.level}, ${Math.floor(me.part * 100)} % bis zum nächsten`;
  $('jobs').replaceChildren(...me.jobs.map((j) => { const r = el('div', 'xpbar job'), f = el('i'); f.style.transform = `scaleX(${(j.n / j.of).toFixed(3)})`; r.append(f, el('span', '', j.text), el('b', '', `${j.n} von ${j.of}`)); return r; }));
  const wear = (head: number, back: number, outfit: number) => (d.look = packLook(head, back, outfit)), l = d.look;
  looks('heads', HEADS, () => headOf(d.look), (i) => wear(i, backOf(l), outfitOf(l))); looks('outfits', OUTFITS, () => outfitOf(d.look), (i) => wear(headOf(l), backOf(l), i)); looks('backs', BACKS, () => backOf(d.look), (i) => wear(headOf(l), i, outfitOf(l)));
  $('badgewall').replaceChildren(...Object.entries(BADGES).map(([t, b]) => { const n = d.badges[t] ?? 0, e = el('div', n ? '' : 'leer'); e.append(badgeArt(t), el('span', '', n > 1 ? `${n}x ${t}` : t), el('small', '', b.how)); return e; }));
  const row = (a: string, b: string | number) => { const r = el('div', 'row', a); r.append(el('output', '', String(b))); return r; };
  $('stats').replaceChildren(row('Runden', d.rounds || '0'), row('Siege', d.wins || '0'), row('Abschüsse', d.kills || '0'), row('Tode', d.deaths || '0'), row('Kopftreffer', d.heads || '0'), row('Weiteste Zombie-Welle', d.wave || '0'), row('Medaillen allein', me.medals.map((n, i) => (n ? `${n}x ${MEDALS[i + 1]}` : '')).filter(Boolean).reverse().join(', ') || 'noch keine'), row('Goldene Enten gefunden', `${me.ducks()} von ${Profile.allDucks}`), row('Geheime Orte entdeckt', `${me.places()} von ${Profile.allPlaces}`), row('Beste Serie', d.streak || '0'), row('Trefferquote', d.shots ? `${Math.min(100, Math.round(d.hits / d.shots * 100))} %` : 'noch keine'));
}
levelName();
/** Die eigene Figur steht an einem Startpunkt und dreht sich, die Kamera schaut auf den freien Teil neben der Schublade. */
let turn = 0;
function pose(dt: number) {
  turn += dt * 0.7; const s = stand, c = view.cam, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), x = s.x + fx * 1.6, z = s.z + fz * 1.6, w = $('sheet').offsetWidth;
  view.show({ look: cleanLook(me.d.look), color: parseInt(getMap(stage()).accent.slice(1), 16), x, y: s.y, z, yaw: s.yaw + turn });
  c.fov = 40; c.updateProjectionMatrix(); const tall = w >= innerWidth * 0.9, far = 4.2; if (tall) { c.fov = 68; c.updateProjectionMatrix(); } c.position.set(x + fx * far, s.y + 1.75, z + fz * far); c.lookAt(x, s.y + 1.05, z);
  if (tall) c.rotateX(0.37); else c.rotateY(Math.atan((w / innerWidth) * Math.tan(c.fov * Math.PI / 360) * c.aspect));
}

/** Die Waffe schwebt neben der Schublade. Von selbst schwenkt sie nur leicht, mit der Maus dreht man sie ganz herum. */
let swing = 0, yaw = 0, tip = 0.12, spinning = false, long = 1;
function bench(dt: number) {
  swing += dt; const s = stand, c = view.cam, w = $('sheet').offsetWidth, tall = w >= innerWidth * 0.9, part = tall ? 1 : 1 - w / innerWidth; if (!spinning) { yaw += (Math.sin(swing * 0.6) * 0.35 - yaw) * Math.min(1, dt * 2); tip += (0.12 - tip) * Math.min(1, dt * 2); }
  const y = s.y + 1.5, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), x = s.x + fx * 2.4, z = s.z + fz * 2.4;
  // Abstand nach der Länge der Waffe. Ist der Platz davor zu kurz, wird das Blickfeld weiter
  const need = (long + 0.06) * 0.64 / (c.aspect * part), far = Math.min(tall ? 4 : 2.2, Math.max(0.5, need / Math.tan(Math.PI / 10))), t = Math.max(Math.tan(Math.PI / 10), need / far); c.fov = Math.atan(t) * 360 / Math.PI; c.updateProjectionMatrix();
  c.position.set(x + fx * far, y, z + fz * far); c.lookAt(x, y, z); if (tall) c.rotateX(Math.atan(t * 0.62)); else c.rotateY(Math.atan((w / innerWidth) * t * c.aspect));
  long = view.showGun({ weapon: arsenal.weapon, kit: arsenal.kit, x, y, z, yaw: s.yaw - Math.PI / 2 + yaw, tip });
}
$('stage').addEventListener('pointerdown', (e) => { if (tab !== 'arms' || game) return; spinning = true; $('stage').setPointerCapture(e.pointerId); });
$('stage').addEventListener('pointermove', (e) => { if (!spinning) return; yaw += e.movementX * 0.011; tip = Math.max(-0.9, Math.min(0.9, tip + e.movementY * 0.008)); });
for (const t of ['pointerup', 'pointercancel']) $('stage').addEventListener(t, () => { spinning = false; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); });

async function ranking() {
  const note = $('topnote'); note.textContent = 'Rangliste wird geladen'; $('toplist').hidden = true;
  const list = await leaderboard();
  if (!list) { note.textContent = 'Die Rangliste gibt es, sobald das Spiel auf Cloudflare läuft.'; return; }
  note.textContent = list.length ? 'Gezählt werden Runden in öffentlichen Räumen.' : 'Noch leer. Spiel eine öffentliche Runde online zu Ende, dann stehst du hier als Erster.';
  $('toplist').hidden = !list.length;
  $('toprows').replaceChildren(...list.map((p) => { const r = el('tr'); r.append(el('td', '', p.name), el('td', '', String(p.kills)), el('td', '', String(p.deaths)), el('td', '', String(p.wins))); return r; }));
}

/** Schieberegler: farbig bis zum Griff */
function fill(i: HTMLInputElement) { i.style.setProperty('--p', ((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min))).toFixed(3)); }
const name = $<HTMLInputElement>('name'); name.oninput = () => { S.name = name.value.trim(); save(); };
/** Mit Konto steht der Name fest */
const myName = () => acc.me?.name ?? S.name;
const accUi = new AccountUi(acc, () => S.token, () => S.name);
acc.playing = () => !!game;
let who: string | undefined;
function showAccount() {
  const m = acc.me; name.readOnly = !!m; name.value = myName(); $('accbtn').textContent = m ? 'Konto' : 'Anmelden'; $('where_saved').textContent = m ? 'Dein Fortschritt liegt in deinem Konto.' : 'Dein Fortschritt liegt nur in diesem Browser. Mit einem Konto hast du ihn überall.';
  if (who !== m?.id) { who = m?.id; sendKit(); if (tab === 'arms') arsenal.paint(); sound.reload(true); } levelName(); if (tab === 'shop') shop(); accUi.refresh(); if (!game) home();
}
/** Ist der Server da? */
let net = false;
const paintWhere = radios($('where'), [], () => pick.where, (v) => { pick.where = v as Where; home(); where(); });
const codeBox = $<HTMLInputElement>('roomcode'), code = () => codeBox.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Der Raum hinter dem eingetippten Code oder dem Einladungslink */
let peek: RoomPeek | null = null, peekT = 0;
function lookUp(now = false) {
  peek = null; clearTimeout(peekT); where(); const c = code(); if (c.length < 4) return;
  peekT = window.setTimeout(async () => { const p = await peekRoom(c); if (c !== code()) return; peek = p; if (p?.map && isMap(p.map) && !game) backdrop(p.map); where(); }, now ? 0 : 350);
}
codeBox.oninput = () => lookUp(); codeBox.onkeydown = (e) => { if (e.key === 'Enter') void start(); };
$('newroom').onclick = () => { codeBox.value = ''; history.replaceState(null, '', location.pathname); lookUp(); if (shown !== stage()) backdrop(); };
function where() {
  const z = isHorde(pick.mode), solo = isSolo(pick.mode), w = place(), c = w === 'friends' ? code() : '', known = !!c && !!peek?.mode;
  $('where').hidden = solo; $('netinfo').hidden = solo || net; $('solonote').hidden = !solo; if (solo) $('solonote').textContent = soloNote(); $('botfield').hidden = z || pick.mode === 'royale'; $('where').querySelector('[data-v=local]')!.textContent = z ? 'Allein' : 'Mit Bots';
  $('localopt').hidden = solo || w === 'public' || !!c; $('friendopt').hidden = w !== 'friends'; $('newroom').hidden = !c; document.body.classList.toggle('join', known && !game);
  $('roominfo').classList.toggle('neu', !c); $('roominfo').textContent = !c ? 'Du machst einen Raum auf und bekommst einen Link für deine Freunde.' : c.length < 4 ? 'Der Code hat mindestens 4 Zeichen.' : !peek ? 'Raum wird gesucht'
    : peek.full ? `Raum ${c} ist gerade voll.` : !peek.mode ? `Raum ${c} gibt es noch nicht. Du machst ihn neu auf.` : `${MODES[peek.mode]?.name ?? ''} auf ${isMap(peek.map) ? getMap(peek.map).name : 'einer Map'}. ${peek.names.length ? `Dabei: ${peek.names.join(', ')}` : 'Gerade ist niemand drin.'}`;
  const fixed = w === 'public' || mapsFor(pick.mode).length < 2 || pick.mode === 'tag'; $<HTMLButtonElement>('mapbtn').disabled = fixed; $('mapname').textContent = w === 'public' ? 'Map legt der Raum fest' : getMap(stage()).name; $('mapmore').hidden = fixed; $('mappic').hidden = w === 'public'; $('mappic').style.backgroundImage = mapPic(stage()); if (fixed && tab === 'maps') openTab('play');
  goLabel(); paintWhere();
}
/** Was heute dran ist und was man hier schon geschafft hat */
function soloNote() {
  const day = today(), d = pick.mode === 'tag' ? daily(day) : null, mode = d?.mode ?? pick.mode, b = me.d.best[bestKey(mode, stage(), S.primary, d ? day : undefined)];
  const what = d ? `Heute: ${MODES[mode].name} auf ${getMap(d.map).name}, ${d.twist.name}${mode === 'lauf' ? '' : `, ${WEAPONS[d.w].name}`}. ` : mode === 'ziele' ? `Du schießt mit: ${WEAPONS[S.primary].name}. ` : '';
  return `${what}${b ? `Dein Bestwert: ${valueText(mode, b[0])}, ${b[1] ? MEDALS[b[1]] : 'noch keine Medaille'}.` : 'Hier hast du noch keinen Bestwert.'}`;
}
const mapPic = (id: string) => `url(/maps/klein/${id}.webp)`;
function goLabel() { const there = place() === 'friends' && code() && peek?.mode ? peek : null; $('gowhat').textContent = game ? '' : MODES[there?.mode ?? pick.mode].name + (place() === 'public' ? '' : `, ${getMap(there && isMap(there.map) ? there.map : stage()).name}`); $('gotext').textContent = game ? 'Weiter' : place() !== 'friends' ? 'Spielen' : code() && (!peek || peek.mode) ? 'Beitreten' : 'Raum öffnen'; }
/** Hintergrund nachziehen, wenn der gewählte Modus eine andere Map braucht */
function behind() { if (!game && shown !== stage()) backdrop(); }
/** Wie viele Leute gerade in welchem Modus spielen */
let online: Record<string, number> = {};
const STAR = 'M12 2.5l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.7l-6.1 3.4 1.4-6.8L2.2 9.6l6.9-.8z';
/** Ein Modus zum Anklicken, mit Stern für die Favoriten */
function modeRow({ mode: m, tag }: Row, text: string, choose: (m: ModeId) => void) {
  const r = el('div', 'mode'), b = el('button') as HTMLButtonElement, s = el('button', 'star') as HTMLButtonElement, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  b.dataset.v = m; b.setAttribute('role', 'radio'); if (tag) b.append(el('small', '', tag)); b.append(el('b', '', MODES[m].name), el('span', '', text)); b.onclick = () => choose(m);
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', STAR); svg.append(p); s.append(svg); s.dataset.fav = m; s.onclick = () => { me.toggleFav(m); modeMarks(); };
  r.append(b, s); return r;
}
/** Auswahl, Sterne und Spielerzahlen auffrischen, ohne dass etwas verrutscht */
function modeMarks() {
  document.querySelectorAll<HTMLElement>('.mode [data-v]').forEach((b) => { const m = b.dataset.v!, c = online[m] ?? 0; b.setAttribute('aria-checked', String(m === pick.mode)); b.dataset.n = c ? `${c} online` : ''; });
  document.querySelectorAll<HTMLElement>('.star').forEach((s) => { const m = s.dataset.fav as ModeId, on = me.isFav(m); s.setAttribute('aria-pressed', String(on)); s.title = on ? 'Aus den Favoriten nehmen' : 'Zu den Favoriten'; s.setAttribute('aria-label', `${MODES[m].name}: ${s.title}`); });
}
function setMode(m: ModeId) { chosen = true; pick.mode = m; save(); modeMarks(); where(); behind(); }
/** Startseite: nur die paar Modi, die gerade am ehesten passen. Alle anderen liegen in der Schublade */
function home() {
  const day = today(), known = { place: pick.where, rounds: me.d.rounds, played: me.d.played, online, day, daily: !!me.d.best[bestKey('tag', '', 0, day)] };
  // Wer zum ersten Mal hier ist, hat noch nichts gewählt: dann gilt der Vorschlag
  let l = shelf(known, me.d.favs, pick.mode); if (!chosen && pick.mode !== l[0].mode) { pick.mode = l[0].mode; l = shelf(known, me.d.favs, pick.mode); }
  $('modes').style.setProperty('--n', String(l.length)); $('modes').replaceChildren(...l.map((r) => modeRow(r, MODES[r.mode].blurb, setMode))); modeMarks();
}
let group: ModeGroup = MODES[pick.mode].group;
function allModes() { $('allmodes').replaceChildren(...inGroup(group).map((mode) => modeRow({ mode, tag: '' }, SHORT[mode], (m) => { setMode(m); home(); openTab('play'); $('go').focus({ preventScroll: true }); }))); modeMarks(); }
const paintGroup = radios($('groups'), (Object.keys(GROUPS) as ModeGroup[]).map((g) => [g, GROUPS[g]]), () => group, (v) => { group = v as ModeGroup; allModes(); });
$('more').textContent = `Alle ${modeCount} Modi`;
/** Die Maps als Bilder. Darunter steht nur, was es dort noch zu finden gibt */
function mapList() {
  radios($('maps'), mapsFor(pick.mode).map((m) => [m, getMap(m).name]), stage, (v) => { pick.map = v as MapId; where(); behind(); if (innerWidth <= 820) openTab('play'); });
  $('maps').querySelectorAll('button').forEach((b) => { const m = b.dataset.v as MapId, d = getMap(m), i = el('i'), ducks = DUCKS[m].length; i.style.backgroundImage = mapPic(m); b.replaceChildren(i, el('b', '', d.name), el('span', '', !ducks ? '' : `${me.ducks(m)} von ${ducks} Enten${d.places ? `, ${me.places(m)} von ${d.places.length} geheimen Orten` : ''}`)); });
}
home();
// ---- Arsenal ----
const arsenal = new Arsenal(me, () => S.primary, (w) => { S.primary = w; save(); armName(); sendKit(); where(); }, () => sendKit(), (w) => play(w), () => sound.reload(true));
function sendKit() { game?.loadout(S.primary, me.d.look, me.kits); }
acc.onChange = showAccount;
function armName() { $('armname').textContent = WEAPONS[S.primary].name; }
armName(); showAccount();
let tune: number[] = [];
/** Beim Auswählen hört man die Waffe einmal. */
function play(i: number) { tune.forEach(clearTimeout); sound.start(); tune = beats(WEAPONS[i]).map((t) => window.setTimeout(() => sound.shot(i), t * 1000)); }
for (const [id, k, f] of [['bots', 'bots', (v: number) => (v ? String(v) : 'keine')], ['skill', 'skill', (v: number) => (v < 0.15 ? 'sehr leicht' : v < 0.4 ? 'leicht' : v < 0.65 ? 'normal' : v < 0.85 ? 'stark' : 'brutal')]] as const) {
  const i = $<HTMLInputElement>(id), o = i.previousElementSibling!; i.value = String(pick[k]); const p = () => { o.textContent = f(Number(i.value)); fill(i); }; i.oninput = () => { pick[k] = Number(i.value); p(); save(); }; p();
}

// ---- Einstellungen ----
let regfx = 0;
/** Neue Grafik sofort anwenden, damit man im Menü sieht, was sich ändert. */
function applyGfx() {
  save(); clearTimeout(regfx);
  regfx = window.setTimeout(() => {
    if (view.needsNewCanvas(S.gfx)) { view.dispose(); view = newView(); game?.setView(view); }
    if (game?.map) { view.load(game.map, game.world, gfxOf(S)); $('loading').hidden = view.ready; sound.rain(view.air.rain); } else backdrop();
  }, 60);
}
const paintPreset = radios($('presets'), (Object.keys(PRESETS) as Preset[]).map((p) => [p, PRESET_NAMES[p]]), () => S.preset, (v) => { S.preset = v as Preset; S.gfx = { ...PRESETS[v as Preset] }; gfxOptions(); picOptions(); applyGfx(); });
function select(label: string, opts: [string | number, string][], val: string | number, set: (v: string) => void) { const l = el('label', '', label), s = el('select') as HTMLSelectElement; for (const [v, t] of opts) { const o = el('option', '', t) as HTMLOptionElement; o.value = String(v); s.append(o); } s.value = String(val); s.onchange = () => set(s.value); l.append(s); return l; }
function range(label: string, a: number, b: number, st: number, val: number, f: (v: number) => string, set: (v: number) => void, live = true) { const l = el('label', '', label), w = el('div', 'rng'), i = el('input') as HTMLInputElement, o = el('output', '', f(val)); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = String(st); i.value = String(val); fill(i); i.oninput = () => { fill(i); o.textContent = f(Number(i.value)); if (live) set(Number(i.value)); }; if (!live) i.onchange = () => set(Number(i.value)); w.append(i, o); l.append(w); return l; }
function check(label: string, val: boolean, set: (v: boolean) => void) { const l = el('label', '', label), i = el('input') as HTMLInputElement; i.type = 'checkbox'; i.checked = val; i.onchange = () => set(i.checked); l.append(i); return l; }
function gfxOptions() {
  const g = S.gfx, own = <K extends keyof Gfx>(k: K, v: Gfx[K]) => { const post = hasPost(); S.gfx[k] = v; S.preset = 'eigen'; paintPreset(); if (hasPost() !== post || k === 'film' || k === 'bloom' || k === 'shafts') picOptions(); if (hasPost() !== post) gfxOptions(); applyGfx(); };
  const n = (k: 'shadows' | 'material' | 'textures' | 'ao' | 'water' | 'particles' | 'msaa' | 'grass' | 'soft' | 'relief' | 'mirror' | 'sky' | 'detail', label: string, o: [number, string][]) => select(label, o, g[k], (v) => own(k, Number(v) as never));
  const on = (k: 'film' | 'bloom' | 'shafts' | 'decor' | 'gi' | 'lights' | 'clouds' | 'autoScale' | 'sharp' | 'fog', label: string) => check(label, g[k], (v) => own(k, v));
  $('gfxopts').replaceChildren(
    el('h3', '', 'Leistung'),
    range('Auflösung', 0.25, 2, 0.05, g.scale, (v) => Math.round(v * 100) + ' %', (v) => own('scale', v), false),
    on('autoScale', 'Auflösung bei Rucklern senken'), on('sharp', 'Bei kleiner Auflösung scharf hochrechnen'),
    n('msaa', 'Kantenglättung', [[0, 'Aus'], [1, 'Weich (TAA)'], [4, '4x'], [8, '8x']]),
    el('h3', '', 'Licht und Schatten'),
    n('shadows', 'Schatten', [[0, 'Fest eingerechnet'], [1, 'Nur Map'], [2, 'Map und Figuren'], [3, 'Ultra (4096)']]),
    n('soft', 'Schattenkanten', [[0, 'Überall gleich'], [1, 'Weicher mit Abstand'], [2, 'Weicher mit Abstand, feiner']]),
    n('ao', 'Umgebungsschatten', [[0, 'Fest eingerechnet'], [1, 'Hoch'], [2, 'Ultra']]),
    on('gi', 'Farbe strahlt auf die Umgebung ab'), on('lights', 'Schüsse und Explosionen geben Licht'), on('clouds', 'Wolkenschatten'), on('shafts', 'Lichtstrahlen'), on('bloom', 'Leuchten'),
    el('h3', '', 'Welt'),
    n('material', 'Oberflächen', [[0, 'Einfach'], [1, 'Realistisch'], [2, 'Realistisch, feiner']]),
    n('relief', 'Tiefe in Steinen und Fugen', [[0, 'Aufgemalt'], [1, 'Räumlich'], [2, 'Räumlich mit Schatten']]),
    n('textures', 'Texturen', [[0, 'Aus'], [1, 'Niedrig'], [2, 'Hoch'], [3, 'Ultra']]),
    n('mirror', 'Spiegelungen auf dem Boden', [[0, 'Aus'], [1, 'Einfach'], [2, 'Hoch']]),
    n('water', 'Wasser', [[0, 'Einfach'], [1, 'Wellen'], [2, 'Echte Spiegelung']]),
    n('grass', 'Gras', [[0, 'Aus'], [1, 'Normal'], [2, 'Dicht'], [3, 'Sehr dicht']]),
    n('particles', 'Partikel', [[0, 'Wenig'], [1, 'Normal'], [2, 'Viel']]),
    n('sky', 'Himmel', [[0, 'Einfach'], [1, 'Wolken'], [2, 'Ziehende Wolken']]),
    ...(hasPost() ? [on('fog', 'Nebelschwaden')] : []),
    on('decor', 'Details an Gebäuden'), n('detail', 'Feine Bauteile', [[0, 'Aus'], [1, 'Wenige'], [2, 'Viele']]), on('film', 'Filmlook'),
  );
}
const hasPost = () => View.wantsPost(S.gfx);
/** Farbe und Linse: gilt für jede Stufe und bleibt, wenn man die Stufe wechselt. Regler ohne Wirkung werden weggelassen. */
function picOptions() {
  const p = S.pic, put = () => { view.look(S.pic, S.flash); save(); }, r = (k: Exclude<keyof Pic, 'style' | 'dof'>, label: string, a = 0, b = 2, f: (v: number) => string = (v) => Math.round(v * 100) + ' %') => range(label, a, b, 0.05, p[k], f, (v) => { p[k] = v; put(); });
  $('viewopts').replaceChildren(
    select('Farbstil', Object.entries(STYLES), p.style, (v) => { p.style = v as Style; put(); }),
    select('Tageszeit', Object.entries(DAYTIMES), S.time, (v) => { S.time = v as Daytime; applyGfx(); }),
    select('Wetter', Object.entries(WEATHERS), S.weather, (v) => { S.weather = v as Weather; applyGfx(); }),
    select('Bilder pro Sekunde', [[0, 'Ohne Grenze'], [30, 'Höchstens 30'], [60, 'Höchstens 60'], [90, 'Höchstens 90'], [120, 'Höchstens 120'], [144, 'Höchstens 144'], [240, 'Höchstens 240']], S.cap, (v) => { S.cap = Number(v); view.goal = S.cap || 60; save(); }),
  );
  const l = [r('bright', 'Helligkeit', 0.6, 1.6), r('contrast', 'Kontrast', 0.7, 1.4), r('sat', 'Farbkraft'), r('warm', 'Farbton', -1, 1, (v) => (Math.abs(v) < 0.03 ? 'neutral' : v < 0 ? 'kalt' : 'warm'))];
  if (hasPost()) {
    if (S.gfx.bloom) l.push(r('bloom', 'Stärke des Leuchtens')); l.push(r('haze', 'Dunst in der Ferne')); if (S.gfx.shafts) l.push(r('rays', 'Stärke der Lichtstrahlen')); l.push(r('vig', 'Dunkle Ecken'));
    if (S.gfx.film) l.push(r('sharp', 'Nachschärfen'), r('grain', 'Filmkorn'), r('fringe', 'Farbsaum am Rand'));
    l.push(r('blur', 'Bewegungsunschärfe', 0, 1, (v) => (v ? Math.round(v * 100) + ' %' : 'aus')), check('Hintergrund beim Zielen unscharf', p.dof, (v) => { p.dof = v; put(); }));
  } else l.push(el('p', 'note', 'Leuchten, Dunst, Bewegungsunschärfe und mehr gibt es ab der Stufe Hoch.'));
  $('picopts').replaceChildren(...l);
}
$('picreset').onclick = () => { S.pic = { ...PIC }; if (S.time !== 'map' || S.weather !== 'wechsel') { S.time = 'map'; S.weather = 'wechsel'; applyGfx(); } picOptions(); view.look(S.pic, S.flash); save(); };
picOptions();
gfxOptions();
const pc = (v: number) => Math.round(v * 100) + ' %';
function crosshair() { const c = $('cross'); c.style.setProperty('--k', S.crossColor); c.style.setProperty('--g', String(S.crossSize)); c.dataset.form = S.cross; }
crosshair();
const num = (v: number) => v.toFixed(2).replace('.', ',');
$('sndopts').replaceChildren(
  range('Lautstärke', 0, 1, 0.05, S.volume, pc, (v) => { S.volume = v; sound.volume(v); save(); }),
  range('Musik im Menü', 0, 1, 0.05, S.music, pc, (v) => { S.music = v; sound.start(); sound.musicVolume(v, !$('menu').hidden); save(); }),
  range('Umgebungsgeräusche', 0, 1, 0.05, S.air, pc, (v) => { S.air = v; sound.tune(S.space, v); save(); }),
  check('Raumklang für Kopfhörer', S.space, (v) => { S.space = v; sound.tune(v, S.air); save(); }),
);
$('gameopts').replaceChildren(
  el('h3', '', 'Fadenkreuz'),
  select('Form', [['kreuz', 'Kreuz'], ['punkt', 'Punkt'], ['beides', 'Kreuz und Punkt']], S.cross, (v) => { S.cross = v as typeof S.cross; crosshair(); save(); }),
  select('Farbe', [['#ffffff', 'Weiß'], ['#ffd02e', 'Gelb'], ['#5dff6b', 'Grün'], ['#4fe9ff', 'Türkis'], ['#ff5cc8', 'Pink']], S.crossColor, (v) => { S.crossColor = v; crosshair(); save(); }),
  range('Größe', 0.5, 2.5, 0.1, S.crossSize, pc, (v) => { S.crossSize = v; crosshair(); save(); }),
  el('h3', '', 'Anzeigen'),
  check('Schadenszahlen', S.dmgNumbers, (v) => { S.dmgNumbers = v; save(); }),
  check('Lauftempo', S.tempo, (v) => { S.tempo = v; tempo(); save(); }),
  check('FPS und Ping', S.fps, (v) => { S.fps = v; save(); }),
  check('Killcam nach dem Tod', S.killcam, (v) => { S.killcam = v; game?.camera(); save(); }),
  el('h3', '', 'Kamera und Effekte'),
  range('Sichtfeld', 70, 130, 1, S.fov, (v) => v + '°', (v) => { S.fov = v; save(); }),
  range('Kamera-Wackeln', 0, 1, 0.05, S.shake, pc, (v) => { S.shake = v; save(); }),
  range('Blitze und Aufleuchten', 0, 1, 0.05, S.flash, pc, (v) => { S.flash = v; view.look(S.pic, v); save(); }),
  check('Ragdolls', S.ragdoll, (v) => { S.ragdoll = v; view.corpses?.clear(); save(); }),
  select('Blut und Gore', [['2', 'Heftig'], ['1', 'Nur Blut'], ['0', 'Aus']], String(S.gore), (v) => { S.gore = Number(v) as typeof S.gore; view.corpses?.clear(); save(); }),
);
$('ctlopts').replaceChildren(
  range(input.touch ? 'Tempo beim Umsehen' : 'Maus-Tempo', 0.1, 4, 0.05, S.sens, num, (v) => { S.sens = v; save(); }), range('Tempo beim Zielen', 0.2, 2, 0.05, S.aimSens, num, (v) => { S.aimSens = v; save(); }),
  ...(input.touch ? [] : [check('Vollbild beim Spielen', S.full, (v) => { S.full = v; save(); }), el('h3', '', 'Tasten')]),
);
function tempo() { $('speed').hidden = !S.tempo; }
tempo(); $('keys').hidden = input.touch;
$('tricks').replaceChildren(...TRICKS.map(([a, t]) => { const p = el('p'); p.append(el('b', '', a), el('span', '', t)); return p; }));
/** Wartet gerade eine Zeile auf ihre neue Taste? Dann bricht das hier ab */
let stopKey = () => {};
function keyRows() {
  $('keys').replaceChildren(...(Object.keys(ACTIONS) as Action[]).map((a) => {
    const r = el('div', 'row', ACTIONS[a][1]), b = el('button', S.keys[a] ? '' : 'leer', keyName(S.keys[a])) as HTMLButtonElement; r.append(b);
    b.onclick = () => {
      stopKey(); b.textContent = 'Taste drücken'; b.classList.add('wait');
      const done = () => { removeEventListener('keydown', take, true); stopKey = () => {}; keyRows(); }, take = (e: KeyboardEvent) => {
        e.preventDefault(); e.stopImmediatePropagation();
        // Liegt die Taste schon woanders, tauschen die beiden. Sonst täte eine Taste zwei Dinge auf einmal
        if (e.code && e.code !== 'Escape') { const o = (Object.keys(ACTIONS) as Action[]).find((k) => k !== a && S.keys[k] === e.code); if (o) S.keys[o] = S.keys[a]; S.keys[a] = e.code; save(); }
        done(); $('keys').querySelectorAll('button')[Object.keys(ACTIONS).indexOf(a)].focus();
      };
      stopKey = done; addEventListener('keydown', take, true);
    };
    return r;
  }), keyReset(), el('p', 'note', `Linke Maustaste schießt, rechte zielt, Mausrad wechselt die Waffe, Seitentasten lösen den Dash aus. ${canGuard ? 'Strg + W würde sonst den Tab schließen. Im Vollbild fängt Cranker das ab, lass es also an.' : 'Dein Browser schließt bei Strg + W den Tab und Cranker kann das nicht abfangen, er fragt nur vorher nach. Rutsch hier besser mit C, das geht immer.'}`));
}
function keyReset() { const b = el('button', '', 'Tasten zurücksetzen') as HTMLButtonElement; b.onclick = () => { stopKey(); for (const a of Object.keys(ACTIONS) as Action[]) S.keys[a] = ACTIONS[a][0]; save(); keyRows(); }; return b; }
keyRows(); void readCaps().then(keyRows);

// ---- Spiel starten ----
// Sicherheitsnetz für Strg + W: mitten in der Runde fragt der Browser nach, statt den Tab zu schließen
addEventListener('beforeunload', (e) => { if (game && input.locked && !input.touch) e.preventDefault(); });
const error = (t: string) => ($('error').textContent = t);
function showMenu(on: boolean) { $('menu').hidden = !on; $('hud').hidden = on; $('touch').hidden = on || !input.touch; $('quit').hidden = !on || !game; document.body.classList.toggle('pause', !!game); $('room').hidden = !on || !game; if (on) { if (!game) home(); where(); roomPanel(); } levelName(); sound.music(on && !game); if (!on && tab !== 'play') openTab('play'); }
function leave(why = '') {
  // Nach einem Abbruch steht der Raum schon bereit, ein Klick reicht
  if (game && !game.local && game.room && (why || !game.lobby?.open)) { pick.where = 'friends'; codeBox.value = game.room; shared(); }
  game?.close(); game = null; if (!input.touch && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); hud.spawned(); hud.quiet(); input.unlock(); showMenu(true); backdrop(); error(why); if (place() === 'friends') lookUp(true); }
input.onLock = (l) => showMenu(!l);
$('quit').onclick = () => leave();

/** Im Netz gibt es die Modi für einen allein nicht: dann auf einen normalen umstellen */
function shared() { if (!isSolo(pick.mode)) return; pick.mode = 'ffa'; home(); }
async function start() {
  const b = $<HTMLButtonElement>('go'); error(''); sound.start();
  const friends = place() === 'friends';
  if (!game && friends && !myName()) { if (tab !== 'play') openTab('play'); error('Gib dir noch einen Namen, damit deine Freunde dich erkennen.'); name.focus(); return; }
  if (!game && friends && code() && code().length < 4) { if (tab !== 'play') openTab('play'); error('Der Raum-Code braucht mindestens 4 Zeichen.'); codeBox.focus(); return; }
  let fresh = false, copied = false; if (!game && friends && !code()) { fresh = true; codeBox.value = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join(''); void navigator.clipboard?.writeText(link(codeBox.value)).then(() => (copied = true), () => {}); }
  if (input.touch) void document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
  // Erst die Maus, dann das Vollbild: das Vollbild verbraucht den Klick, danach gäbe der Browser die Maus nicht mehr her
  const locked = input.lock(document.body).then(async (ok) => { if (ok && !input.touch && S.full) await guardKeys(); return ok; });
  if (!game) {
    b.disabled = true; let slow = 0;
    try {
      // Geht das Verbinden schnell, sieht man davon nichts
      if (place() !== 'local') slow = window.setTimeout(() => { const at = friends ? (peek?.mode ? peek.map : stage()) : null; lader.show(at && isMap(at) ? getMap(at) : null, MODES[friends && peek?.mode ? peek.mode : pick.mode], 'Raum wird gesucht'); }, 450);
      else lader.mode(MODES[pick.mode]);
      if (place() !== 'local' && (await outdated())) { reload(friends ? code() : ''); return; }
      const conn = place() !== 'local' ? await onlineConn({ name: myName(), token: S.token, primary: S.primary, look: me.d.look, kits: me.kits, room: friends ? code() : null, mode: pick.mode, map: friends ? stage() : null, fill: Math.min(10, pick.bots + 1), skill: pick.skill }) : localConn(tagged(pals.tag, myName()) || 'Du', S.primary, stage(), pick.mode, pick.skill, pick.mode === 'royale' ? ROYALE - 1 : pick.bots, me.d.look, me.kits, !!acc.me?.admin);
      game = new Game(conn, view, input, hud, sound, S, new Feats(me, sound, S, input.touch)); game.onEnd = (w) => leave(w); let noted: ModeId | null = null; game.onRoom = () => { const m = game?.lobby?.mode; if (m && m !== noted) { noted = m; me.playing(m); } if (!$('menu').hidden) roomPanel(); };
      game.onBuild = (map, mode, go) => { clearTimeout(slow); lader.show(getMap(map), MODES[mode]); afterPaint(go); };
      game.onLoad = () => { clearTimeout(slow); shown = g.map.id as MapId; if (view.ready) lader.hide(); else lader.building = true; };
      const g = game; g.onUpdate = () => reload(g.room);
      if (friends) { history.replaceState(null, '', `?raum=${code()}`); if (fresh) hud.note(copied ? 'Raum offen. Der Link für deine Freunde ist kopiert' : `Raum ${code()} ist offen. ${input.touch ? 'Im Menü' : 'Mit Esc'} kannst du den Link kopieren`, 7); }
      if (!input.locked) showMenu(true);
    } catch (e) { clearTimeout(slow); if (view.ready) lader.hide(); else lader.building = true; if (fresh) codeBox.value = ''; input.unlock(); error(e instanceof Error ? e.message : 'Das hat nicht geklappt'); showMenu(true); b.disabled = false; return; }
    b.disabled = false;
  }
  if (!(await locked)) { error('Der Browser gibt die Maus noch nicht frei. Warte eine Sekunde und klick noch mal.'); showMenu(true); }
}
// ---- Freunde ----
const pals = new Social(acc, {
  online: () => net, shown: () => tab === 'pals', place: () => ({ room: game && !game.local ? game.room : '', mode: game?.mode ?? '' }),
  join: (p) => joinPal(p), signIn: () => openTab('acc'), note: (t) => { if (game) hud.note(t, 3); }, changed: () => { crewKey = ''; if (game) roomPanel(); },
});
/** Zu einem Freund in den Raum, auch mitten aus einer eigenen Runde heraus */
function joinPal(p: Pal) { if (game) leave(); if (tab !== 'play') openTab('play'); pick.where = 'friends'; if (p.mode) pick.mode = p.mode; shared(); codeBox.value = p.room; peek = null; where(); void start(); }
$('go').onclick = () => void start();
input.bindTouch($('pad'), $('knob'), document.querySelectorAll('#touch button'));

// ---- Raum: wer da ist, was als Nächstes kommt ----
const link = (c: string) => `${location.origin}/?raum=${c}`;
/** Neue Spielversion: frisch laden und den Raum gleich wieder anbieten */
function reload(room: string) { try { sessionStorage.setItem('cranker.neu', '1'); } catch { /* egal */ } game?.close(); game = null; me.save(); acc.flush(); save(); location.replace(room ? link(room) : location.origin + '/'); }
const invite = q.get('raum'); if (invite) codeBox.value = invite.toUpperCase().slice(0, 12);
$('invite').onclick = () => {
  if (!game) return; const url = link(game.room), done = (t: string) => { $('invite').textContent = t; setTimeout(() => ($('invite').textContent = 'Link kopieren'), 2500); };
  if (input.touch && navigator.share) { void navigator.share({ title: 'Cranker', text: 'Komm in meinen Raum', url }).catch(() => {}); return; }
  void navigator.clipboard.writeText(url).then(() => done('Kopiert'), () => error(url));
};
const next = { mode: 'ffa' as ModeId, map: mapsFor('ffa')[0], fill: 6, skill: 0.3 }; let built = '', crewKey = '';
function roomPanel() {
  const g = game, r = g?.lobby, st = g?.state; if (!g || !r || !st) { $('room').hidden = true; return; } $('room').hidden = $('menu').hidden;
  const boss = r.host === g.id, folk = st.players.filter((p) => !p.bot && !isMob(p.look)), host = folk.find((p) => p.id === r.host), mine = st.players.find((p) => p.id === g.id), sides = MODES[g.mode].teams && MODES[g.mode].sides[0].name === 'Rot';
  $('roomname').textContent = g.local ? MODES[g.mode].name : r.open ? 'Öffentlicher Raum' : `Raum ${g.room}`; $('invite').hidden = g.local; $('crew').hidden = g.local;
  const ck = JSON.stringify([r.host, sides, folk.map((p) => [p.id, p.name, p.idle, p.color])]); if (ck !== crewKey) { crewKey = ck; $('crew').replaceChildren(...folk.map((p) => { const l = el('li', p.id === g.id ? 'me' : '', p.name), t = [p.id === r.host ? 'Gastgeber' : '', p.idle && p.id !== g.id ? 'im Menü' : ''].filter(Boolean).join(', '); if (sides) l.style.borderColor = '#' + p.color.toString(16).padStart(6, '0'); if (t) l.append(el('span', '', t)); const a = p.acc; if (a && acc.me && a !== acc.me.id && !pals.isFriend(a)) { const b = el('button', '', 'Als Freund hinzufügen') as HTMLButtonElement; b.onclick = () => { b.disabled = true; void pals.do('add', { id: a }).then((ok) => { if (!ok) b.disabled = false; }); }; l.append(b); } return l; })); }
  $('swap').hidden = !sides || !!st.over || !mine; if (mine) $('swap').textContent = `Zu ${MODES[g.mode].sides[1 - mine.team]?.name ?? ''} wechseln`;
  $('roomvote').hidden = !r.vote.length; $('roomvote').replaceChildren(...voteButtons(r.vote, g.ballot, g.vote));
  $('restart').hidden = !boss; $('hostopts').hidden = !boss;
  $('roomnote').textContent = boss ? (g.local ? '' : 'Du bist Gastgeber. Nach jeder Runde stimmen alle ab, was als Nächstes kommt.') : r.open ? 'Nach jeder Runde stimmen alle über die Map ab.' : `Nach jeder Runde stimmt ihr ab. ${host?.name ?? 'Der Gastgeber'} kann jederzeit etwas anderes starten.`;
  // Nur neu bauen, wenn sich wirklich etwas geändert hat, sonst klappt einem die Auswahl unter der Maus zu
  const key = [boss, r.mode, r.map, r.fill, r.skill, g.room].join(); if (!boss || key === built) return; built = key;
  Object.assign(next, { mode: r.mode, map: isMap(r.map) ? r.map : pick.map, fill: r.fill, skill: r.skill });
  const maps = select('Map', [], '', (v) => (next.map = v as MapId)), bots: HTMLElement[] = [], fits = () => { const l = mapsFor(next.mode), s = maps.querySelector('select')!; s.replaceChildren(...l.map((m) => new Option(getMap(m).name, m))); s.value = next.map = mapFor(next.mode, next.map); maps.hidden = l.length < 2 || next.mode === 'tag'; for (const b of bots) b.hidden = isSolo(next.mode); bots[0]?.querySelector('input')?.dispatchEvent(new Event('input')); };
  bots.push(range('Mit Bots auffüllen', 1, g.local ? 12 : 10, 1, next.fill, (v) => (v === 1 ? 'aus' : `bis ${next.mode === 'royale' ? ROYALE : v}`), (v) => (next.fill = v)), range('Stärke der Bots', 0, 1, 0.05, next.skill, pc, (v) => (next.skill = v))); fits(); $('hostopts').replaceChildren(modeSelect(fits, g.local), maps, ...bots);
}
/** Modi nach Gruppen sortiert, so findet man in der langen Liste etwas */
function modeSelect(then: () => void, alone: boolean) { const l = select('Modus', [], '', (v) => { next.mode = v as ModeId; then(); }), s = l.querySelector('select')!; const put = (label: string, l: ModeId[]) => { if (!l.length) return; const o = document.createElement('optgroup'); o.label = label; o.append(...l.map((m) => new Option(MODES[m].name, m))); s.append(o); }; put('Favoriten', me.d.favs.filter((m) => alone || !isSolo(m))); for (const g of Object.keys(GROUPS) as ModeGroup[]) if (g !== 'solo' || alone) put(GROUPS[g], inGroup(g)); s.value = next.mode; return l; }
$('restart').onclick = () => { game?.say({ t: 'start', ...next }); void start(); };
$('swap').onclick = () => { game?.say({ t: 'team' }); void start(); };
// Browser erlauben Ton erst nach der ersten Berührung
addEventListener('pointerdown', () => { sound.start(); sound.music(!$('menu').hidden && !game); }, { once: true });
// Klänge holen, sobald das Menü steht, und jeden Knopf hörbar machen
setTimeout(() => sound.preload(), 1200);
const knob = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('button, select, summary, input[type=checkbox], input[type=range]') : null); let over: HTMLElement | null = null;
addEventListener('pointerdown', (e) => { if (knob(e.target) && !input.locked) sound.ui(true); }, true);
addEventListener('pointerover', (e) => { const b = e.pointerType === 'mouse' && !input.locked ? knob(e.target) : null; if (b && b !== over) sound.ui(false); over = b; }, { passive: true });
addEventListener('pagehide', () => { me.save(); acc.flush(); });
const saidWhere = (localStorage.getItem('cranker.pick') ?? '').includes('"where"');
try { if (sessionStorage.getItem('cranker.neu')) { sessionStorage.removeItem('cranker.neu'); error('Cranker wurde gerade erneuert. Ein Klick und du bist wieder dabei.'); } } catch { /* egal */ }
if (isMode(q.get('modus'))) { pick.mode = q.get('modus') as ModeId; chosen = true; home(); }
/** Nach dem Server sehen. War er beim Öffnen gerade nicht zu erreichen, später noch ein paarmal probieren */
const wish = pick.where; let tries = 0, asking = false;
async function connect() {
  if (net || asking) return; asking = true; const ok = await onlineAvailable(); asking = false; net = ok; $('accbtn').hidden = $('friendbtn').hidden = !ok; if (ok) void acc.start();
  $('where').querySelectorAll<HTMLButtonElement>('[data-v=friends], [data-v=public]').forEach((x) => (x.disabled = !ok)); $('netinfo').textContent = ok ? '' : 'Der Server ist gerade nicht zu erreichen. Mit Bots geht es trotzdem.';
  if (!ok) { pick.where = 'local'; if (tries < 4) setTimeout(() => void connect(), 5000 * 3 ** tries++); where(); return; }
  if (!game) { if (invite) { pick.where = 'friends'; shared(); } else pick.where = saidWhere ? wish : 'public'; home(); behind(); }
  void crowd(); if (invite && !game) lookUp(true); else where();
}
void connect(); addEventListener('online', () => void connect());
/** Zeigt an den Modi, wo gerade jemand spielt. Höchstens eine Anfrage pro Minute und nur im Menü. */
let asked = 0;
async function crowd() {
  // Nur beim ersten Mal den Vorschlag neu rechnen, später würde die Liste unter der Maus springen
  const first = !asked; asked = performance.now(); online = await playing(); if (first && !game && tab === 'play') { home(); where(); behind(); } else modeMarks();
}
setInterval(() => { if (asked && !game && !document.hidden && performance.now() - asked > 60000) void crowd(); }, 5000);
where();

// ---- Hauptschleife ----
let due = 0, last = performance.now(), fpsT = 0, frames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  // Grenze für die Bildrate: zu frühe Bilder auslassen. Ein bisschen Spiel, weil der Bildschirm nie ganz genau taktet
  // Im Menü reichen 60, auch auf schnellen Bildschirmen: das spart Strom und hält den Rechner für die Runde kühl
  const cap = game ? S.cap : Math.min(S.cap || 60, 60);
  if (cap) { const step = 1000 / cap; if (now < due - 1.5) return; due = Math.max(due, now - step) + step; }
  const dt = Math.min(0.25, Math.max(0.0005, (now - last) / 1000)); last = now;
  if (game) game.frame(dt);
  if (!view.ready) lader.rest(view.part); if (!game && shown && view.filled) {
    orbit += dt * 0.045; const c = view.cam; c.fov = 58; c.updateProjectionMatrix(); c.position.set(Math.sin(orbit) * 27, 12.5, Math.cos(orbit) * 19); c.lookAt(0, 1.5, 0);
    if (innerWidth > 820) c.rotateY(0.24);
    if (tab === 'shop') pose(dt); else if (tab === 'arms') bench(dt);
    view.render(dt);
  }
  frames++; fpsT += dt; if (fpsT > 0.5) { $('fps').hidden = !S.fps; if (S.fps) $('fps').textContent = `${Math.round(frames / fpsT)} FPS, ${view.calls} Aufrufe, ${Math.round(view.tris / 1000)}k Dreiecke${game && !game.local ? `, Ping ${game.ping} ms` : ''}`; frames = 0; fpsT = 0; }
}
addEventListener('resize', () => view.resize());
void document.fonts.load('20px "Bowlby One"').finally(() => {
  // Erst das Menü zeigen, dann die Map bauen: so ist auch auf Ultra sofort etwas da
  showMenu(true); $('start').remove(); backdrop(); requestAnimationFrame(frame);
});
if (import.meta.env.DEV || q.has('test')) Object.assign(window, { cranker: { backdrop, gfx: () => gfxOf(S), getMap, input, S, me, acc, pals, arsenal, get game() { return game; }, get view() { return view; }, start } });
