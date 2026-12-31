import { Builder, type MapDef } from './builder';

const TILE = 0xf0f4f4, POOL = 0x6fcfe0, DEEP = 0x3fb3d0, LAWN = 0x7fae4c, WHITE = 0xf4f1e8, TURQ = 0x27a9b5, YELLOW = 0xf7c531, RED = 0xe4503f, WOOD = 0xc29058, BLUE = 0x2f7fc0, PATH = 0xd9cdb4;

/** Freibad an einem heißen Tag. Flaches Becken in der Mitte, Sprungturm und Rutschen führen hinein. */
export function freibad(): MapDef {
  const b = new Builder();
  // Becken: Boden zwei Meter tief, knietief Wasser drin
  b.box(0, 0, 28, 16, -3, 1.2, 'kachel', POOL);
  b.box(0, 0, 8, 7, -1.8, 2.3, 'kachel', TILE);
  b.zone(0, 0, 4.6, 0.5); b.zone(-23, 2, 4.8); b.zone(23, -2, 4.8);

  b.both((m) => {
    m.box(0, -17, 68, 18, -3, 3, 'kachel', TILE); m.box(-24, 0, 20, 16, -3, 3, 'gras', LAWN);
    m.box(0, -26.5, 70, 1, 0, 6, 'putz', WHITE); m.box(-34.5, 0, 1, 54, 0, 6, 'putz', WHITE); m.box(0, -25.95, 68, 0.12, 4.6, 0.6, 'putz', TURQ); m.box(-33.95, 0, 0.12, 52, 4.6, 0.6, 'putz', TURQ);
    // Beckenrand und Startblöcke
    m.box(0, -8.25, 28.6, 0.5, 0, 0.12, 'kachel', DEEP); m.box(-14.2, 0, 0.5, 17, 0, 0.12, 'kachel', DEEP);
    // Raus kommt man über die schrägen Ufer oder die Insel
    m.ramp(-11, -4.8, 6, 5, -1.8, 1.8, 1, 'kachel', DEEP); m.box(0, -5.75, 2.4, 4.6, 0, 0.3, 'holz', WOOD); m.box(-5, -1.6, 2, 2, -1.8, 1.2, 'kachel', YELLOW); m.box(8.4, -5, 2.4, 1.2, -1.8, 2.4, 'kachel', TILE);
    m.box(-2.6, -2.2, 1.6, 1.6, 0.5, 1.2, 'blech', RED);
    // Sprungturm mit Brett übers Becken
    m.box(6, -12.4, 5, 4, 4.2, 0.4, 'beton', WHITE); for (const x of [4, 8]) for (const z of [-14, -10.8]) m.box(x, z, 0.6, 0.6, 0, 4.2, 'beton', TURQ);
    m.box(6, -8.2, 1.4, 4.6, 4.35, 0.25, 'blech', BLUE); m.ramp(13.5, -12.6, 10, 2.6, 0, 4.6, 1, 'beton', WHITE); m.box(4, -10.5, 1.2, 0.2, 4.6, 0.9, 'stahl', YELLOW); m.box(8, -10.5, 1.2, 0.2, 4.6, 0.9, 'stahl', YELLOW);
    m.deco({ kind: 'schirm', x: 8, y: 4.6, z: -13.4, s: 0.9, color: YELLOW });
    // Rutschenturm mit zwei Rutschen
    m.box(-24, -18.5, 6, 6, 4.2, 0.4, 'holz', WOOD); for (const x of [-26.6, -21.4]) for (const z of [-21, -16]) m.box(x, z, 0.5, 0.5, 0, 4.2, 'holz', BLUE);
    m.ramp(-25.4, -11.5, 2.4, 8, 0, 4.6, 3, 'holz', WOOD); m.ramp(-15.5, -17, 11, 2, 0, 4.6, 1, 'blech', YELLOW); m.deco({ kind: 'rutsche', x: -15.5, y: 2.3, z: -17, w: 11, h: 4.6, s: 2.1, rot: 2, color: RED });
    m.ramp(-22.2, -10.5, 2, 10, 0, 4.6, 3, 'blech', TURQ); m.deco({ kind: 'rutsche', x: -22.2, y: 2.3, z: -10.5, w: 10, h: 4.6, s: 2.1, rot: 1, color: YELLOW });
    m.zelt(-24, -18.5, 7.2, 4, 1.8, RED); for (const x of [-26.7, -21.3]) for (const z of [-21.2, -15.8]) m.box(x, z, 0.2, 0.2, 4.6, 2.6, 'stahl', WHITE);
    // Umkleiden mit Dachterrasse
    m.box(-6, -23, 30, 5, 4.2, 0.4, 'beton', WHITE); m.box(-3, -20.6, 16, 0.2, 4.6, 0.9, 'blech', TURQ);
    for (const [x, c] of [[-19.4, RED], [-15, YELLOW], [-10.6, BLUE], [-6.2, RED], [-1.8, YELLOW], [2.6, BLUE], [8.6, RED]] as const) m.box(x, -23.6, 0.4, 3.8, 0, 4.2, 'holz', c);
    for (const x of [-12.8, -4, 5.6]) m.box(x, -21.6, 3.2, 0.3, 0, 2.6, 'holz', TURQ);
    m.box(6, -17.4, 2.4, 6.4, 4.25, 0.35, 'holz', WOOD); m.box(-9, -23.4, 2.4, 1.6, 4.6, 1.2, 'holz', YELLOW);
    // Kiosk
    m.box(-26.6, 18.5, 5, 5, 0, 3.2, 'putz', YELLOW); m.box(-26.6, 18.5, 5.8, 5.8, 3.2, 0.25, 'holz', RED); m.deco({ kind: 'markise', x: -24.1, y: 2.9, z: 18.5, w: 4.6, s: 1.5, rot: 1, color: RED }); m.deco({ kind: 'sign', x: -23.6, y: 3.9, z: 18.5, s: 0.75, rot: 1, text: 'POMMES', color: 0xb8322a }); m.deco({ kind: 'window', x: -24.07, y: 1.7, z: 18.5, s: 0.8, rot: 1 });
    m.box(-20, 14.5, 2.4, 2.4, 0, 1.2, 'holz', WOOD);
    // Deckung: Hecken, Bänke, Spielgeräte
    m.box(-18, 4.4, 1.4, 5.6, 0, 2.4, 'gras', 0x5c8f3c); m.box(-18, -3.4, 1.4, 4, 0, 1.3, 'gras', 0x5c8f3c); m.box(-26, -5.4, 5, 1.2, 0, 1.3, 'gras', 0x5c8f3c); m.box(-28.4, 9.4, 5, 1.4, 0, 2.4, 'gras', 0x5c8f3c);
    m.box(-12, -11.5, 4, 1.2, 0, 1.25, 'holz', BLUE); m.box(-1.6, -13.5, 1.3, 4, 0, 2.4, 'kachel', TURQ); m.box(20.6, -17.6, 5, 1.3, 0, 2.4, 'putz', TURQ); m.box(27, -11, 2.4, 2.4, 0, 1.3, 'holz', YELLOW); m.box(14.8, -20.6, 2.2, 2.2, 0, 1.3, 'holz', RED);
    // Deko
    for (const [x, z, c] of [[-22, 6.4, RED], [-28.4, 4.6, BLUE], [-29.8, -3, YELLOW], [12.5, -16.6, BLUE], [24.6, -22.6, RED], [-15.8, 12, YELLOW]] as const) { m.deco({ kind: 'schirm', x, y: 0, z, color: c }); m.deco({ kind: 'liege', x: x + 1.1, y: 0, z: z + 0.3, color: c }); m.deco({ kind: 'liege', x: x - 1.1, y: 0, z: z + 0.3, color: c }); }
    for (const [x, z, h] of [[-31.8, 12.6, 6], [18.4, -24.2, 5.4], [30.8, -20.6, 6]] as const) { m.clip(x, z, 0.4, 0, h - 0.6); m.deco({ kind: 'palme', x, y: 0, z, s: 1, h }); }
    for (const [x, z, s] of [[-29, -30, 2.4], [-14, -30.5, 2.8], [2, -30, 2.5], [17, -30.5, 2.9], [-38, -14, 2.7], [-38, 2, 2.4], [-38, 17, 2.8]] as const) m.deco({ kind: 'tree', x, y: 1.5, z, s, color: 0x5f9143 });
    m.deco({ kind: 'girlande', x: -23, y: 5.2, z: 0, w: 21 }); m.deco({ kind: 'girlande', x: 0, y: 3.2, z: -8.6, w: 27 }); for (const x of [-13.6, 13.6]) m.box(x, -8.7, 0.12, 0.12, 0, 3.3, 'stahl', WHITE);
    m.deco({ kind: 'sign', x: 22, y: 3.2, z: -25.9, s: 1.1, text: 'FREIBAD', color: BLUE }); m.box(-6, -16, 2.6, 1.6, 0, 0.02, 'pflaster', PATH);
    m.spawn(-31.6, -14, -90); m.spawn(-31.6, -7.6, -90); m.spawn(-31.6, 0.6, -90); m.spawn(-31.6, 6.8, -90); m.spawn(-30.8, 23.4, -60); m.spawn(-18, 23.4, -45);
  });
  return {
    id: 'freibad', name: 'Freibad', blurb: 'Rutschen, Sprungturm und ein Becken in der Mitte', accent: '#34d3e6',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 26], killY: -10,
    look: {
      skyTop: 0x2f8fe0, skyHorizon: 0xd6f0fa, ground: 0x6a9a58,
      sun: [0.42, 0.85, 0.32], sunColor: 0xfff6dc, sunPower: 3.3,
      ambient: 0xd2ecfa, ambientGround: 0x9fb7a0, ambientPower: 1.3,
      fog: 0xd6ecf2, fogNear: 70, fogFar: 220, horizon: 'wald', clean: true, water: { y: -1.35, color: 0x3fc4dc }, grass: { on: 'gras', open: true, dry: false, n: 2200 },
    },
  };
}
