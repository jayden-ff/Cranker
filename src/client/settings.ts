export interface Gfx {
  /** Renderauflösung relativ zum Bildschirm */
  scale: number;
  autoScale: boolean;
  shadows: 0 | 1 | 2 | 3;
  material: 0 | 1 | 2;
  textures: 0 | 1 | 2 | 3;
  ao: 0 | 1 | 2;
  bloom: boolean;
  shafts: boolean;
  /** Farbstimmung, Schärfe, Korn und Farbsaum am Rand */
  film: boolean;
  grass: 0 | 1 | 2;
  /** 1: TAA (aus mehreren Bildern zusammengesetzt), 4 und 8: Mehrfach-Abtastung */
  msaa: 0 | 1 | 4 | 8;
  water: 0 | 1 | 2;
  particles: 0 | 1 | 2;
  decor: boolean;
}
export type Preset = 'potato' | 'niedrig' | 'mittel' | 'hoch' | 'ultra';
export const PRESETS: Record<Preset, Gfx> = {
  potato: { scale: 0.5, autoScale: true, shadows: 0, material: 0, textures: 0, ao: 0, bloom: false, shafts: false, film: false, grass: 0, msaa: 0, water: 0, particles: 0, decor: false },
  niedrig: { scale: 0.75, autoScale: true, shadows: 0, material: 0, textures: 1, ao: 0, bloom: false, shafts: false, film: false, grass: 0, msaa: 0, water: 0, particles: 1, decor: true },
  mittel: { scale: 1, autoScale: true, shadows: 1, material: 1, textures: 1, ao: 0, bloom: false, shafts: false, film: false, grass: 0, msaa: 4, water: 1, particles: 1, decor: true },
  hoch: { scale: 1, autoScale: true, shadows: 2, material: 1, textures: 2, ao: 1, bloom: true, shafts: false, film: true, grass: 1, msaa: 1, water: 1, particles: 2, decor: true },
  ultra: { scale: 1, autoScale: true, shadows: 3, material: 2, textures: 3, ao: 2, bloom: true, shafts: true, film: true, grass: 2, msaa: 1, water: 2, particles: 2, decor: true },
};
export const PRESET_NAMES: Record<Preset, string> = { potato: 'Potato', niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch', ultra: 'Ultra' };

export const ACTIONS = {
  vor: ['KeyW', 'Vorwärts'], zurueck: ['KeyS', 'Rückwärts'], links: ['KeyA', 'Links'], rechts: ['KeyD', 'Rechts'],
  sprung: ['Space', 'Springen'], rutschen: ['ControlLeft', 'Rutschen / Ducken'], stoss: ['ShiftLeft', 'Dash'],
  lehnenL: ['KeyQ', 'Nach links lehnen'], lehnenR: ['KeyE', 'Nach rechts lehnen'],
  laden: ['KeyR', 'Nachladen'], waffe1: ['Digit1', 'Hauptwaffe'], waffe2: ['Digit2', 'Zweitwaffe'], ansehen: ['KeyF', 'Waffe ansehen'], tafel: ['Tab', 'Punktetafel'],
} as const;
export type Action = keyof typeof ACTIONS;

export interface Settings {
  name: string; token: string; primary: number;
  preset: Preset | 'eigen'; gfx: Gfx;
  fov: number; sens: number; aimSens: number; volume: number; music: number; cross: 'kreuz' | 'punkt' | 'beides'; crossColor: string; crossSize: number; /** Kamera-Wackeln und Rückstoß im Bild, 0 bis 1 */ shake: number; /** Mündungsfeuer und Aufleuchten bei Treffern, 0 bis 1 */ flash: number; dmgNumbers: boolean; fps: boolean;
  /** Beim Spielen ins Vollbild gehen, nur dort lässt sich Strg + W abfangen */
  full: boolean;
  keys: Record<Action, string>;
  /** Stand der Standardtasten, mit dem die Belegung gespeichert wurde */
  keyVer: number;
}

const KEY_VER = 2;
export const keyName = (c: string) => (c ? c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift links').replace('Space', 'Leertaste').replace('ControlLeft', 'Strg links').replace(/^Arrow/, 'Pfeil ') : 'nicht belegt');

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

export function loadSettings(): Settings {
  let raw: Partial<Settings> = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* neu anfangen */ }
  const preset = raw.preset ?? guess();
  if (typeof raw.shake === 'boolean') raw.shake = raw.shake ? 1 : 0; // ältere Version: nur an oder aus
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    name: '', primary: 0, fov: 100, sens: 1, aimSens: 0.8, volume: 0.6, music: 0.5, cross: 'kreuz', crossColor: '#ffffff', crossSize: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, dmgNumbers: true, fps: false, full: true, ...raw,
    token: raw.token ?? (crypto.randomUUID?.() ?? ''),
    preset, gfx: preset === 'eigen' ? { ...PRESETS.mittel, ...raw.gfx } : { ...PRESETS[preset] }, keys: moveKeys(raw.keys ?? {}, raw.keyVer ?? 1), keyVer: KEY_VER,
  };
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privater Modus */ } }
