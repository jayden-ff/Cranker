import { Builder, type MapDef } from './builder';

const GRASS = 0x8fae5a, MOSS = 0xb4c08c, STONE = 0xe0d8b8, OLD = 0xc6bf9c, CLIFF = 0x9aa67c, SAND = 0xb59a6a, WOOD = 0x7a5636, PLANK = 0x9b7448;

/** Überwucherter Tempel im Dschungel. Zwei Bäche teilen die Map, oben auf dem Tempel sieht man alles. */
export function dschungel(): MapDef {
  const b = new Builder();
  b.box(0, 0, 68, 18, -2, 2, 'gras', GRASS);
  // Tempel aus drei Stufen
  b.box(0, 0, 15, 13, 0, 1.4, 'fels', OLD); b.box(0, 0, 11, 10, 1.4, 1.5, 'fels', MOSS); b.box(0, 0, 7.6, 7.6, 2.9, 1.7, 'fels', STONE);
  b.zone(0, 0, 4, 4.6); b.zone(-22, 0, 5); b.zone(22, 0, 5);

  b.both((m) => {
    m.box(0, -20.5, 68, 15, -2, 2, 'gras', GRASS); m.box(0, -11, 68, 4, -2, 1.1, 'sand', SAND);
    m.box(0, -28.5, 72, 3, -2, 11, 'fels', CLIFF); m.box(-35, 0, 2, 58, -2, 11, 'fels', CLIFF);
    // Treppe auf den Tempel, Stufe für Stufe
    for (let i = 0; i < 10; i++) m.box(-13.3 + i, 0, 1.02, 3.6, 0, 0.46 * (i + 1), 'fels', i % 2 ? STONE : MOSS);
    for (const z of [-2.2, 2.2]) m.box(-8.6, z, 2, 0.8, 0, 3.2, 'fels', OLD);
    // Säulen oben, eine ist umgestürzt
    m.box(-3.2, -3.2, 0.9, 0.9, 4.6, 2.6, 'fels', MOSS); m.box(3.2, -3.2, 0.9, 0.9, 4.6, 1.1, 'fels', STONE); m.deco({ kind: 'ranke', x: -3.2, y: 7.2, z: -3.68, w: 0.8, h: 2, rot: 2 });
    // Alte Terrasse an der Felswand
    m.box(-10, -20.75, 20, 7.5, 4, 0.4, 'fels', STONE);
    for (const [x, z] of [[-19.2, -17.6], [-13, -17.6], [-6.5, -17.6], [-0.8, -17.6], [-13, -23.8], [-4, -23.8]] as const) m.box(x, z, 1.1, 1.1, 0, 4, 'fels', OLD);
    m.ramp(-25, -21, 10, 3.6, 0, 4.4, 0, 'fels', MOSS);
    m.box(1.4, -20, 2.7, 3, 0, 3.3, 'fels', OLD); m.box(4, -20, 2.5, 3, 0, 2.2, 'fels', MOSS); m.box(6.5, -20, 2.5, 3, 0, 1.1, 'fels', STONE);
    m.box(-12, -17.2, 8, 0.4, 4.4, 0.9, 'fels', MOSS); m.box(-10, -21.5, 2.4, 2.4, 4.4, 1.2, 'fels', OLD);
    // Hängebrücke zum Tempel
    m.ramp(-1.6, -10.4, 2.2, 13.4, 4.4, 0.2, 2, 'holz', PLANK); for (const x of [-2.7, -0.5]) m.box(x, -10.4, 0.12, 12.8, 5.3, 0.12, 'holz', WOOD);
    // Stege und Furten über den Bach
    m.box(-19, -11, 3, 5.4, -0.25, 0.35, 'holz', PLANK); m.box(13, -11, 3, 5.4, -0.25, 0.35, 'holz', PLANK);
    m.ramp(-28.5, -11, 3, 4, -0.9, 0.9, 3, 'sand', SAND); m.ramp(6, -11, 3, 4, -0.9, 0.9, 2, 'sand', SAND); m.box(-8, -11, 1.6, 1.6, -0.9, 0.8, 'fels', MOSS); m.box(23, -11, 1.8, 1.8, -0.9, 0.8, 'fels', MOSS);
    // Deckung: Mauerreste, Steine, ein umgestürzter Stamm
    m.box(-17, 4.5, 1.2, 6, 0, 2.5, 'fels', MOSS); m.box(-17, -4.6, 1.2, 3.4, 0, 1.3, 'fels', STONE); m.box(-25.5, -5, 5, 1.2, 0, 1.3, 'fels', OLD);
    m.box(-27.5, 5.4, 1.2, 4.6, 0, 2.4, 'fels', STONE); m.box(-10.5, -7.7, 3.4, 1.4, 0, 1.3, 'fels', MOSS);
    m.box(17, -17, 6, 1.4, 0, 1.3, 'holz', WOOD); m.box(24.5, -19, 2.4, 2.4, 0, 2.4, 'fels', OLD); m.box(29, -16, 3, 1.4, 0, 1.3, 'fels', STONE);
    m.box(-22, -15.4, 2, 2, 0, 1.3, 'fels', MOSS); m.box(12, -23.5, 1.4, 5, 0, 2.5, 'fels', MOSS);
    // Bäume: der Stamm hält auf, die Krone hängt weit oben
    for (const [x, z, s, h] of [[-12, 7.4, 0.8, 9], [-30.5, -8, 0.9, 10], [19.5, -22.5, 1, 10], [-30.8, -14.8, 0.8, 8.5]] as const) { m.clip(x, z, s * 1.7, 0, 30); m.deco({ kind: 'urwaldbaum', x, y: 0, z, s, h }); }
    for (const [x, z, s] of [[-28, -29, 1.4], [-13, -29.5, 1.2], [3, -29, 1.5], [18, -29.3, 1.3], [-36, -20, 1.4], [-36, -5, 1.3], [-36, 11, 1.5]] as const) m.deco({ kind: 'urwaldbaum', x, y: 6, z, s, h: 6 + s * 3 });
    for (const [x, z] of [[-6, -16.3], [27, -24], [-23.6, 7.6]] as const) { m.clip(x, z, 0.4, 0, 5); m.deco({ kind: 'palme', x, y: 0, z, s: 0.95, h: 5.6 }); }
    // Pflanzen
    for (const [x, z, w, y, h] of [[-24, -26.95, 10, 9, 5], [-6, -26.95, 9, 9, 4], [13, -26.95, 10, 9, 6], [28, -26.95, 7, 9, 5]] as const) m.deco({ kind: 'ranke', x, y, z, w, h });
    for (const z of [-18, -3, 10]) m.deco({ kind: 'ranke', x: -33.95, y: 9, z, w: 9, h: 6, rot: 1 });
    m.deco({ kind: 'ranke', x: -10, y: 4.05, z: -16.98, w: 17, h: 1.7 }); m.deco({ kind: 'ranke', x: 3, y: 2.9, z: -5.03, w: 4, h: 1.4, rot: 2 }); m.deco({ kind: 'ranke', x: -16.38, y: 2.5, z: 4.5, w: 5, h: 1.6, rot: 1 });
    for (const [x, z, s] of [[-15.8, 1.6, 1.1], [-28.7, 7.4, 1.4], [-23.4, -6.1, 1.2], [-31, -3, 1.6], [-20.8, -8.4, 1.3], [-9, -8.6, 1.2], [8.4, -8.2, 1.4], [15, -13.6, 1.2], [21, -15, 1.4], [31.5, -22, 1.8], [10.6, -25.6, 1.5], [-31, -25, 1.7], [-3, -13.8, 1.1], [28, -8, 1.4], [7.9, -6.9, 1.1]] as const) m.deco({ kind: 'farn', x, y: 0, z, s });
    m.spawn(-31.5, -5.5, -90); m.spawn(-31.5, 1, -90); m.spawn(-31.5, 6.6, -90); m.spawn(-31.5, -18.5, -90); m.spawn(-31, 17, -90); m.spawn(-31, 24, -90);
  });
  return {
    id: 'dschungel', name: 'Dschungel', blurb: 'Alter Tempel, zwei Bäche und eine Hängebrücke', accent: '#7fd14a',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 27], killY: -10,
    look: {
      skyTop: 0x5fa9b8, skyHorizon: 0xe8f0c8, ground: 0x3f5f38,
      sun: [0.5, 0.72, -0.42], sunColor: 0xfff0b8, sunPower: 3.1,
      ambient: 0xcfe8cc, ambientGround: 0x8a9460, ambientPower: 1.7,
      fog: 0xc4d8a8, fogNear: 34, fogFar: 150, horizon: 'wald', water: { y: -0.45, color: 0x3f8f7a }, wet: { fels: 0.35 }, grass: { on: 'gras', open: true, dry: false, n: 3000 },
    },
  };
}
