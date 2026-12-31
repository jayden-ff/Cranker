import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-700.css';
import './style.css';
import { World } from '../shared/collision';
import { getMap, isMap, MAP_IDS, type MapId } from '../shared/maps';
import { GROUPS, isMode, MODES, MODE_IDS, type ModeGroup, type ModeId } from '../shared/modes';
import { PRIMARIES, WEAPONS, type Weapon } from '../shared/weapons';
import { Sound } from './audio';
import { badgeArt, BADGES } from './badges';
import { backOf, BACKS, cleanLook, HEADS, headOf, OUTFITS, outfitOf, packLook } from '../shared/looks';
import { Feats } from './feats';
import { Game } from './game';
import { el, Hud } from './hud';
import { canGuard, guardKeys, Input } from './input';
import { leaderboard, localConn, onlineAvailable, onlineConn, playing } from './net';
import { Profile } from './profile';
import { View } from './render/view';
import { ACTIONS, keyName, loadSettings, PRESETS, PRESET_NAMES, saveSettings, type Action, type Gfx, type Preset } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search);
const S = loadSettings();
const forced = q.get('grafik') as Preset | null;
if (forced && PRESETS[forced]) { S.preset = forced; S.gfx = { ...PRESETS[forced] }; }

const pick = { online: false, mode: 'ffa' as ModeId, map: MAP_IDS[0] as MapId, bots: 7, skill: 0.25 };
try { const p = JSON.parse(localStorage.getItem('cranker.pick') ?? '{}'); if (isMode(p.mode)) pick.mode = p.mode; if (isMap(p.map)) pick.map = p.map; if (p.bots >= 1 && p.bots <= 11) pick.bots = p.bots; if (p.skill >= 0 && p.skill <= 1) pick.skill = p.skill; } catch { /* Standard */ }

const me = new Profile(), sound = new Sound(), input = new Input(S), hud = new Hud();
let view = newView(), game: Game | null = null, shown: MapId | null = null, orbit = 0.6;
sound.volume(S.volume); sound.musicVolume(S.music, false);

function newView() { const c = document.createElement('canvas'); $('stage').replaceChildren(c); const v = new View(c, S.gfx); v.onReady = () => ($('loading').hidden = true); return v; }
let stand = getMap(pick.map).spawns[0];
function backdrop() { const m = getMap(pick.map), w = new World(m.solids, ...m.area); view.load(m, w, S.gfx);
  // Für die Profil: der Startpunkt mit dem weitesten freien Blick
  let far = 0; for (const s of m.spawns) { const d = w.ray(s.x, s.y + 1.4, s.z, -Math.sin(s.yaw), 0, -Math.cos(s.yaw), 40).t; if (d > far) { far = d; stand = s; } }
  view.gun.root.visible = false; $('loading').hidden = view.ready; shown = pick.map; document.body.style.setProperty('--akzent', m.accent); }

// ---- Menü ----
const save = () => { saveSettings(S); try { localStorage.setItem('cranker.pick', JSON.stringify(pick)); } catch { /* egal */ } };
function radios(box: HTMLElement, items: [string, string, string?][], get: () => string, set: (v: string) => void) {
  const paint = () => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === get())));
  if (items.length) box.replaceChildren(...items.map(([v, a, b]) => { const e = el('button') as HTMLButtonElement; e.dataset.v = v; e.setAttribute('role', 'radio'); if (b) e.append(el('b', '', a), el('span', '', b)); else e.textContent = a; return e; }));
  box.onclick = (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && !b.disabled) { set(b.dataset.v!); paint(); save(); } };
  paint(); return paint;
}
/** Eine Schublade links; derselbe Knopf schließt sie wieder. */
const TITLES: Record<string, string> = { shop: 'Profil', arms: 'Waffe', top: 'Rangliste', gfx: 'Grafik', ctl: 'Steuerung' };
let tab = 'play';
function openTab(t: string) {
  tab = t === tab ? 'play' : t; const open = tab !== 'play'; $('sheet').hidden = !open; document.body.classList.toggle('open', open); document.body.classList.toggle('shop', tab === 'shop' && !game); if (tab === 'shop') shop(); else view.show(null); $('sheettitle').textContent = TITLES[tab] ?? '';
  document.querySelectorAll('[data-tab][aria-expanded]').forEach((o) => o.setAttribute('aria-expanded', String((o as HTMLElement).dataset.tab === tab)));
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== tab));
  if (tab === 'top') void ranking();
}
document.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => (t.onclick = () => openTab(t.dataset.tab!)));

// ---- Profil ----
function looks(id: string, list: typeof HEADS, at: () => number, set: (i: number) => void) {
  const box = $(id); box.replaceChildren(...list.map((l, i) => { const b = el('button', '', l.name) as HTMLButtonElement, open = me.level >= l.level; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(at() === i)); b.disabled = !open; if (!open) b.append(el('span', '', `Level ${l.level}`)); b.onclick = () => { set(i); me.save(); game?.loadout(S.primary, me.d.look); sound.reload(true); shop(); $(id).querySelectorAll('button')[i].focus(); }; return b; }));
}
function levelName() { $('levelname').textContent = `Level ${me.level}`; }
function shop() {
  levelName(); const d = me.d, bar = $('xp'); (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${me.part.toFixed(3)})`; bar.lastElementChild!.textContent = `Level ${me.level}, ${Math.floor(me.part * 100)} % bis zum nächsten`;
  $('jobs').replaceChildren(...me.jobs.map((j) => { const r = el('div', 'xpbar job'), f = el('i'); f.style.transform = `scaleX(${(j.n / j.of).toFixed(3)})`; r.append(f, el('span', '', j.text), el('b', '', `${j.n} von ${j.of}`)); return r; }));
  const wear = (head: number, back: number, outfit: number) => (d.look = packLook(head, back, outfit)), l = d.look;
  looks('heads', HEADS, () => headOf(d.look), (i) => wear(i, backOf(l), outfitOf(l))); looks('outfits', OUTFITS, () => outfitOf(d.look), (i) => wear(headOf(l), backOf(l), i)); looks('backs', BACKS, () => backOf(d.look), (i) => wear(headOf(l), i, outfitOf(l)));
  $('badgewall').replaceChildren(...Object.entries(BADGES).map(([t, b]) => { const n = d.badges[t] ?? 0, e = el('div', n ? '' : 'leer'); e.append(badgeArt(t), el('span', '', n > 1 ? `${n}x ${t}` : t), el('small', '', b.how)); return e; }));
  const row = (a: string, b: string | number) => { const r = el('div', 'row', a); r.append(el('output', '', String(b))); return r; };
  $('stats').replaceChildren(row('Runden, davon gewonnen', `${d.rounds}, ${d.wins}`), row('Abschüsse und Tode', `${d.kills}, ${d.deaths}`), row('Kopftreffer', d.heads || '0'), row('Weiteste Zombie-Welle', d.wave || '0'), row('Beste Serie', d.streak || '0'), row('Trefferquote', d.shots ? `${Math.min(100, Math.round(d.hits / d.shots * 100))} %` : 'noch keine'));
}
levelName();
/** Die eigene Figur steht an einem Startpunkt und dreht sich, die Kamera schaut auf den freien Teil neben der Schublade. */
let turn = 0;
function pose(dt: number) {
  turn += dt * 0.7; const s = stand, c = view.cam, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), x = s.x + fx * 1.6, z = s.z + fz * 1.6, w = $('sheet').offsetWidth;
  view.show({ look: cleanLook(me.d.look), color: parseInt(getMap(pick.map).accent.slice(1), 16), x, y: s.y, z, yaw: s.yaw + turn });
  c.fov = 40; c.updateProjectionMatrix(); const tall = w >= innerWidth * 0.9, far = 4.2; if (tall) { c.fov = 68; c.updateProjectionMatrix(); } c.position.set(x + fx * far, s.y + 1.75, z + fz * far); c.lookAt(x, s.y + 1.05, z);
  if (tall) c.rotateX(0.37); else c.rotateY(Math.atan((w / innerWidth) * Math.tan(c.fov * Math.PI / 360) * c.aspect));
}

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
const name = $<HTMLInputElement>('name'); name.value = S.name; name.oninput = () => { S.name = name.value.trim(); save(); };
const paintWhere = radios($('where'), [], () => (pick.online ? 'online' : 'local'), (v) => { pick.online = v === 'online'; where(); });
$('roomcode').oninput = () => where();
function where() {
  const z = pick.mode === 'zombies'; $('botfield').hidden = z; $('where').querySelector('[data-v=local]')!.textContent = z ? 'Allein' : 'Übung mit Bots';
  $('localopt').hidden = pick.online; $('onlineopt').hidden = !pick.online; $('maps').dataset.note = pick.online && !$<HTMLInputElement>('roomcode').value.trim() ? 'Online legt der Raum die Map fest' : getMap(pick.map).blurb; paintWhere();
}
/** Immer nur eine Gruppe von Modi zeigen, sonst passt die Liste nicht auf den Bildschirm */
let group: ModeGroup = MODES[pick.mode].group;
function modeList() {
  const l = MODE_IDS.filter((m) => MODES[m].group === group); $('modes').style.setProperty('--n', String(Math.max(6, l.length)));
  radios($('modes'), l.map((m) => [m, MODES[m].name, MODES[m].blurb]), () => pick.mode, (v) => { pick.mode = v as ModeId; where(); });
}
modeList();
const paintGroup = radios($('groups'), (Object.keys(GROUPS) as ModeGroup[]).map((g) => [g, GROUPS[g]]), () => group, (v) => { group = v as ModeGroup; if (MODES[pick.mode].group !== group) pick.mode = MODE_IDS.find((m) => MODES[m].group === group)!; modeList(); where(); crowdMarks(); });
radios($('maps'), MAP_IDS.map((m) => [m, getMap(m).name]), () => pick.map, (v) => { pick.map = v as MapId; where(); if (!game && shown !== pick.map) backdrop(); });
radios($('guns'), PRIMARIES.map((i) => [String(i), WEAPONS[i].name, WEAPONS[i].hint]), () => String(S.primary), (v) => { S.primary = Number(v); game?.loadout(S.primary, me.d.look); armName(); play(S.primary); });
function armName() { $('armname').textContent = WEAPONS[S.primary].name; }
armName();
/** Schusszeiten in der ersten Sekunde Dauerfeuer, genau wie stepGun sie taktet. */
function beats(w: Weapon) { const l: number[] = []; for (let t = 0, n = 0; t < 1 && n < w.mag; n++) { l.push(t); t += w.burst && (n + 1) % w.burst.n ? w.burst.gap : w.rate; } return l; }
$('guns').querySelectorAll('button').forEach((b) => {
  const w = WEAPONS[Number(b.dataset.v)], t = el('i', 'tape');
  for (const s of beats(w)) { const h = el('i'); h.style.left = (s * 96 + 1).toFixed(1) + '%'; h.style.height = Math.round(5 + Math.min(1, w.damage * w.pellets / 105) * 23) + 'px'; t.append(h); }
  b.append(t);
});
let tune: number[] = [];
/** Beim Auswählen hört man die Waffe einmal. */
function play(i: number) { tune.forEach(clearTimeout); sound.start(); tune = beats(WEAPONS[i]).map((t) => window.setTimeout(() => sound.shot(i, 0.7), t * 1000)); }
for (const [id, k, f] of [['bots', 'bots', String], ['skill', 'skill', (v: number) => (v < 0.15 ? 'sehr leicht' : v < 0.4 ? 'leicht' : v < 0.65 ? 'normal' : v < 0.85 ? 'stark' : 'brutal')]] as const) {
  const i = $<HTMLInputElement>(id), o = i.previousElementSibling!; i.value = String(pick[k]); const p = () => { o.textContent = f(Number(i.value)); fill(i); }; i.oninput = () => { pick[k] = Number(i.value); p(); save(); }; p();
}

// ---- Einstellungen ----
let regfx = 0;
/** Neue Grafik sofort anwenden, damit man im Menü sieht, was sich ändert. */
function applyGfx() {
  save(); clearTimeout(regfx);
  regfx = window.setTimeout(() => {
    if (view.needsNewCanvas(S.gfx)) { view.dispose(); view = newView(); game?.setView(view); }
    if (game?.map) view.load(game.map, game.world, S.gfx); else backdrop();
  }, 60);
}
const paintPreset = radios($('presets'), (Object.keys(PRESETS) as Preset[]).map((p) => [p, PRESET_NAMES[p]]), () => S.preset, (v) => { S.preset = v as Preset; S.gfx = { ...PRESETS[v as Preset] }; gfxOptions(); applyGfx(); });
function select(label: string, opts: [string | number, string][], val: string | number, set: (v: string) => void) { const l = el('label', '', label), s = el('select') as HTMLSelectElement; for (const [v, t] of opts) { const o = el('option', '', t) as HTMLOptionElement; o.value = String(v); s.append(o); } s.value = String(val); s.onchange = () => set(s.value); l.append(s); return l; }
function range(label: string, a: number, b: number, st: number, val: number, f: (v: number) => string, set: (v: number) => void, live = true) { const l = el('label', '', label), w = el('div', 'rng'), i = el('input') as HTMLInputElement, o = el('output', '', f(val)); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = String(st); i.value = String(val); fill(i); i.oninput = () => { fill(i); o.textContent = f(Number(i.value)); if (live) set(Number(i.value)); }; if (!live) i.onchange = () => set(Number(i.value)); w.append(i, o); l.append(w); return l; }
function check(label: string, val: boolean, set: (v: boolean) => void) { const l = el('label', '', label), i = el('input') as HTMLInputElement; i.type = 'checkbox'; i.checked = val; i.onchange = () => set(i.checked); l.append(i); return l; }
function gfxOptions() {
  const g = S.gfx, own = <K extends keyof Gfx>(k: K, v: Gfx[K]) => { S.gfx[k] = v; S.preset = 'eigen'; paintPreset(); applyGfx(); };
  const n = (k: 'shadows' | 'material' | 'textures' | 'ao' | 'water' | 'particles' | 'msaa' | 'grass', label: string, o: [number, string][]) => select(label, o, g[k], (v) => own(k, Number(v) as never));
  $('gfxopts').replaceChildren(
    range('Auflösung', 0.25, 2, 0.05, g.scale, (v) => Math.round(v * 100) + ' %', (v) => own('scale', v), false),
    check('Auflösung bei Rucklern senken', g.autoScale, (v) => own('autoScale', v)),
    n('shadows', 'Schatten', [[0, 'Fest eingerechnet'], [1, 'Nur Map'], [2, 'Map und Figuren'], [3, 'Ultra (4096)']]),
    n('material', 'Oberflächen', [[0, 'Einfach'], [1, 'Realistisch'], [2, 'Realistisch mit Spiegelpfützen']]),
    n('textures', 'Texturen', [[0, 'Aus'], [1, 'Niedrig'], [2, 'Hoch'], [3, 'Ultra']]),
    n('msaa', 'Kantenglättung', [[0, 'Aus'], [1, 'Weich (TAA)'], [4, '4x'], [8, '8x']]),
    n('ao', 'Umgebungsschatten', [[0, 'Fest eingerechnet'], [1, 'Hoch'], [2, 'Ultra']]),
    n('water', 'Wasser', [[0, 'Einfach'], [1, 'Wellen'], [2, 'Echte Spiegelung']]),
    n('particles', 'Partikel', [[0, 'Wenig'], [1, 'Normal'], [2, 'Viel']]),
    n('grass', 'Gras', [[0, 'Aus'], [1, 'Normal'], [2, 'Dicht']]),
    check('Filmlook', g.film, (v) => own('film', v)), check('Leuchten', g.bloom, (v) => own('bloom', v)), check('Lichtstrahlen', g.shafts, (v) => own('shafts', v)), check('Details an Gebäuden', g.decor, (v) => own('decor', v)),
    check('FPS anzeigen', S.fps, (v) => { S.fps = v; save(); }),
  );
}
gfxOptions();
const pc = (v: number) => Math.round(v * 100) + ' %';
function crosshair() { const c = $('cross'); c.style.setProperty('--k', S.crossColor); c.style.setProperty('--g', String(S.crossSize)); c.dataset.form = S.cross; }
crosshair();
$('ctlopts').replaceChildren(
  check('Vollbild beim Spielen', S.full, (v) => { S.full = v; save(); }),
  range('Maus-Tempo', 0.1, 4, 0.05, S.sens, (v) => v.toFixed(2).replace('.', ','), (v) => { S.sens = v; save(); }), range('Tempo beim Zielen', 0.2, 2, 0.05, S.aimSens, (v) => v.toFixed(2).replace('.', ','), (v) => { S.aimSens = v; save(); }),
  select('Fadenkreuz', [['kreuz', 'Kreuz'], ['punkt', 'Punkt'], ['beides', 'Kreuz und Punkt']], S.cross, (v) => { S.cross = v as typeof S.cross; crosshair(); save(); }),
  select('Farbe des Fadenkreuzes', [['#ffffff', 'Weiß'], ['#ffd02e', 'Gelb'], ['#5dff6b', 'Grün'], ['#4fe9ff', 'Türkis'], ['#ff5cc8', 'Pink']], S.crossColor, (v) => { S.crossColor = v; crosshair(); save(); }),
  range('Größe des Fadenkreuzes', 0.5, 2.5, 0.1, S.crossSize, pc, (v) => { S.crossSize = v; crosshair(); save(); }),
  range('Sichtfeld', 70, 130, 1, S.fov, (v) => v + '°', (v) => { S.fov = v; save(); }), range('Musik im Menü', 0, 1, 0.05, S.music, pc, (v) => { S.music = v; sound.start(); sound.musicVolume(v, !$('menu').hidden); save(); }), range('Lautstärke', 0, 1, 0.05, S.volume, pc, (v) => { S.volume = v; sound.volume(v); save(); }), range('Kamera-Wackeln', 0, 1, 0.05, S.shake, pc, (v) => { S.shake = v; save(); }), range('Blitze und Aufleuchten', 0, 1, 0.05, S.flash, pc, (v) => { S.flash = v; save(); }), check('Schadenszahlen', S.dmgNumbers, (v) => { S.dmgNumbers = v; save(); }),
);
$('tricks').replaceChildren(...([
  ['Abpraller', 'Dash gegen eine Wand: du prallst ab und bekommst Energie zurück. Schau nach oben, dann geht es höher.'],
  ['Stampfer', 'In der Luft auf Rutschen drücken: du stampfst runter. Gleich danach springen schleudert dich hoch, ein Dash nach vorn.'],
  ['Drehung', 'Dreh dich im Flug um dich selbst. Ab einer halben Drehung lädt das deine Energie.'],
  ['Turbo', 'Fünf verschiedene Tricks am Stück: vier Sekunden mehr Tempo, und die Energie lädt sich schneller.'],
] as const).map(([a, t]) => { const p = el('p'); p.append(el('b', '', a), el('span', '', t)); return p; }));
$('keys').replaceChildren(...(Object.keys(ACTIONS) as Action[]).map((a) => {
  const r = el('div', 'row', ACTIONS[a][1]), b = el('button', '', keyName(S.keys[a])) as HTMLButtonElement; r.append(b);
  b.onclick = () => { b.textContent = 'Taste drücken'; b.classList.add('wait'); addEventListener('keydown', (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') S.keys[a] = e.code; b.textContent = keyName(S.keys[a]); b.classList.remove('wait'); save(); }, { once: true, capture: true }); };
  return r;
}), el('p', 'note', `Linke Maustaste schießt, rechte zielt, Mausrad wechselt die Waffe, Seitentasten lösen den Dash aus. ${canGuard ? 'Strg + W würde sonst den Tab schließen. Im Vollbild fängt Cranker das ab, lass es also an.' : 'Dein Browser schließt bei Strg + W den Tab und Cranker kann das nicht abfangen, er fragt nur vorher nach. Rutsch hier besser mit C, das geht immer.'}`));

// ---- Spiel starten ----
// Sicherheitsnetz für Strg + W: mitten in der Runde fragt der Browser nach, statt den Tab zu schließen
addEventListener('beforeunload', (e) => { if (game && input.locked && !input.touch) e.preventDefault(); });
const error = (t: string) => ($('error').textContent = t);
function showMenu(on: boolean) { $('menu').hidden = !on; $('hud').hidden = on; $('touch').hidden = on || !input.touch; $('quit').hidden = !on || !game; $('golabel').textContent = game ? 'Weiter' : 'Spielen'; document.body.classList.toggle('pause', !!game); $('invite').hidden = !on || !game || game.local; levelName(); sound.music(on && !game); if (!on && tab !== 'play') openTab('play'); }
function leave(why = '') { game?.close(); game = null; if (!input.touch && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); hud.spawned(); input.unlock(); backdrop(); showMenu(true); error(why); }
input.onLock = (l) => showMenu(!l);
$('quit').onclick = () => leave();

async function start() {
  const b = $<HTMLButtonElement>('go'); error(''); sound.start();
  if (input.touch) void document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
  // Erst die Maus, dann das Vollbild: das Vollbild verbraucht den Klick, danach gäbe der Browser die Maus nicht mehr her
  const locked = input.lock(document.body).then(async (ok) => { if (ok && !input.touch && S.full) await guardKeys(); return ok; });
  if (!game) {
    b.disabled = true;
    try {
      const code = $<HTMLInputElement>('roomcode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (pick.online && code && code.length < 4) throw new Error('Der Raum-Code braucht mindestens 4 Zeichen');
      const conn = pick.online ? await onlineConn(S.name, S.token, S.primary, pick.mode, code || null, code ? pick.map : null, me.d.look) : localConn(S.name || 'Du', S.primary, pick.map, pick.mode, pick.skill, pick.bots, me.d.look);
      game = new Game(conn, view, input, hud, sound, S, new Feats(me, sound, S, input.touch)); game.onEnd = (w) => leave(w);
    } catch (e) { input.unlock(); error(e instanceof Error ? e.message : 'Das hat nicht geklappt'); showMenu(true); b.disabled = false; return; }
    b.disabled = false;
  }
  if (!(await locked)) { error('Der Browser gibt die Maus noch nicht frei. Warte eine Sekunde und klick noch mal.'); showMenu(true); }
}
$('go').onclick = () => void start();
input.bindTouch($('pad'), $('knob'), document.querySelectorAll('#touch button'));

const invite = q.get('raum'); if (invite) $<HTMLInputElement>('roomcode').value = invite.toUpperCase().slice(0, 12);
$('newroom').onclick = () => { $<HTMLInputElement>('roomcode').value = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join(''); where(); };
$('invite').onclick = () => {
  if (!game) return; const url = `${location.origin}/?raum=${game.room}&modus=${game.mode}`, done = (t: string) => { $('invite').textContent = t; setTimeout(() => ($('invite').textContent = 'Einladungslink kopieren'), 2500); };
  void navigator.clipboard.writeText(url).then(() => done('Kopiert, jetzt verschicken'), () => error(url));
};
// Browser erlauben Ton erst nach der ersten Berührung
addEventListener('pointerdown', () => { sound.start(); sound.music(!$('menu').hidden && !game); }, { once: true });
addEventListener('pagehide', () => me.save());
if (isMode(q.get('modus'))) { pick.mode = q.get('modus') as ModeId; group = MODES[pick.mode].group; modeList(); paintGroup(); }
void onlineAvailable().then((ok) => { const b = $('where').querySelector<HTMLButtonElement>('[data-v=online]')!; b.disabled = !ok; $('netinfo').textContent = ok ? '' : 'Online geht, sobald das Spiel auf Cloudflare läuft.'; $('netinfo').hidden = ok; if (ok) { pick.online = true; void crowd(); } where(); });
/** Zeigt an den Modi, wo gerade jemand spielt. Höchstens eine Anfrage pro Minute und nur im Menü. */
let asked = 0, online: Record<string, number> = {};
async function crowd() {
  asked = performance.now(); online = await playing(); crowdMarks();
}
function crowdMarks() {
  $('modes').querySelectorAll<HTMLElement>('button').forEach((b) => { const c = online[b.dataset.v!] ?? 0; b.dataset.n = c ? `${c} online` : ''; });
}
setInterval(() => { if (asked && !game && !document.hidden && performance.now() - asked > 60000) void crowd(); }, 5000);
where();

// ---- Hauptschleife ----
let last = performance.now(), fpsT = 0, frames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, Math.max(0.0005, (now - last) / 1000)); last = now;
  if (game) game.frame(dt);
  if (!game && shown) {
    orbit += dt * 0.045; const c = view.cam; c.fov = 58; c.updateProjectionMatrix(); c.position.set(Math.sin(orbit) * 27, 12.5, Math.cos(orbit) * 19); c.lookAt(0, 1.5, 0);
    if (innerWidth > 820) c.rotateY(0.24);
    if (tab === 'shop') pose(dt);
    view.render(dt);
  }
  frames++; fpsT += dt; if (fpsT > 0.5) { $('fps').hidden = !S.fps; if (S.fps) $('fps').textContent = `${Math.round(frames / fpsT)} FPS, ${view.calls} Aufrufe, ${Math.round(view.tris / 1000)}k Dreiecke`; frames = 0; fpsT = 0; }
}
addEventListener('resize', () => view.resize());
void document.fonts.load('20px "Bowlby One"').finally(() => {
  // Erst das Menü zeigen, dann die Map bauen: so ist auch auf Ultra sofort etwas da
  showMenu(true); $('loading').hidden = false; requestAnimationFrame(() => setTimeout(() => { backdrop(); requestAnimationFrame(frame); }));
});
if (import.meta.env.DEV || q.has('test')) Object.assign(window, { cranker: { input, S, get game() { return game; }, get view() { return view; }, start } });
