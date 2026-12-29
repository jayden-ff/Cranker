import { Builder, type MapDef } from './builder';

const ROCK = 0xc07a55, SAND = 0xe0b483, WOOD = 0x8d5a35, STEEL = 0x4d4a52, PLUM = 0x5a3350, BRASS = 0xc98f2e, BONE = 0xe8d3b0, TEAL = 0x2f7c78;

/** Zwei Felskanten, dazwischen nichts. Drei Wege hinüber und zwei Etagen. */
export function kesselschlucht(): MapDef {
  const b = new Builder();
  // Felsinsel in der Schlucht
  b.box(0, 0, 9, 13, -16, 16, 'fels', ROCK);
  b.box(0, 0, 3, 3, 0, 4.4, 'blech', PLUM);
  b.deco({ kind: 'gear', x: 0, y: 4.75, z: 0, s: 2.6, color: BRASS });
  b.zone(0, 0, 4.6); b.zone(-19, 0, 5); b.zone(19, 0, 5);

  b.both((m) => {
    // Plateau
    m.box(-21, 0, 26, 56, -16, 16, 'sand', SAND);
    // Felswände
    m.box(-35.5, 0, 3, 56, 0, 13, 'fels', ROCK);
    m.box(-21, -29.5, 26, 3, 0, 11, 'fels', ROCK);
    m.box(-21, 29.5, 26, 3, 0, 9, 'fels', ROCK);
    m.box(-32.5, -24, 3, 8, 0, 6, 'fels', ROCK);
    m.box(-32, 24, 4, 8, 0, 4.4, 'fels', ROCK);
    // Hauptbrücke zur Insel
    m.box(-6.25, 0, 3.6, 4, -0.5, 0.5, 'holz', WOOD);
    // Felsvorsprünge für den Sprungweg
    m.box(-5.4, -14, 2.4, 3, -16, 15.6, 'fels', ROCK);
    m.box(0, -14.5, 3, 3, -16, 16.3, 'fels', ROCK);
    m.box(5.4, -14, 2.4, 3, -16, 15.6, 'fels', ROCK);
    // Obere Etage: Holzgalerie
    m.box(-28, -8, 8, 16, 4.4, 0.4, 'holz', WOOD);
    for (const [x, z] of [[-24.5, -15.5], [-24.5, -0.5], [-24.5, -8]] as const) m.box(x, z, 0.6, 0.6, 0, 4.4, 'stahl', STEEL);
    m.ramp(-28, 5.5, 3.4, 11, 0, 4.8, 3, 'holz', WOOD);
    m.box(-24.1, -12, 0.25, 6, 4.8, 0.9, 'stahl', BRASS);
    m.box(-24.1, -3, 0.25, 5, 4.8, 0.9, 'stahl', BRASS);
    // Hohe Brücke
    m.box(-18, -7.5, 12, 2.6, 4.4, 0.4, 'stahl', STEEL);
    m.box(-12, -7.5, 3, 3, 0, 4.8, 'fels', ROCK);
    m.ramp(-7.4, -7.5, 6.2, 2.4, 0.2, 4.6, 1, 'stahl', STEEL);
    m.box(-2.9, -7.3, 3, 2.8, -0.3, 0.5, 'stahl', STEEL);
    // Kesselhaus
    m.box(-20, 14, 9, 0.7, 0, 4.2, 'blech', TEAL);
    m.box(-24.2, 19.5, 0.7, 11, 0, 4.2, 'blech', TEAL);
    m.box(-15.8, 21.7, 0.7, 6, 0, 4.2, 'blech', TEAL);
    m.box(-20, 19.3, 9.6, 12, 4.2, 0.4, 'blech', PLUM);
    m.box(-20, 20, 2.6, 2.6, 0, 1.3, 'stahl', BRASS);
    // Deckung
    m.box(-14, 6.5, 2.4, 5, 0, 1.3, 'fels', ROCK);
    m.box(-17, -16.5, 5, 2, 0, 2.6, 'fels', ROCK);
    m.box(-11, -22, 2.4, 4, 0, 1.3, 'holz', WOOD);
    m.box(-22, 3.5, 2.2, 2.2, 0, 1.3, 'holz', WOOD);
    m.box(-25, -21, 2.2, 2.2, 0, 2.5, 'holz', WOOD);
    m.box(-10.5, 13.5, 1.4, 6, 0, 1.2, 'fels', BONE);
    m.box(-10.2, -14, 1.2, 1.2, 0, 1.2, 'holz', WOOD);
    // Deko
    m.deco({ kind: 'chimney', x: -21.5, y: 4.6, z: 17, s: 0.9, h: 8, color: STEEL });
    m.deco({ kind: 'tank', x: -18.2, y: 4.6, z: 22.5, s: 1.5, h: 2.4, color: BRASS });
    m.deco({ kind: 'pipe', x: -24.8, y: 3, z: 19.5, s: 0.25, h: 10, rot: 1, color: BRASS });
    m.deco({ kind: 'lamp', x: -8.6, y: 0, z: 2.8, h: 3.2 });
    m.deco({ kind: 'lamp', x: -24.5, y: 4.8, z: 0.2, h: 2.4 });
    m.deco({ kind: 'gear', x: -33.9, y: 8.4, z: 8, s: 2.8, rot: 1, color: BRASS });
    m.deco({ kind: 'sign', x: -20, y: 3.2, z: 13.6, s: 0.8, text: 'KESSEL 7', color: PLUM });
    m.deco({ kind: 'tree', x: -31, y: 0, z: 15.5, s: 1.1, color: 0x6f7f3a });
    m.deco({ kind: 'tree', x: -13, y: 0, z: 26.5, s: 0.9, color: 0x7c853b });
    m.spawn(-31, -17, -90); m.spawn(-28, -25, -90); m.spawn(-31, 12, -90);
    m.spawn(-28, 26, -60); m.spawn(-12.5, 22, 0); m.spawn(-30, -4, -90);
  });
  return {
    id: 'kesselschlucht', name: 'Kesselschlucht', blurb: 'Zwei Klippen, drei Brücken, ein tiefer Fall',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 28], killY: -9,
    look: {
      skyTop: 0x47305f, skyHorizon: 0xffa565, ground: 0x7a3b30,
      sun: [0.32, 0.42, -0.72], sunColor: 0xffcf9c, sunPower: 3.3,
      ambient: 0xcdbfe0, ambientGround: 0xa8705a, ambientPower: 1.75,
      fog: 0xeba67c, fogNear: 60, fogFar: 170, horizon: 'fels',
    },
  };
}
