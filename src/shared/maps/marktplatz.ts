import { Builder, type MapDef } from './builder';

const CREAM = 0xf2e4c6, OCHRE = 0xe2ab62, ROSE = 0xdb8f76, SKY = 0x9dbec6, TILE = 0xb9603c, SAND = 0xdcc79f, WOOD = 0x9b6b40, STONE = 0xb0a48e, BLUE = 0x2f6f94, GREEN = 0x4f7f5a, RED = 0xc2452f;

/** Marktplatz einer Altstadt am Mittelmeer. Mittig der Glockenturm auf seinem Sockel, zwei lange Balkone darüber. */
export function marktplatz(): MapDef {
  const b = new Builder();
  b.box(0, 0, 68, 52, -2, 2, 'pflaster', STONE);
  // Glockenturm auf einem Sockel
  b.box(0, 0, 12, 12, 0, 2.6, 'beton', SAND);
  b.box(0, 0, 3.4, 3.4, 2.6, 9.4, 'putz', CREAM);
  b.deco({ kind: 'dach', x: 0, y: 12, z: 0, s: 2.1, h: 3, color: TILE });
  b.zone(0, 0, 5.5, 2.6);
  b.zone(-21, 0, 5); b.zone(21, 0, 5);

  b.both((m) => {
    // Häuserzeilen: jedes Haus mit eigener Farbe, Höhe und Dach
    for (const [x, w, h, c] of [[-28, 12, 9, OCHRE], [-16, 12, 11, CREAM], [-3.5, 13, 9.6, ROSE], [9, 12, 10.6, SKY], [21, 12, 9.2, OCHRE], [30.5, 7, 11, CREAM]] as const) {
      m.box(x, -28.5, w, 5, 0, h, 'putz', c); m.ramp(x, -28.5, w, 5, h, 2.2, 3, 'ziegel', TILE);
      for (let k = -w / 2 + 2; k < w / 2 - 1; k += 3.4) m.deco({ kind: 'window', x: x + k, y: 7, z: -25.97, s: 0.95, color: h > 10 ? BLUE : GREEN });
    }
    for (const [z, w, h, c] of [[-20, 14, 10.4, ROSE], [-7, 12, 9, CREAM], [5, 12, 11, OCHRE], [18.5, 15, 9.6, SKY]] as const) {
      m.box(-36.5, z, 5, w, 0, h, 'putz', c); m.ramp(-36.5, z, 5, w, h, 2.2, 1, 'ziegel', TILE);
      for (let k = -w / 2 + 2; k < w / 2 - 1; k += 3.4) for (const y of [3.4, 7]) if (y > 4 || (z < 0 && z > -10)) m.deco({ kind: 'window', x: -33.97, y, z: z + k, s: 0.95, rot: 1, color: h > 10 ? GREEN : BLUE });
    }
    // Treppen auf den Sockel
    m.ramp(-9.5, 2.5, 7, 4, 0, 2.6, 0, 'beton', SAND);
    m.ramp(3.5, -9, 4, 6, 0, 2.6, 2, 'beton', SAND);
    m.deco({ kind: 'window', x: 0, y: 9.4, z: -1.67, s: 0.7, rot: 2, color: BLUE }); m.box(0, 0, 3.8, 3.8, 7.6, 0.35, 'beton', SAND); m.deco({ kind: 'window', x: 0, y: 5.4, z: -1.67, s: 0.7, rot: 2, color: GREEN });
    // Langer Balkon an der Nordseite
    m.box(0, -21, 40, 3.4, 4.2, 0.4, 'holz', WOOD);
    m.box(-9, -19.45, 14, 0.25, 4.6, 0.9, 'holz', BLUE);
    m.box(9, -19.45, 14, 0.25, 4.6, 0.9, 'holz', BLUE);
    for (const x of [-18, -6, 6, 18]) m.box(x, -21, 0.7, 0.7, 0, 4.2, 'beton', SAND);
    m.ramp(-25, -21, 10, 3.4, 0, 4.6, 0, 'holz', WOOD);
    m.box(23, -21, 6, 5, 0, 4.6, 'putz', CREAM);
    m.ramp(23, -15, 4, 7, 0, 4.6, 3, 'holz', WOOD);
    // Brücke vom Balkon zum Sockel
    m.ramp(0, -12.65, 2.6, 13.3, 2.6, 2, 3, 'holz', WOOD);
    // Markthalle im Eck, begehbar, mit Dach als Aussichtspunkt
    m.box(-27.5, 10, 9, 0.6, 0, 4, 'putz', CREAM);
    m.box(-27.5, 20, 9, 0.6, 0, 4, 'putz', CREAM);
    m.box(-23.3, 11.7, 0.6, 2.8, 0, 4, 'putz', CREAM);
    m.box(-23.3, 18.4, 0.6, 2.6, 0, 4, 'putz', CREAM);
    m.box(-28, 15, 11, 11, 4, 0.4, 'ziegel', TILE);
    m.box(-19.5, 21, 5, 4, 0, 2.2, 'putz', ROSE);
    m.box(-21, 18, 2.4, 2.2, 0, 3.3, 'holz', WOOD);
    // Deckung auf dem Platz: Kisten, Mauern, Marktstände
    m.box(-14, 9.5, 2.4, 2.4, 0, 2.4, 'holz', WOOD);
    m.box(-14, 12, 2.4, 2.4, 0, 1.2, 'holz', WOOD);
    m.box(-11.6, 10.5, 1.6, 1.6, 0, 1.2, 'holz', WOOD);
    m.box(-17, -6.5, 1.2, 9, 0, 2.6, 'putz', OCHRE);
    m.box(-25, -8, 6, 1.2, 0, 1.2, 'beton', STONE);
    m.box(-9, -14.5, 5, 1.2, 0, 1.25, 'beton', STONE);
    m.box(-26, 1.5, 2.6, 2.6, 0, 1.3, 'beton', SAND); m.deco({ kind: 'brunnen', x: -26, y: 1.3, z: 1.5, s: 1.1, color: SAND });
    m.box(10, 15.5, 6, 1.4, 0, 2.6, 'putz', CREAM);
    // Deko
    m.deco({ kind: 'markise', x: 10, y: 2.5, z: 14.7, w: 6, s: 1.8, rot: 2, color: RED }); m.deco({ kind: 'markise', x: -9, y: 2.7, z: -14.4, w: 5, s: 1.7, h: 2.7, color: BLUE });
    m.deco({ kind: 'markise', x: -23, y: 3, z: 18.4, w: 2.6, s: 1.5, rot: 1, color: GREEN });
    m.deco({ kind: 'sign', x: 9, y: 4.6, z: -25.9, s: 0.75, text: 'MARKT', color: BLUE });
    m.deco({ kind: 'girlande', x: -20, y: 7.4, z: -9, w: 27, rot: 1 }); m.deco({ kind: 'girlande', x: 14, y: 7.6, z: -13, w: 24, rot: 1 });
    for (const [x, z, k] of [[-17, -1.2, 0.55], [-25, -9.4, 0.6], [12.4, -17.6, 0.7], [-22.4, 8.4, 0.7]] as const) m.deco({ kind: 'tree', x, y: 0, z, s: k, color: 0x5f8a45 });
    m.clip(-31.5, -2.5, 0.4, 0, 5); m.clip(15.5, -24.4, 0.4, 0, 5); m.deco({ kind: 'palme', x: -31.5, y: 0, z: -2.5, s: 1, h: 5.5 }); m.deco({ kind: 'palme', x: 15.5, y: 0, z: -24.4, s: 0.9, h: 5 });
    m.deco({ kind: 'lamp', x: -17, y: 2.6, z: -10.4, h: 1.6 }); m.deco({ kind: 'lamp', x: 10, y: 0, z: 17.2, h: 3.4 });
    m.spawn(-31, -23, -120); m.spawn(-31, -14, -90); m.spawn(-30, 14, -90);
    m.spawn(-30, 5, -90); m.spawn(-30, 23.5, -60); m.spawn(-14, 23, -30);
  });
  return {
    id: 'marktplatz', name: 'Marktplatz', blurb: 'Altstadt in der Sonne, Glockenturm in der Mitte', accent: '#ff7a3c',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 26], killY: -10,
    look: {
      skyTop: 0x3f94cf, skyHorizon: 0xf3e6c8, ground: 0x8a8070,
      sun: [0.55, 0.75, 0.36], sunColor: 0xffe2b0, sunPower: 3.1,
      ambient: 0xbfdcec, ambientGround: 0x8d7355, ambientPower: 1.25,
      fog: 0xefdcb8, fogNear: 60, fogFar: 190, horizon: 'stadt', wet: { pflaster: 0.8 }, mirror: true, grass: { on: 'pflaster', open: false, dry: false, n: 1100 },
    },
  };
}
