import { Builder, type MapDef } from './builder';

const BRICK = 0x7d4a44, GRAVEL = 0x6f7480, STONE = 0x9da3ab, GREEN = 0x2f6f5e, RED = 0xb23a34, CREAM = 0xe6d9bb, STEEL = 0x5b6874, BRASS = 0xc9962f, WOOD = 0x8b6547, NAVY = 0x2b456b;

/** Blechbahnhof bei Nacht. Zwei Züge, zwei Bahnsteige, darüber zwei Brücken und die Galerie. */
export function nachtexpress(): MapDef {
  const b = new Builder();
  b.box(0, 0, 76, 46, -2, 2, 'pflaster', GRAVEL);
  b.zone(0, 0, 5.5); b.zone(-22, 13, 4.5, 1.1); b.zone(22, -13, 4.5, 1.1);

  b.both((m) => {
    m.box(0, 23, 76, 1, 0, 11, 'ziegel', BRICK);
    m.box(-38.5, 0, 1, 47, 0, 11, 'ziegel', BRICK);
    // Bahnsteig
    m.box(0, 15.75, 76, 13.5, 0, 1.1, 'beton', STONE);
    m.box(0, 9.15, 76, 0.3, 1.1, 0.04, 'putz', CREAM);
    m.ramp(-20, 7.8, 6, 2.4, 0, 1.1, 0, 'stahl', STEEL); m.ramp(22, 7.8, 6, 2.4, 0, 1.1, 1, 'stahl', STEEL);
    // Gleis
    m.deco({ kind: 'gleis', x: 0, y: 0, z: 3.7, h: 76, color: WOOD });
    // Personenwagen: innen begehbar, Türen auf beiden Seiten, Dach als Laufweg
    m.box(12, 3.7, 13, 4, 0.35, 0.4, 'stahl', STEEL);
    for (const z of [1.8, 5.6]) for (const [x, w] of [[7.4, 3.8], [12.4, 2.2], [16.9, 3.2]] as const) m.box(x, z, w, 0.2, 0.75, 1.2, 'blech', GREEN);
    for (const z of [1.8, 5.6]) for (const x of [5.6, 9.2, 11.4, 13.4, 15.4, 18.4]) m.box(x, z, 0.25, 0.25, 0.75, 2.45, 'stahl', BRASS);
    m.box(5.6, 3.7, 0.2, 3.8, 0.75, 2.45, 'blech', GREEN);
    m.box(12, 3.7, 13.4, 4.3, 3.2, 0.4, 'blech', CREAM);
    // Flachwagen in der Mitte
    m.box(-2.5, 3.7, 10, 3.6, 0.35, 0.65, 'holz', WOOD);
    m.box(-5.2, 3.9, 2.4, 2.4, 1, 1.4, 'blech', RED); m.box(0.4, 3.2, 1.6, 1.6, 1, 1.2, 'holz', WOOD);
    // Güterwagen
    m.box(-15, 3.7, 9, 3.6, 0.35, 2.85, 'blech', RED);
    // Lok: Kessel rund, Führerstand eckig
    m.deco({ kind: 'lok', x: -28.6, y: 0, z: 3.7, s: 1.15, h: 7, color: NAVY });
    m.box(-27.6, 3.7, 11, 3, 0.45, 0.45, 'stahl', STEEL);
    m.box(-28.8, 3.7, 6.6, 2.1, 0.9, 2.1, 'stahl', NAVY, true);
    m.box(-23.8, 3.7, 3.4, 3.4, 0.9, 2.9, 'blech', NAVY);
    // Kisten zwischen den Gleisen
    m.box(-11, 0, 2.2, 1.4, 0, 1.3, 'holz', WOOD); m.box(-19.5, -0.3, 1.4, 2.2, 0, 2.4, 'blech', GREEN); m.box(-29, 0, 2.4, 1.4, 0, 1.3, 'holz', WOOD);
    // Brücke über alles
    m.box(12, 0, 3.4, 35.2, 5.5, 0.4, 'stahl', STEEL);
    m.box(10.4, 0, 0.2, 28, 5.9, 0.9, 'blech', NAVY); m.box(13.6, 0, 0.2, 28, 5.9, 0.9, 'blech', NAVY);
    m.box(10.6, 9.8, 0.6, 0.6, 1.1, 4.4, 'stahl', STEEL); m.box(13.4, 9.8, 0.6, 0.6, 1.1, 4.4, 'stahl', STEEL);
    m.box(10.6, -9.8, 0.6, 0.6, 1.1, 4.4, 'stahl', STEEL); m.box(13.4, -9.8, 0.6, 0.6, 1.1, 4.4, 'stahl', STEEL);
    // Galerie an der Außenwand mit einem Aufgang an jedem Ende
    m.box(0, 20, 40, 5, 5.5, 0.4, 'holz', WOOD);
    for (const x of [-19, -6, 0, 6, 19]) m.box(x, 17.9, 0.6, 0.6, 1.1, 4.4, 'stahl', STEEL);
    m.box(0.5, 17.6, 19.6, 0.2, 5.9, 0.9, 'blech', RED); m.box(-17, 17.6, 6, 0.2, 5.9, 0.9, 'blech', RED);
    m.box(-3, 21, 3, 1.6, 5.9, 1.2, 'holz', WOOD);
    m.ramp(-25, 20.4, 10, 4, 1.1, 4.8, 0, 'holz', WOOD); m.ramp(25, 20.4, 10, 4, 1.1, 4.8, 1, 'holz', WOOD);
    // Läden unter der Galerie
    m.box(-13, 20, 0.5, 5, 1.1, 4.4, 'putz', CREAM); m.box(3, 20, 0.5, 5, 1.1, 4.4, 'putz', CREAM); m.box(13, 20, 0.5, 5, 1.1, 4.4, 'putz', CREAM);
    m.box(-10, 17.8, 4, 0.7, 1.1, 1.2, 'holz', GREEN); m.box(9.6, 17.8, 4, 0.7, 1.1, 1.2, 'holz', RED);
    // Bahnsteig: Kiosk, Bänke, Koffer
    m.box(-15, 13.4, 5, 2.6, 1.1, 2.9, 'blech', GREEN); m.box(-15, 13.4, 5.8, 3.4, 4, 0.2, 'holz', CREAM);
    m.box(4, 12.8, 5, 1.2, 1.1, 1.2, 'holz', WOOD); m.box(-5, 12.6, 1.6, 2.6, 1.1, 2.4, 'blech', NAVY);
    m.box(20, 13, 2.4, 2.4, 1.1, 1.3, 'holz', WOOD); m.box(17.6, 13.4, 1.6, 1.6, 1.1, 2.4, 'blech', RED);
    m.box(29.5, 12.5, 1.4, 5, 1.1, 2.6, 'ziegel', BRICK); m.box(-29, 13, 1.4, 5, 1.1, 1.3, 'ziegel', BRICK);
    // Deko
    m.deco({ kind: 'uhr', x: 0, y: 8.7, z: 22.4, s: 1.6, rot: 2, color: BRASS });
    m.deco({ kind: 'sign', x: 9, y: 8.6, z: 22.4, s: 1, rot: 2, text: 'NACHTEXPRESS', color: NAVY });
    for (const x of [-32, -26, -14, -8, 18, 24, 30]) m.deco({ kind: 'window', x, y: 8.4, z: 22.47, s: 1.2, rot: 2 });
    for (const x of [-22.5, -9.5, 7, 25.5]) m.deco({ kind: 'lamp', x, y: 1.1, z: 10.4, h: 3.6 });
    m.deco({ kind: 'lamp', x: -7.8, y: 5.9, z: 22, h: 2 }); m.deco({ kind: 'lamp', x: 9, y: 5.9, z: 22, h: 2 }); m.deco({ kind: 'lamp', x: -35.5, y: 0, z: 0.6, h: 4 });
    m.deco({ kind: 'lamp', x: -8, y: 1.1, z: 22, h: 2.6 }); m.deco({ kind: 'lamp', x: 8, y: 1.1, z: 22, h: 2.6 }); m.deco({ kind: 'lamp', x: -2.5, y: 1, z: 5.2, h: 2.4 });
    m.deco({ kind: 'lamp', x: -11, y: 1.3, z: 0, h: 2.6 });
    m.deco({ kind: 'chimney', x: -20, y: 9, z: 30, s: 1.5, h: 12, color: BRICK });
    m.spawn(-35, 11, -90, 1.1); m.spawn(-35, 15, -90, 1.1); m.spawn(-35, 17.5, -90, 1.1);
    m.spawn(-35, -11, -90, 1.1); m.spawn(-35, -15, -90, 1.1); m.spawn(-35.5, -4, -90);
  });
  return {
    id: 'nachtexpress', name: 'Nachtexpress', blurb: 'Bahnhof bei Nacht, Züge zum Durchrennen',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [38, 22.5], killY: -10,
    look: {
      skyTop: 0x0d1d3f, skyHorizon: 0x4f6d98, ground: 0x25324c,
      sun: [0.42, 0.8, -0.3], sunColor: 0xb9d2ff, sunPower: 1.9,
      ambient: 0xa9c2ee, ambientGround: 0x5a5a72, ambientPower: 2.6,
      fog: 0x3d567e, fogNear: 50, fogFar: 180, horizon: 'nachtstadt', stars: true, lamps: 13,
    },
  };
}
