import { Builder, type MapDef } from './builder';

const SAND = 0xecd7a4, GRASS = 0x86b653, LAVA = 0x5c4c4a, ROCK = 0x77655c, CLIFF = 0xa08f78, WOOD = 0x7b5233, PLANK = 0xb08455, STRAW = 0xd8b765, CORAL = 0xe8674a, TEAL = 0x2fa39a, CREAM = 0xf2e6c8, GOLD = 0xe8b52e, NAVY = 0x2b4a66;

/** Pfahlhütte: offener Boden, vier Pfosten, Strohdach */
function huette(m: Builder, x: number, z: number, y: number, color: number) {
  m.box(x, z, 6.4, 6.4, y - 0.3, 0.3, 'holz', PLANK); for (const i of [-1, 1]) for (const j of [-1, 1]) m.box(x + i * 2.8, z + j * 2.8, 0.4, 0.4, -4, y + 7, 'holz', WOOD);
  m.box(x, z - 3, 5.2, 0.25, y, 2.2, 'holz', color); m.box(x - 3, z - 0.6, 0.25, 4.6, y, 1.1, 'holz', color); m.box(x, z, 7, 7, y + 3, 0.25, 'holz', STRAW); m.deco({ kind: 'dach', x, y: y + 3.25, z, s: 3.7, h: 2.4, color: STRAW });
}

/** Tropeninsel mit Vulkan. Zwei gestrandete Schiffe, Pfahldörfer und Höhlen, drumherum tiefes Meer. */
export function insel(): MapDef {
  const b = new Builder();
  b.box(0, 0, 72, 46, -4, 4, 'gras', GRASS);
  // Vulkan: innen ein Gang mit Lavakammer, außen drei Stufen, oben der Krater
  b.box(0, 0, 18, 14, 3, 2.2, 'fels', LAVA); b.box(0, 0, 11, 9, 5.2, 1.6, 'fels', LAVA); b.box(0, 0, 6.4, 4.8, 6.8, 0.04, 'leucht', 0xff4208);
  b.box(0, 0, 26, 8, 0, 0.02, 'fels', ROCK); b.box(0, 0, 3, 3, 0, 0.5, 'fels', LAVA); b.box(0, 0, 2.4, 2.4, 0.5, 0.05, 'leucht', 0xff4208);
  b.zone(0, 0, 4.2, 6.8); b.zone(-27, 0, 5.5); b.zone(27, 0, 5.5); b.zone(-14, -28, 5, -0.3); b.zone(14, 28, 5, -0.3);

  b.both((m) => {
    // Strände
    m.box(0, -27.5, 80, 9, -4, 3.7, 'sand', SAND); m.box(-41, 0, 10, 46, -4, 3.7, 'sand', SAND); m.box(-24, -34, 26, 4, -4, 3.4, 'sand', SAND); m.box(22, -33.5, 20, 3, -4, 3.4, 'sand', SAND);
    // Vulkan, unterste Stufe mit Gang
    m.box(0, -7.6, 26, 6.8, 0, 3, 'fels', LAVA); m.box(-8.8, -3, 8.4, 2.6, 0, 3, 'fels', LAVA); m.box(8.8, -3, 8.4, 2.6, 0, 3, 'fels', LAVA); m.box(-11, 0, 4, 3.6, 2.7, 0.3, 'fels', ROCK); m.box(-14.6, -9.4, 3.4, 4, 0, 1.4, 'fels', ROCK);
    m.ramp(-16.5, 7.4, 7, 3.2, 0, 3, 0, 'fels', ROCK); m.ramp(-10.5, -1, 3, 8, 3, 2.2, 3, 'fels', ROCK); m.ramp(-7.25, 3, 3.5, 3, 5.2, 1.6, 0, 'fels', ROCK);
    for (const [x, z, w, h] of [[-4.4, -4, 1.6, 1], [4.6, -3.6, 1.4, 1.3], [-5, 3.8, 1, 0.8]] as const) m.box(x, z, w, w, 6.8, h, 'fels', ROCK); m.box(3, -10, 3, 1.4, 3, 1.2, 'fels', ROCK); m.box(-6, -9.4, 1.6, 2.4, 3, 1.3, 'fels', ROCK); m.box(5.6, -5.8, 2.4, 1.2, 5.2, 1.1, 'fels', ROCK);
    m.deco({ kind: 'neon', x: -13.03, y: 0.08, z: 0, w: 2.6, h: 0.1, rot: 3, color: 0xff7a26 }); m.deco({ kind: 'fackel', x: -13.1, y: 1.8, z: -2.4, rot: 3 }); m.deco({ kind: 'fackel', x: -13.1, y: 1.8, z: 2.4, rot: 3 });
    // Geysir: schleudert einen auf den Vulkan
    m.pad(-9, -21, 2, 0, [6.2, 19.5, 9.8], 0x9fefff); for (const [x, z] of [[-10.8, -21.6], [-8.2, -22.6], [-7.6, -20.2]] as const) m.box(x, z, 0.9, 0.9, 0, 0.5, 'fels', ROCK);

    // Dorf auf der Wiese
    huette(m, -27, -11, 0.9, CORAL); huette(m, -31, 12, 0.9, TEAL); m.box(-27, -7.3, 2.4, 0.9, 0, 0.45, 'holz', PLANK); m.box(-31, 15.7, 2.4, 0.9, 0, 0.45, 'holz', PLANK); m.box(-27.2, 12, 0.9, 2.4, 0, 0.45, 'holz', PLANK);
    m.box(-22, -3.4, 1.4, 4.4, 0, 1.3, 'fels', CLIFF); m.box(-33.5, -4.4, 4, 1.4, 0, 1.3, 'holz', WOOD); m.box(-24, 5.6, 3, 1.4, 0, 1.3, 'fels', CLIFF); m.box(-32.6, 4.6, 1.6, 1.6, 0, 2.3, 'holz', CORAL); m.box(-20.6, 15, 1.6, 5, 0, 2.3, 'fels', CLIFF); m.box(-20, -13.8, 3, 1.6, 0, 2.3, 'fels', CLIFF);
    m.deco({ kind: 'truhe', x: -29, y: 0.9, z: -13, s: 0.8, color: WOOD });

    // Klippe mit Wasserfall, dahinter die Piratenhöhle. Von oben führt eine Hängebrücke zum Vulkan
    m.box(4, -20.6, 1.4, 4.8, 0, 4.4, 'fels', CLIFF); m.box(18, -20.2, 8, 5.6, 0, 4.4, 'fels', CLIFF); m.box(9.4, -22.2, 9.4, 1.6, 0, 4.4, 'fels', CLIFF); m.box(5.6, -18.6, 1.8, 0.8, 0, 3.4, 'fels', CLIFF); m.box(11.6, -18.6, 5.4, 0.8, 0, 3.4, 'fels', CLIFF); m.box(9.2, -20.3, 11, 5, 3.4, 1, 'fels', CLIFF);
    m.box(9.4, -20.1, 7.8, 2.6, 0, 0.02, 'sand', SAND); m.deco({ kind: 'wasserfall', x: 7.7, y: 0, z: -17.95, w: 3, h: 4.45 }); m.deco({ kind: 'truhe', x: 12.6, y: 0, z: -20.7, s: 1, color: GOLD }); m.deco({ kind: 'fackel', x: 10.4, y: 1.8, z: -21.36 });
    m.box(7.8, -16.3, 5, 2.6, 0, 0.02, 'eis', 0x7fd0dc); m.ramp(25.5, -20.2, 7, 3.2, 0, 4.4, 1, 'fels', CLIFF); m.ramp(8.4, -14.4, 2.2, 7, 3, 1.4, 3, 'holz', PLANK); m.box(16, -22.4, 7, 0.4, 4.4, 0.9, 'holz', WOOD); m.box(19, -18.6, 1.6, 1.6, 4.4, 1.3, 'holz', PLANK);

    // Gestrandetes Schiff: Deck, Kajüte und ein Laderaum mit Loch in der Wand
    const Y = 2.6, X = -14, Z = -31;
    m.box(X, Z - 3.4, 20, 0.5, -4, Y + 4.9, 'holz', WOOD); m.box(X - 6.6, Z + 3.4, 6.8, 0.5, -4, Y + 4.9, 'holz', WOOD); m.box(X + 4.6, Z + 3.4, 10.8, 0.5, -4, Y + 4, 'holz', WOOD); m.box(X + 1.5, Z + 3.4, 4.6, 0.5, Y, 0.9, 'holz', WOOD); m.box(X + 8.1, Z + 3.4, 3.8, 0.5, Y, 0.9, 'holz', WOOD); m.box(X - 10, Z, 0.5, 7, -4, Y + 5.6, 'holz', WOOD); m.box(X + 10, Z, 0.5, 7, -4, Y + 4.9, 'holz', WOOD);
    m.box(X, Z, 20, 6.6, -4, 3.8, 'holz', PLANK); m.box(X, Z, 20, 6.8, Y - 0.3, 0.3, 'holz', PLANK);
    for (const k of [0, 1, 2]) m.box(X + 11 + k * 1.5, Z, 1.6, 5.6 - k * 1.8, -4, Y + 4.4 + k * 0.4, 'holz', WOOD);
    m.box(X - 7.4, Z - 2.25, 0.25, 2.3, Y, 2.2, 'holz', NAVY); m.box(X - 8.4, Z, 3.4, 7, Y + 2.2, 0.3, 'holz', PLANK); m.ramp(X - 4.6, Z + 2.2, 4.6, 1.8, Y, 2.5, 1, 'holz', PLANK);
    m.box(X + 1.5, Z, 0.7, 0.7, Y, 10, 'holz', WOOD); m.deco({ kind: 'segel', x: X + 1.5, y: Y + 4, z: Z, w: 7, h: 4.6, rot: 1, color: CREAM }); m.deco({ kind: 'flag', x: X + 1.5, y: Y + 9, z: Z, h: 2.6, color: 0x23262d }); m.box(X + 5.4, Z - 1.6, 2, 2, Y, 1.2, 'holz', PLANK); m.box(X - 3, Z - 2, 1.6, 1.6, Y, 1.2, 'holz', CORAL);
    m.ramp(X + 5, Z + 6.6, 2.4, 6, -0.3, 2.9, 3, 'holz', PLANK); m.box(X + 6.8, Z + 1.6, 2, 2, -0.2, 1.3, 'holz', PLANK); m.deco({ kind: 'truhe', x: X + 8.6, y: -0.2, z: Z - 2.4, s: 1, rot: 3, color: GOLD }); m.deco({ kind: 'fackel', x: X + 4, y: 1.3, z: Z - 3.1 });

    // Pfahldorf im Wasser
    m.box(-47, -13, 6, 2.4, -0.3, 0.3, 'holz', PLANK); huette(m, -49, -18.4, 0, TEAL); m.box(-49, -13.8, 2.4, 4, -0.3, 0.3, 'holz', PLANK); m.box(-49, -8, 2.4, 9, -0.3, 0.3, 'holz', PLANK); huette(m, -49, -1, 0, CORAL); m.box(-49, 5, 2.4, 5.6, -0.3, 0.3, 'holz', PLANK); huette(m, -49, 11, 0, STRAW); m.box(-45.4, 11, 3, 2.4, -0.3, 0.3, 'holz', PLANK);
    // Bucht im Süden: Bar und Boote
    m.box(-22, 30, 6, 1, -0.3, 1.2, 'holz', PLANK); m.box(-22, 27, 6.8, 4, 2.7, 0.2, 'holz', STRAW); for (const x of [-25, -19]) m.box(x, 25.4, 0.3, 0.3, -0.3, 3, 'holz', WOOD); m.deco({ kind: 'lichterkette', x: -22, y: 2.6, z: 29.2, w: 7 });
    for (const [x, z, r, c] of [[-34, 28.6, 0, TEAL], [-36.6, -28.4, 1, CORAL]] as const) { m.box(x, z, r ? 2 : 5, r ? 5 : 2, -0.3, 0.9, 'holz', c); m.box(x, z, r ? 1.4 : 4.4, r ? 4.4 : 1.4, 0.6, 0.02, 'holz', PLANK); }
    for (const [x, z, c] of [[-10, 29.4, CORAL], [-3.4, 27.6, TEAL], [-41.4, 19.6, CORAL]] as const) { m.clip(x, z, 0.3, -0.3, 2.4); m.deco({ kind: 'schirm', x, y: -0.3, z, s: 1.1, color: c }); m.deco({ kind: 'liege', x: x + 1.4, y: -0.3, z, color: c }); }
    // Felsen am Strand
    for (const [x, z, w, d, h] of [[-42.6, -20.6, 3, 3, 2.4], [-38.6, 6.6, 1.6, 4, 1.3], [-40, -4, 1.6, 4, 1.3], [-30, -26.4, 3, 2, 1.3], [2, -28, 3, 2, 1.3], [33, -27, 3.4, 2.6, 2.2], [14, -29, 2.4, 2.4, 1.3], [27.6, -31, 2, 2, 1.3], [-14, 21.6, 4, 1.4, 1.6]] as const) m.box(x, z, w, d, -0.3, h, 'fels', CLIFF);
    // Leuchtturm auf dem Felsen
    m.box(40, -28, 7, 7, -4, 5.6, 'fels', CLIFF); m.ramp(34, -30, 5, 2.4, -0.3, 1.9, 0, 'fels', CLIFF); m.box(41, -29, 3.4, 3.4, 1.6, 8, 'putz', CREAM); m.box(41, -29, 3.5, 3.5, 4, 1.6, 'putz', CORAL); m.box(41, -29, 4.6, 4.6, 9.6, 0.3, 'stahl', NAVY); m.box(41, -29, 2, 2, 9.9, 1.6, 'leucht', 0xffe9a8); m.deco({ kind: 'dach', x: 41, y: 11.5, z: -29, s: 1.7, h: 1.4, color: CORAL });
    // Palmen und Farne
    for (const [x, z, y, h] of [[-37.6, -13, -0.3, 6], [-38.4, 15.8, -0.3, 6.4], [-42.6, 25.6, -0.3, 6], [-6, -26.6, -0.3, 6.2], [20.6, -27.6, -0.3, 6.4], [-28, 25, -0.3, 5.8], [-17, 11.4, 0, 6.6], [-35, -19, 0, 6.2], [-18.6, -20, 0, 6], [30.4, -14.6, 0, 6.4], [-27.6, 20, 0, 6.4]] as const) { m.clip(x, z, 0.45, y, 5); m.deco({ kind: 'palme', x, y, z, s: 1.1, h }); }
    for (const [x, z, s] of [[-24, -17.6, 1.5], [-16, -13.6, 1.3], [-34.6, 0.6, 1.4], [-18.4, 3.6, 1.2], [-23.6, 9.4, 1.3], [-16.4, 18.6, 1.6], [-9, 17.4, 1.4], [-34.6, 20.4, 1.6], [-3, 14, 1.3], [-31, -16.8, 1.4]] as const) m.deco({ kind: 'farn', x, y: 0, z, s });
    m.deco({ kind: 'ranke', x: 18, y: 4.4, z: -17.36, w: 8, h: 2.4 }); m.deco({ kind: 'ranke', x: 12, y: 4.4, z: -17.76, w: 5, h: 2 });
    for (const [x, z] of [[-24.6, -6.6], [-21, 9.6], [-37.4, -8]] as const) m.deco({ kind: 'fackel', x, y: 1.6, z, h: 1.6 });
    m.spawn(-42, -9.4, -90, -0.3); m.spawn(-42.4, 2, -90, -0.3); m.spawn(-42, 14, -90, -0.3); m.spawn(-49, -18, -90); m.spawn(-34, -23.6, -45, -0.3); m.spawn(-29.6, 27.6, -90, -0.3); m.spawn(-34, 8, -90); m.spawn(-33, 21.4, -90); m.spawn(-38.4, -24.4, -90, -0.3);
  });
  return {
    id: 'insel', name: 'Insel', blurb: 'Riesig: Vulkan, gestrandete Schiffe und Pfahldörfer im Meer', accent: '#ffcf3a', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [54, 38], killY: -3.4,
    loot: [{ kind: 11, x: 0, y: 6.84, z: 2.8 }, { kind: 12, x: 10, y: 0, z: -20 }, { kind: 12, x: -10, y: 0, z: 20 }, { kind: 10, x: -8.4, y: -0.2, z: -31 }, { kind: 10, x: 8.4, y: -0.2, z: 31 }, { kind: 10, x: -49, y: 0, z: -1 }, { kind: 10, x: 49, y: 0, z: 1 }],
    places: [{ name: 'Höhle hinter dem Wasserfall', x: 10, y: 0, z: -20.2, r: 3.2 }, { name: 'Piratenhöhle', x: -10, y: 0, z: 20.2, r: 3.2 }, { name: 'Laderaum im Schiff', x: -9, y: -0.2, z: -31, r: 4 }, { name: 'Lavakammer', x: 0, y: 0, z: 0, r: 4.5 }],
    look: {
      skyTop: 0x2a8fd0, skyHorizon: 0xd6f1ee, ground: 0x3fa6a0,
      sun: [0.42, 0.78, 0.4], sunColor: 0xfff3d6, sunPower: 3.4,
      ambient: 0xcdeefa, ambientGround: 0xc4b078, ambientPower: 1.5,
      fog: 0xcfeceb, fogNear: 75, fogFar: 260, horizon: 'berge', water: { y: -0.9, color: 0x12a0a8 }, wet: { sand: 0.12 }, grass: { on: 'gras', open: true, dry: false, n: 3600 },
    },
  };
}
