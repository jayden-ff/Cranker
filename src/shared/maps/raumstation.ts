import { Builder, type MapDef } from './builder';

const HULL = 0xd9dfe4, DARK = 0x3b4654, DECK = 0x7d8996, ORANGE = 0xe2712c, WHITE = 0xe9edf0, BLUE = 0x2f5f94, STEEL = 0x8a949a, GLOW = 0x4fd8ff, WARM = 0xffb35a;

/** Station auf einem Mond. Über der Mitte hängt der Reaktor, breite Stufen führen auf die Galerien. */
export function raumstation(): MapDef {
  const b = new Builder();
  b.box(0, 0, 66, 50, -2, 2, 'stahl', DECK);
  // Reaktor: außen rund, für Treffer ein abgestuftes Achteck
  b.deco({ kind: 'reaktor', x: 0, y: 4.7, z: 0, s: 1.75, w: 16, color: GLOW });
  b.box(0, 0, 16, 3.5, 3.95, 1.5, 'stahl', DARK, true);
  b.box(0, 0, 16, 2.7, 3.35, 2.7, 'stahl', DARK, true);
  b.box(0, 0, 16, 1.5, 2.95, 3.5, 'stahl', DARK, true);
  b.zone(0, 0, 5); b.zone(-19.5, 0, 4.5); b.zone(19.5, 0, 4.5);

  b.both((m) => {
    m.box(0, -25.5, 66, 1, 0, 9, 'platte', HULL);
    m.box(-33.5, 0, 1, 52, 0, 9, 'platte', HULL);
    m.box(0, -24.9, 66, 0.3, 7.6, 0.5, 'putz', ORANGE);
    m.box(-32.9, 0, 0.3, 50, 7.6, 0.5, 'putz', ORANGE);
    // Halterung des Reaktors
    m.box(-9.4, 0, 2, 3.4, 0, 6, 'platte', WHITE);
    m.deco({ kind: 'neon', x: -10.46, y: 3, z: -1, h: 4.6, color: GLOW }); m.deco({ kind: 'neon', x: -10.46, y: 3, z: 1, h: 4.6, color: GLOW });
    // Treppe aus neun Platten, jede eine Stufe höher. Unter den hohen kann man durchlaufen.
    for (let i = 0; i < 9; i++) {
      const top = 0.5 * (i + 1), low = i < 4;
      m.box(-6.4 + i * 1.6, -8.5, 1.5, 7, low ? 0 : top - 0.35, low ? top : 0.35, 'stahl', i % 2 ? STEEL : WHITE);
    }
    m.box(9.8, -14, 5.2, 12, 4.1, 0.4, 'stahl', DECK);
    m.box(8.2, -11.2, 0.7, 0.7, 0, 4.1, 'stahl', DARK); m.box(11.6, -11.2, 0.7, 0.7, 0, 4.1, 'stahl', DARK);
    m.box(12.25, -12, 0.25, 5, 4.5, 0.9, 'platte', ORANGE);
    // Galerie an der Längswand
    m.box(-2, -22.5, 60, 5, 4.1, 0.4, 'stahl', DECK);
    for (const x of [-22, -13, -4, 5, 16, 26]) m.box(x, -20.4, 0.7, 0.7, 0, 4.1, 'stahl', DARK);
    m.box(-9, -20.1, 18, 0.25, 4.5, 0.9, 'platte', ORANGE);
    m.box(20, -20.1, 9, 0.25, 4.5, 0.9, 'platte', ORANGE);
    m.box(-15, -22.6, 2.2, 2.2, 4.5, 1.3, 'platte', WHITE);
    m.box(4, -23.4, 4, 1.4, 4.5, 1.3, 'platte', BLUE);
    m.ramp(-30, -14, 4.4, 12, 0, 4.5, 3, 'stahl', DECK);
    // Labor: Raum mit begehbarem Dach
    m.box(-25, 11.2, 11, 0.6, 0, 3.6, 'platte', BLUE);
    m.box(-19.8, 13, 0.6, 3, 0, 3.6, 'platte', BLUE);
    m.box(-19.8, 21.8, 0.6, 6, 0, 3.6, 'platte', BLUE);
    m.box(-26, 18, 13.6, 14, 3.6, 0.4, 'platte', WHITE);
    m.box(-26.5, 18, 2.4, 2.4, 0, 1.3, 'platte', ORANGE);
    m.box(-17.6, 10, 2.6, 2.6, 0, 1.3, 'platte', WHITE);
    m.box(-20.6, 9.6, 2.6, 2.6, 0, 2.6, 'platte', ORANGE);
    // Frachtkisten und Trennwände als Deckung
    m.box(-16, -1.5, 1.4, 8, 0, 2.6, 'platte', ORANGE);
    m.box(-24.5, -3, 1.4, 5, 0, 1.3, 'platte', ORANGE);
    m.box(-22, -12, 6, 1.4, 0, 2.6, 'platte', BLUE);
    m.box(-14.5, -14.5, 2.4, 2.4, 0, 1.3, 'platte', WHITE);
    m.box(-2, -15.5, 5, 1.4, 0, 1.3, 'platte', WHITE);
    m.box(-11, 16.5, 2.6, 5, 0, 2.6, 'platte', DARK);
    m.box(-13.4, 5.5, 2.2, 2.2, 0, 1.2, 'platte', WHITE);
    m.box(20, -15, 3, 3, 0, 1.3, 'platte', ORANGE);
    m.box(-4.5, 4.2, 2, 1.2, 0, 1.2, 'platte', WHITE);
    // Deko
    m.deco({ kind: 'sign', x: -2, y: 6.6, z: -24.9, s: 0.95, text: 'STATION 04', color: BLUE });
    for (const x of [-26, -14, 10, 22]) m.deco({ kind: 'neon', x, y: 6.4, z: -24.92, w: 7, color: GLOW });
    for (const z of [-17, -6, 6, 17]) m.deco({ kind: 'neon', x: -32.92, y: 5.6, z, w: 6, rot: 1, color: z % 2 ? GLOW : WARM });
    for (const x of [-18, -9, 0.5, 20]) m.deco({ kind: 'neon', x, y: 3.98, z: -21.6, w: 3, color: WARM });
    m.deco({ kind: 'neon', x: -26, y: 3.5, z: 18, w: 7, color: WARM }); m.deco({ kind: 'neon', x: 9.8, y: 4, z: -16, w: 3, color: GLOW });
    m.deco({ kind: 'schuessel', x: -24, y: 9, z: -28, s: 3 }); m.deco({ kind: 'antenne', x: 14, y: 9, z: -27, s: 1, h: 9 }); m.deco({ kind: 'tank', x: 26, y: 6, z: -30, s: 3, h: 5, color: HULL });
    m.deco({ kind: 'lamp', x: -16, y: 2.6, z: 1.9, h: 1.6, color: GLOW }); m.deco({ kind: 'lamp', x: -22, y: 2.6, z: -12, h: 1.6, color: WARM });
    m.spawn(-30, 4.5, -90); m.spawn(-30, -4.5, -90); m.spawn(-30.5, 9.4, -90);
    m.spawn(-28.5, 14.5, -120); m.spawn(-25.5, -16.5, -120); m.spawn(-16.5, 23, -30);
  });
  return {
    id: 'raumstation', name: 'Raumstation', blurb: 'Mondbasis unter Sternen, der Reaktor in der Mitte', accent: '#6fd3ff',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [33, 25], killY: -10,
    look: {
      skyTop: 0x05070f, skyHorizon: 0x141c33, ground: 0x6a6d76,
      sun: [-0.45, 0.72, 0.5], sunColor: 0xf4f6ff, sunPower: 2.9,
      ambient: 0xb4c6ea, ambientGround: 0x5d6680, ambientPower: 1.7,
      fog: 0x1a2340, fogNear: 70, fogFar: 260, horizon: 'mond', clean: true, stars: true, lamps: 7, planet: { dir: [0.55, 0.42, -0.72], r: 0.2, color: 0x4f8fd0 },
    },
  };
}
