export interface Gfx {
  /** Renderauflösung relativ zum Bildschirm */
  scale: number;
  autoScale: boolean;
  /** Kleiner gezeichnete Bilder mit scharfen Kanten hochrechnen statt weich aufziehen (nur ohne Kantenglättung und Nachbearbeitung) */
  sharp: boolean;
  shadows: 0 | 1 | 2 | 3;
  material: 0 | 1 | 2;
  textures: 0 | 1 | 2 | 3;
  ao: 0 | 1 | 2;
  /** Schattenkanten: 0 scharf, 1 weich, je weiter der Schatten fällt, 2 dasselbe feiner und mit Schatten in kleinsten Ritzen */
  soft: 0 | 1 | 2;
  /** Tiefe in Steinen und Fugen: 0 aufgemalt, 1 räumlich, 2 räumlich mit eigenem Schatten */
  relief: 0 | 1 | 2;
  /** Farbe strahlt von beleuchteten Flächen auf ihre Umgebung ab */
  gi: boolean;
  /** Schüsse, Explosionen und Leuchtgeschosse erhellen die Umgebung */
  lights: boolean;
  /** Schatten der Wolken ziehen über die Map */
  clouds: boolean;
  bloom: boolean;
  shafts: boolean;
  /** Farbstimmung, Schärfe, Korn und Farbsaum am Rand */
  film: boolean;
  grass: 0 | 1 | 2 | 3;
  /** 1: TAA (aus mehreren Bildern zusammengesetzt), 4 und 8: Mehrfach-Abtastung */
  msaa: 0 | 1 | 4 | 8;
  water: 0 | 1 | 2;
  particles: 0 | 1 | 2;
  decor: boolean;
  /** Nasse und glatte Böden spiegeln die Szene: 0 nur der Himmel, 1 in halber Auflösung, 2 voll */
  mirror: 0 | 1 | 2;
  /** Nebel zieht in Schwaden durch die Luft statt als gleichmäßiger Dunst. Zusammen mit `shafts` fallen Licht und Schatten hinein */
  fog: boolean;
  /** Himmel: 0 Farbverlauf, 1 räumliche Wolken, die stehen, 2 räumliche Wolken, die ziehen */
  sky: 0 | 1 | 2;
  /** Feine Bauteile an Wänden, Kisten und Trägern: 0 keine, 1 die großen, 2 alle */
  detail: 0 | 1 | 2;
  /** Tageszeit und Wetter gehören nicht zur Stufe */
  time?: Daytime; weather?: Weather;
}
export const WEATHERS = { wechsel: 'Wechselt', map: 'Wie die Map', klar: 'Klar', regen: 'Regen', gewitter: 'Gewitter', nebel: 'Nebel', schnee: 'Schnee', sturm: 'Sandsturm' } as const;
export type Weather = keyof typeof WEATHERS;
export const DAYTIMES = { map: 'Wie die Map', morgen: 'Morgen', mittag: 'Mittag', abend: 'Abend', nacht: 'Nacht', grau: 'Bewölkt' } as const;
export type Daytime = keyof typeof DAYTIMES;
export type Preset = 'potato' | 'niedrig' | 'mittel' | 'hoch' | 'ultra' | 'extrem';
export const PRESETS: Record<Preset, Gfx> = {
  potato: { scale: 0.5, autoScale: true, sharp: false, shadows: 0, material: 0, textures: 0, ao: 0, soft: 0, relief: 0, gi: false, lights: false, clouds: false, bloom: false, shafts: false, film: false, grass: 0, msaa: 0, water: 0, particles: 0, decor: false, mirror: 0, fog: false, sky: 0, detail: 0 },
  niedrig: { scale: 0.75, autoScale: true, sharp: true, shadows: 0, material: 0, textures: 1, ao: 0, soft: 0, relief: 0, gi: false, lights: false, clouds: false, bloom: false, shafts: false, film: false, grass: 0, msaa: 0, water: 0, particles: 1, decor: true, mirror: 0, fog: false, sky: 1, detail: 0 },
  mittel: { scale: 1, autoScale: true, sharp: true, shadows: 1, material: 1, textures: 1, ao: 0, soft: 0, relief: 0, gi: false, lights: false, clouds: true, bloom: false, shafts: false, film: false, grass: 0, msaa: 4, water: 1, particles: 1, decor: true, mirror: 0, fog: false, sky: 1, detail: 0 },
  hoch: { scale: 1, autoScale: true, sharp: true, shadows: 2, material: 1, textures: 2, ao: 1, soft: 0, relief: 0, gi: false, lights: true, clouds: true, bloom: true, shafts: false, film: true, grass: 1, msaa: 1, water: 1, particles: 2, decor: true, mirror: 1, fog: true, sky: 2, detail: 1 },
  ultra: { scale: 1, autoScale: true, sharp: true, shadows: 3, material: 2, textures: 3, ao: 2, soft: 1, relief: 1, gi: true, lights: true, clouds: true, bloom: true, shafts: true, film: true, grass: 2, msaa: 1, water: 2, particles: 2, decor: true, mirror: 2, fog: true, sky: 2, detail: 2 },
  extrem: { scale: 1.25, autoScale: true, sharp: true, shadows: 3, material: 2, textures: 3, ao: 2, soft: 2, relief: 2, gi: true, lights: true, clouds: true, bloom: true, shafts: true, film: true, grass: 3, msaa: 1, water: 2, particles: 2, decor: true, mirror: 2, fog: true, sky: 2, detail: 2 },
};
export const PRESET_NAMES: Record<Preset, string> = { potato: 'Potato', niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch', ultra: 'Ultra', extrem: 'Extrem' };

/** Bildeinstellungen: wirken sofort und auf jeder Stufe, ohne die Map neu aufzubauen. 1 heißt normal. */
export interface Pic {
  style: Style; bright: number; contrast: number; sat: number; /** -1 kalt bis 1 warm */ warm: number;
  bloom: number; haze: number; rays: number; sharp: number; grain: number; vig: number; fringe: number;
  /** Bewegungsunschärfe, 0 aus */ blur: number; /** Hintergrund beim Zielen unscharf */ dof: boolean;
}
export const STYLES = { normal: 'Normal', kraeftig: 'Kräftig', warm: 'Sommer', kalt: 'Eisig', retro: 'Alte Kamera', duester: 'Düster', neon: 'Neon', comic: 'Comic', grau: 'Schwarz-Weiß' } as const;
export type Style = keyof typeof STYLES;
export const PIC: Pic = { style: 'normal', bright: 1, contrast: 1, sat: 1, warm: 0, bloom: 1, haze: 1, rays: 1, sharp: 1, grain: 1, vig: 1, fringe: 1, blur: 0, dof: false };

export const ACTIONS = {
  vor: ['KeyW', 'Vorwärts'], zurueck: ['KeyS', 'Rückwärts'], links: ['KeyA', 'Links'], rechts: ['KeyD', 'Rechts'],
  sprung: ['Space', 'Springen'], rutschen: ['ControlLeft', 'Rutschen / Ducken'], stoss: ['ShiftLeft', 'Dash'],
  lehnenL: ['KeyQ', 'Nach links lehnen'], lehnenR: ['KeyE', 'Nach rechts lehnen'],
  laden: ['KeyR', 'Nachladen'], waffe1: ['Digit1', 'Hauptwaffe'], waffe2: ['Digit2', 'Zweitwaffe'], ansehen: ['KeyF', 'Benutzen, Waffe ansehen'], tafel: ['Tab', 'Punktetafel'],
} as const;
export type Action = keyof typeof ACTIONS;

export interface Settings {
  name: string; token: string; primary: number;
  preset: Preset | 'eigen'; gfx: Gfx; pic: Pic; time: Daytime; weather: Weather; /** Höchstens so viele Bilder pro Sekunde, 0 ohne Grenze */ cap: number;
  fov: number; sens: number; aimSens: number; volume: number; music: number; /** Lautstärke der Umgebung */ air: number; /** Ortung für Kopfhörer: auch oben, unten, vorn und hinten */ space: boolean; cross: 'kreuz' | 'punkt' | 'beides'; crossColor: string; crossSize: number; /** Kamera-Wackeln und Rückstoß im Bild, 0 bis 1 */ shake: number; /** Mündungsfeuer und Aufleuchten bei Treffern, 0 bis 1 */ flash: number; dmgNumbers: boolean; /** nach dem Tod die Sicht des Gegners zeigen */ killcam: boolean; /** Ausgeschaltete fallen als Ragdoll um */ ragdoll: boolean; /** 0 aus, 1 nur Blut, 2 auch abgetrennte Körperteile */ gore: 0 | 1 | 2; fps: boolean; /** Lauftempo in der Anzeige */ tempo: boolean;
  /** Beim Spielen ins Vollbild gehen, nur dort lässt sich Strg + W abfangen */
  full: boolean;
  keys: Record<Action, string>;
  /** Stand der Standardtasten, mit dem die Belegung gespeichert wurde */
  keyVer: number;
}

const KEY_VER = 2;
/** Was auf den Tasten wirklich steht: KeyZ ist auf einer deutschen Tastatur das Y. Kennt bisher nur Chrome und Verwandte */
let caps: { get(code: string): string | undefined } | null = null;
export const readCaps = async () => { try { caps = (await (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.()) ?? null; } catch { /* dann eben die Namen von unten */ } };
const NAMES: Record<string, string> = { ShiftLeft: 'Shift links', ShiftRight: 'Shift rechts', ControlLeft: 'Strg links', ControlRight: 'Strg rechts', AltLeft: 'Alt', AltRight: 'Alt Gr', Space: 'Leertaste', Enter: 'Eingabe', Backspace: 'Löschen', CapsLock: 'Feststelltaste', ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts' };
export const keyName = (c: string) => NAMES[c] ?? (c ? caps?.get(c)?.toUpperCase() ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Ziffernblock ') : 'nicht belegt');

/** Alte Standardtasten auf die neuen umziehen. Was jemand selbst belegt hat, bleibt und hat Vorrang. */
export function moveKeys(old: Partial<Record<Action, string>>, ver: number): Record<Action, string> {
  const keys = Object.fromEntries(Object.entries(ACTIONS).map(([k, v]) => [k, v[0]])) as Record<Action, string>;
  // Wer die Taste schon anders belegt hat, behält sie
  if (!old.ansehen && Object.values(old).includes(keys.ansehen)) keys.ansehen = '';
  if (ver >= KEY_VER) return { ...keys, ...old };
  const was: Partial<Record<Action, string>> = { rutschen: 'ShiftLeft', stoss: 'KeyE' }, out = { ...keys, ...old }, fresh: Action[] = ['rutschen', 'stoss', 'lehnenL', 'lehnenR'];
  const move = fresh.filter((a) => !old[a] || old[a] === was[a]), own = (Object.keys(out) as Action[]).filter((a) => !move.includes(a)).map((a) => out[a]);
  for (const a of move) out[a] = own.includes(keys[a]) ? '' : keys[a];
  // Rutschen und Dash braucht jeder: ist die neue Taste vergeben, nimm die alte oder die nächste freie
  for (const a of ['rutschen', 'stoss'] as const) if (!out[a]) out[a] = [was[a]!, 'KeyC', 'KeyF', 'KeyV', 'KeyX'].find((c) => !Object.values(out).includes(c)) ?? '';
  return out;
}

const KEY = 'cranker.v1';

function guess(): Preset {
  const cores = navigator.hardwareConcurrency || 4;
  const touch = matchMedia('(pointer: coarse)').matches;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = (gl && String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) || '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* egal */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'potato';
  if (touch) return cores >= 8 ? 'niedrig' : 'potato';
  if (/RTX|RX [6-9]\d{3}|Apple M\d (Pro|Max|Ultra)/i.test(gpu)) return 'hoch';
  if (/GTX|Radeon|Apple|Arc/i.test(gpu)) return 'mittel';
  return cores <= 4 ? 'potato' : 'niedrig';
}

/** Gespeicherte Werte prüfen, damit eine alte oder kaputte Datei kein schwarzes Bild macht */
export function cleanPic(raw: unknown): Pic {
  const o = { ...PIC } as Record<string, unknown>, r = (raw ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(PIC)) if (typeof r[k] === typeof v && (typeof v !== 'number' || Number.isFinite(r[k]))) o[k] = r[k];
  if (!Object.hasOwn(STYLES, o.style as string)) o.style = 'normal'; return o as unknown as Pic;
}
/** Grafikstufe samt Tageszeit und Wetter, so wie die Ansicht sie braucht */
export const gfxOf = (s: Settings): Gfx => ({ ...s.gfx, time: s.time, weather: s.weather });

export function loadSettings(): Settings {
  let raw: Partial<Settings> = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* neu anfangen */ }
  const preset = raw.preset ?? guess();
  if (typeof raw.shake === 'boolean') raw.shake = raw.shake ? 1 : 0; // ältere Version: nur an oder aus
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    name: '', primary: 0, fov: 100, sens: 1, aimSens: 0.8, volume: 0.6, music: 0.5, air: 0.5, space: true, cross: 'kreuz', crossColor: '#ffffff', crossSize: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, dmgNumbers: true, killcam: true, ragdoll: true, gore: 2, fps: false, tempo: false, full: true, cap: 0, ...raw, pic: cleanPic(raw.pic), time: raw.time && Object.hasOwn(DAYTIMES, raw.time) ? raw.time : 'map', weather: raw.weather && Object.hasOwn(WEATHERS, raw.weather) ? raw.weather : 'wechsel',
    token: raw.token ?? (crypto.randomUUID?.() ?? ''),
    preset, gfx: preset === 'eigen' ? { ...PRESETS.mittel, ...raw.gfx } : { ...PRESETS[preset] }, keys: moveKeys(raw.keys ?? {}, raw.keyVer ?? 1), keyVer: KEY_VER,
  };
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privater Modus */ } }
