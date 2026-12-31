import { Builder, type MapDef } from './builder';

const TEAL = 0x2d8c86, CORAL = 0xe0633f, CREAM = 0xf0e6cf, NAVY = 0x24405a, YELLOW = 0xe8b23a, PLANK = 0xb58a5a, STONE = 0xb3aea2, STEEL = 0x6b767d;

/** Pier im Salzwasser. Enge Gassen zwischen Kisten, offene Stege außen, wer reinfällt ist raus. */
export function hafen(): MapDef {
  const b = new Builder();
  // Hauptpier
  b.box(0, 0, 56, 30, -3, 3, 'beton', STONE);
  // Kranbrücke quer über die Mitte
  b.box(0, 0, 5, 30, 6.2, 0.5, 'stahl', YELLOW);
  b.box(0, 0, 7, 5, 0, 2.6, 'blech', NAVY);
  b.zone(0, 0, 5.5); b.zone(-19, 10, 4.5); b.zone(19, -10, 4.5);

  b.both((m) => {
    // Außensteg mit Lücken zum Drüberspringen
    m.box(-17, -20.5, 22, 4, -0.6, 0.6, 'holz', PLANK);
    m.box(1.5, -20.5, 9, 4, -0.6, 0.6, 'holz', PLANK);
    m.box(18.5, -20.5, 18, 4, -0.6, 0.6, 'holz', PLANK);
    m.box(-22, -16.75, 4, 3.6, -0.6, 0.6, 'holz', PLANK);
    m.box(1.5, -16.75, 4, 3.6, -0.6, 0.6, 'holz', PLANK);
    m.box(22, -16.75, 4, 3.6, -0.6, 0.6, 'holz', PLANK);
    m.box(-10, -20.5, 2, 2, 0, 1.2, 'holz', PLANK);
    m.box(14, -20.5, 2, 2, 0, 1.2, 'holz', PLANK);
    // Frachtkästen: lange Gassen
    m.box(-9, -8, 8, 3, 0, 3, 'blech', CORAL);
    m.box(-9.6, -8, 6.4, 3, 3, 3, 'blech', TEAL);
    m.box(-14.5, -1.5, 3, 8, 0, 3, 'blech', TEAL);
    m.box(-8.4, 7.4, 8, 3, 0, 3, 'blech', NAVY);
    m.box(-19.5, -8.5, 3, 6, 0, 3, 'blech', YELLOW);
    m.box(-20.5, 3, 3, 3, 0, 1.5, 'holz', PLANK);
    m.box(-15, 12.6, 8, 3, 0, 3, 'blech', CORAL);
    m.box(-4.8, 12.5, 2.2, 2.2, 0, 1.3, 'holz', PLANK);
    m.box(-4.6, -3.6, 1.6, 1.6, 0, 1.3, 'holz', PLANK);
    // Aufgang: Kiste, Kasten, Kranbrücke
    m.ramp(-20, -13, 8, 2.4, 0, 3, 0, 'stahl', STEEL);
    m.box(-14, -13, 4, 2.4, 0, 3, 'beton', STONE);
    m.ramp(-7.25, -13, 9.5, 2.4, 3, 3.7, 0, 'stahl', STEEL);
    m.box(-2.7, -13, 0.6, 0.6, 0, 6.2, 'stahl', YELLOW);
    m.box(2.7, -13, 0.6, 0.6, 0, 6.2, 'stahl', YELLOW);
    m.box(-2.4, 2, 0.2, 12, 6.7, 0.9, 'stahl', YELLOW);
    // Hafenmeisterei an der Stirnseite
    m.box(-31, 0, 6, 34, -3, 3, 'beton', STONE);
    m.box(-34.5, 0, 1, 36, -3, 11, 'putz', CREAM);
    m.box(-31, -17.5, 8, 1, -3, 11, 'putz', CREAM);
    m.box(-31, 17.5, 8, 1, -3, 11, 'putz', CREAM);
    m.box(-26, 0, 1, 7, 0, 2.8, 'putz', CREAM);
    m.box(-26, 11.5, 1, 5, 0, 1.2, 'putz', CREAM);
    m.box(-26, -10.5, 1, 4, 0, 2.8, 'putz', CREAM);
    // Deko
    m.deco({ kind: 'crane', x: 0, y: 6.7, z: -17.5, s: 1, h: 13, color: YELLOW });
    m.deco({ kind: 'ship', x: -14, y: -2.2, z: -44, s: 1, color: CORAL });
    m.deco({ kind: 'tank', x: -41, y: 0, z: -9, s: 4.2, h: 8, color: CREAM });
    m.deco({ kind: 'tank', x: -42, y: 0, z: 8, s: 3.4, h: 11, color: TEAL });
    m.deco({ kind: 'sign', x: -33.9, y: 6, z: 0, s: 1.3, rot: 1, text: 'HAFEN', color: NAVY });
    for (const z of [-12, -8, 8, 12]) m.deco({ kind: 'window', x: -33.97, y: 5.6, z, s: 1.2, rot: 1 });
    m.deco({ kind: 'lamp', x: -26, y: 2.8, z: 3, h: 2.2 });
    m.deco({ kind: 'lamp', x: 9, y: 0, z: -22.2, h: 4 });
    m.deco({ kind: 'flag', x: -34.5, y: 8, z: -16, h: 5, color: CORAL });
    m.spawn(-32, -13, -90); m.spawn(-32, -6, -90); m.spawn(-32, 1, -90);
    m.spawn(-32, 7, -90); m.spawn(-32, 14, -90); m.spawn(-26, -20.5, -90);
  });
  return {
    id: 'hafen', name: 'Hafen', blurb: 'Gassen, Stege und Wasser drumherum', accent: '#ffc42e',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 26], killY: -3.2,
    look: {
      skyTop: 0x2f7fb8, skyHorizon: 0xcfe9ea, ground: 0x4c7f86,
      sun: [-0.45, 0.8, 0.42], sunColor: 0xfff4dc, sunPower: 3.3,
      ambient: 0xcbe8f2, ambientGround: 0x6d8a86, ambientPower: 1.35,
      fog: 0xcfe6e6, fogNear: 70, fogFar: 220, horizon: 'berge', wet: { beton: 0.75, holz: 0.3 },
      water: { y: -2.2, color: 0x1f7f86 },
    },
  };
}
