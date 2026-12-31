import { Builder, type MapDef } from './builder';

const ROOF = 0x8a8f9c, BRICK = 0xa5594a, SAND = 0xd8b894, BLUE = 0x5b7391, PLUM = 0x7d5670, STEEL = 0x6f7986, WOOD = 0xa8754a, WHITE = 0xdadde2, ORANGE = 0xe57a3a, TEAL = 0x2f8f8f;
const LIT = 0xffd08a, COOL = 0xbfe2ff, PINK = 0xff5f9e;

/** Hausdächer am Abend. Zwischen den Häusern geht es tief runter, man springt oder nimmt die Stege. */
export function daecher(): MapDef {
  const b = new Builder(), D = 30;
  // Haus in der Mitte mit Hubschrauberplatz
  b.box(0, 0, 20, 14, -D, D - 0.02, 'ziegel', BRICK); b.box(0, 0, 19.2, 13.2, -0.02, 0.02, 'beton', ROOF);
  b.box(0, 0, 9, 9, 0, 1.2, 'beton', 0x707a88); b.box(0, 0, 5.4, 0.7, 1.2, 0.03, 'putz', WHITE); for (const x of [-2.4, 2.4]) b.box(x, 0, 0.7, 5.4, 1.2, 0.035, 'putz', WHITE);
  b.zone(0, 0, 4.6, 1.2); b.zone(-24, 2, 4.8); b.zone(24, -2, 4.8);

  /** Erleuchtete Fenster an einer Hauswand, ein Teil bleibt dunkel */
  const lights = (m: Builder, x: number, z: number, w: number, rot: number, top: number) => {
    for (let r = 0; r < 5; r++) for (let k = -w / 2 + 1.6, i = 0; k < w / 2 - 1; k += 2.7, i++) { if ((i * 7 + r * 5 + Math.round(w)) % 4 === 0) continue; m.deco({ kind: 'neon', x: x + (rot % 2 ? 0 : k), z: z + (rot % 2 ? k : 0), y: top - 2.6 - r * 3.1, w: 1.2, h: 1.6, rot, color: (i + r * 3) % 5 ? LIT : COOL, text: 'fenster' }); }
  };

  b.both((m) => {
    m.ramp(-6.5, 2.6, 4, 2.6, 0, 1.2, 0, 'stahl', STEEL);
    m.box(-7.8, -5, 2.4, 2, 0, 1.3, 'blech', WHITE); m.deco({ kind: 'luefter', x: -7.8, y: 1.3, z: -5, s: 1 }); m.box(3, -6.2, 5, 0.5, 0, 0.9, 'putz', SAND); m.box(7.4, -4.4, 1.6, 3, 0, 2.4, 'ziegel', BRICK);
    lights(m, -2, -7.03, 16, 2, 0); lights(m, -10.03, 0, 14, 3, 0);
    // Westhaus: lang und breit
    m.box(-24, -7.5, 19, 39, -D, D - 0.02, 'putz', SAND); m.box(-24, -7.5, 18.2, 38.2, -0.02, 0.02, 'beton', ROOF);
    m.box(-33.3, -7.5, 0.4, 39, 0, 1, 'putz', SAND); m.box(-24, -26.8, 19, 0.4, 0, 1, 'putz', SAND);
    m.box(-14.7, -9, 0.4, 8, 0, 0.9, 'putz', SAND); m.box(-14.7, 9.6, 0.4, 4.6, 0, 0.9, 'putz', SAND);
    lights(m, -14.47, -7.5, 36, 1, 0);
    // Aufbau mit Terrasse, darunter kann man durch
    m.box(-25, -21, 12, 9, 4, 0.4, 'holz', WOOD); for (const x of [-30.6, -25, -19.4]) for (const z of [-25, -17]) m.box(x, z, 0.5, 0.5, 0, 4, 'stahl', STEEL);
    m.ramp(-25, -11.5, 3, 10, 0, 4.4, 3, 'holz', WOOD); m.box(-29.2, -16.7, 3.4, 0.25, 4.4, 0.9, 'holz', TEAL); m.box(-21.2, -16.7, 4, 0.25, 4.4, 0.9, 'holz', TEAL);
    m.box(-27.4, -22.6, 2.2, 2.2, 4.4, 1.2, 'holz', ORANGE); m.box(-28, -21, 5, 0.6, 0, 2.6, 'ziegel', BRICK); m.box(-21, -20, 0.6, 4, 0, 2.6, 'ziegel', BRICK);
    m.deco({ kind: 'lichterkette', x: -25, y: 6.6, z: -16.8, w: 12, color: 0xffc36a }); for (const x of [-30.9, -19.1]) m.box(x, -16.8, 0.14, 0.14, 4.4, 2.3, 'stahl', STEEL);
    // Nordhaus: höher, mit Treppenhaus und Wasserturm
    m.box(0, -19.5, 22, 15, -D, D + 2.18, 'putz', PLUM); m.box(0, -19.5, 21.2, 14.2, 2.18, 0.02, 'beton', ROOF); lights(m, 0, -11.97, 20, 0, 2.2); lights(m, -11.03, -19.5, 14, 3, 2.2); lights(m, 11.03, -19.5, 14, 1, 2.2);
    m.box(0, -26.8, 22, 0.4, 2.2, 1, 'putz', PLUM); m.box(-6.5, -12.2, 8, 0.4, 2.2, 0.9, 'putz', PLUM);
    m.box(4, -22.5, 6, 5, 2.2, 2.4, 'ziegel', BRICK); m.box(-0.3, -20.6, 2.4, 2.4, 2.2, 1.2, 'holz', WOOD); m.box(8.4, -16, 2.2, 3, 2.2, 1.3, 'blech', WHITE); m.deco({ kind: 'luefter', x: 8.4, y: 3.5, z: -16, s: 1 });
    m.clip(-6.8, -19, 3.4, 2.2, 5.5); m.deco({ kind: 'wasserturm', x: -6.8, y: 2.2, z: -19, s: 1.9, h: 3.2, color: WOOD }); m.box(1, -15.2, 4, 0.6, 2.2, 1.2, 'ziegel', BRICK);
    // Stege: über dem Abgrund und an der Rückseite entlang
    m.ramp(-12.75, -14.6, 5.5, 2.4, 0, 2.2, 0, 'holz', WOOD); m.box(-9, -23.6, 20.4, 1.8, 4.1, 0.3, 'stahl', STEEL); m.box(-9, -24.4, 20.4, 0.1, 5.2, 0.1, 'stahl', ORANGE);
    m.ramp(7, -9.4, 2.4, 5.4, 0, 2.2, 3, 'holz', WOOD); m.box(-12.25, 3, 5.4, 2.2, -0.25, 0.3, 'holz', WOOD);
    // Südwesthaus: etwas tiefer
    m.box(-24, 20.6, 19, 13, -D, D - 1.02, 'ziegel', BLUE); m.box(-24, 20.6, 18.2, 12.2, -1.02, 0.02, 'beton', ROOF); m.box(-33.3, 20.6, 0.4, 13, -1, 1, 'ziegel', BLUE); m.box(-24, 26.9, 19, 0.4, -1, 1, 'ziegel', BLUE); lights(m, -14.47, 20.6, 12, 1, -1);
    m.ramp(-13, 19, 6, 2.6, -1, 3.2, 0, 'holz', WOOD); m.box(-26, 13, 3, 2.4, -1.3, 0.3, 'holz', WOOD);
    m.box(-21, 20.5, 1.2, 5, -1, 2.5, 'ziegel', BRICK); m.box(-27.6, 22, 3, 2, -1, 1.3, 'blech', WHITE); m.deco({ kind: 'luefter', x: -27.6, y: 0.3, z: 22, s: 0.9 }); m.box(-17.4, 24, 2.2, 2.2, -1, 1.3, 'holz', TEAL);
    // Deckung im Westen
    m.box(-18.5, 5, 1.2, 5, 0, 2.4, 'ziegel', BRICK); m.box(-29, 5.8, 3.4, 2, 0, 1.3, 'blech', WHITE); m.deco({ kind: 'luefter', x: -28.6, y: 1.3, z: 5.8, s: 0.9 }); m.box(-19.6, -4.4, 4, 1.2, 0, 1.3, 'putz', TEAL); m.box(-29.5, -3.6, 1.2, 4, 0, 2.4, 'blech', STEEL); m.box(-24.6, 9, 2, 2, 0, 1.3, 'holz', ORANGE);
    // Deko
    m.deco({ kind: 'antenne', x: 5.6, y: 4.6, z: -23.8, s: 1, h: 5 }); m.deco({ kind: 'antenne', x: -31.8, y: 0, z: 10.4, s: 0.9, h: 4 }); m.deco({ kind: 'schuessel', x: 9.2, y: 2.2, z: -25, s: 1.1 });
    m.deco({ kind: 'sign', x: 0, y: 6.4, z: -26.6, s: 1.5, text: 'KINO', color: 0xb03060 }); for (const x of [-4, 4]) m.box(x, -26.8, 0.25, 0.25, 3.2, 4.2, 'stahl', STEEL); m.deco({ kind: 'neon', x: 0, y: 5.05, z: -26.5, w: 10.4, color: PINK });
    for (const [x, y, z] of [[-16.4, 0, -12.6], [-31.6, 0, 1.4], [-19, 4.4, -24.6], [9.6, 2.2, -13], [-31.6, -1, 16], [-8.8, 0, 5.8]] as const) m.deco({ kind: 'lamp', x, y, z, h: 2.8 });
    m.spawn(-31.6, -13, -90); m.spawn(-31.6, -7, -90); m.spawn(-31.6, 3.4, -90); m.spawn(-31, 9, -90); m.spawn(-31.6, 18.6, -90, -1); m.spawn(-31.6, 24.6, -90, -1);
  });
  return {
    id: 'daecher', name: 'Dächer', blurb: 'Über der Stadt am Abend. Wer danebenspringt, fällt', accent: '#ffb14a',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [36, 30], killY: -9,
    look: {
      skyTop: 0x3d3f7d, skyHorizon: 0xff9f86, ground: 0x4a3f63,
      sun: [-0.62, 0.42, 0.5], sunColor: 0xffc48e, sunPower: 3,
      ambient: 0xc6b8e6, ambientGround: 0x9a6f78, ambientPower: 1.6,
      fog: 0xd98a86, fogNear: 60, fogFar: 230, horizon: 'hochhaus', lamps: 5, mist: 0xb8646e,
    },
  };
}
