import { Builder, type MapDef } from './builder';

const STONE = 0xb9b2a4, DARK = 0x8d887f, MOSS = 0xa3a88a, GRASS = 0x7f9f52, ROOF = 0xa8452f, BLUE = 0x35588a, WOOD = 0x7d5636, PLANK = 0xa07a4c, CREAM = 0xe9dcc0, STRAW = 0xd9b45a, EARTH = 0xa88c62, GOLD = 0xe8b52e;
/** Höhe des Burghofs. Darunter läuft der Kanal */
const C = 2.4;

/** Haus mit zwei Türen und begehbarem Satteldach */
function haus(m: Builder, x: number, z: number, w: number, d: number, wall: number, roof: number) {
  const t = 0.5, h = 3.1, W = w / 2 - t / 2, D = d / 2 - t / 2, s = (w - 2.2) / 2, q = (d - 2.2) / 2;
  m.box(x, z - D, w, t, 0, h, 'putz', wall); m.box(x + W, z, t, d - 1, 0, h, 'putz', wall);
  for (const k of [-1, 1]) { m.box(x + k * (1.1 + s / 2), z + D, s, t, 0, h, 'putz', wall); m.box(x - W, z + k * (1.1 + q / 2 - 0.25), t, q - 0.5, 0, h, 'putz', wall); }
  m.box(x, z, w + 0.6, d + 0.6, h, 0.3, 'holz', WOOD);
  m.ramp(x, z - d / 4 - 0.15, w + 0.6, d / 2 + 0.3, h + 0.3, 1.9, 2, 'ziegel', roof); m.ramp(x, z + d / 4 + 0.15, w + 0.6, d / 2 + 0.3, h + 0.3, 1.9, 3, 'ziegel', roof);
  m.deco({ kind: 'window', x: x + w / 2 + 0.03, y: 1.8, z, s: 0.7, rot: 1, color: WOOD }); m.deco({ kind: 'window', x, y: 1.8, z: z - d / 2 - 0.03, s: 0.7, rot: 2, color: WOOD });
}

/** Große Ritterburg mit Wassergraben, zwei Dörfern und Turnierplätzen. Unter der Burg läuft ein Kanal. */
export function burg(): MapDef {
  const b = new Builder();
  // Burgberg: oben der Hof, darunter Kanal und Schatzkammer
  b.box(0, 0, 40, 32, 1.9, 0.5, 'pflaster', STONE); b.box(0, 0, 40, 10, -3, 1.7, 'fels', DARK); b.box(0, 0, 9, 9.8, -3, 2.8, 'pflaster', STONE);
  // Bergfried: unten die Halle, oben die Plattform mit dem Turm
  b.box(0, 0, 14, 11, C + 3.6, 0.4, 'holz', WOOD); b.box(0, 0, 4.6, 4.6, C + 4, 6, 'fels', STONE); b.deco({ kind: 'dach', x: 0, y: C + 10, z: 0, s: 2.8, h: 5.5, color: BLUE });
  b.zone(0, 0, 4.4, C); b.zone(-39, 0, 5.5); b.zone(39, 0, 5.5); b.zone(6, -32, 5.5); b.zone(-6, 32, 5.5);

  b.both((m) => {
    // Land ringsum und der Graben
    m.box(0, -32.5, 106, 21, -3, 3, 'gras', GRASS); m.box(-39.5, 0, 27, 44, -3, 3, 'gras', GRASS); m.box(0, -19, 52, 6, -3, 1.7, 'sand', EARTH); m.box(-23, 0, 6, 32, -3, 1.7, 'sand', EARTH);
    m.box(0, -44, 110, 3, -3, 12, 'fels', DARK); m.box(-54, 0, 3, 90, -3, 12, 'fels', DARK);
    m.ramp(-12, -20.5, 3.4, 3, -1.3, 1.3, 3, 'sand', EARTH); m.ramp(13, -20.5, 3.4, 3, -1.3, 1.3, 3, 'sand', EARTH); m.ramp(-24.5, -10, 3, 3.4, -1.3, 1.3, 1, 'sand', EARTH); m.ramp(-24.5, 11, 3, 3.4, -1.3, 1.3, 1, 'sand', EARTH);
    // Fundament mit Kanal
    m.box(0, -10.5, 40, 11, -3, 4.9, 'fels', DARK); m.box(-12.4, -3.4, 15.2, 3.2, -3, 4.9, 'fels', DARK); m.box(12.4, -3.4, 15.2, 3.2, -3, 4.9, 'fels', DARK); m.ramp(-6, 0, 3, 3.4, -1.3, 1.1, 0, 'fels', STONE);
    m.deco({ kind: 'ranke', x: -20.03, y: 1.9, z: 0, w: 3.4, h: 2, rot: 3 }); m.deco({ kind: 'truhe', x: 2.6, y: -0.2, z: -4.1, s: 1, color: GOLD }); m.deco({ kind: 'fackel', x: -4.2, y: 1, z: -4.6 }); m.deco({ kind: 'fackel', x: -13, y: 0.7, z: -1.65 });
    // Zugbrücke und Seitensteg
    m.ramp(0, -19, 5, 6.2, 0, C, 2, 'holz', WOOD); for (let i = 0; i < 5; i++) m.box(-25.4 + i * 1.2, 0, 1.24, 3, 0.28 + i * 0.48, 0.2, 'holz', PLANK);
    // Ringmauer mit Wehrgang
    m.box(-11.5, -14.5, 17, 3, C, 4, 'fels', STONE); m.box(11.5, -14.5, 17, 3, C, 4, 'fels', STONE); m.box(0, -14.5, 6, 3, C + 2.9, 1.1, 'fels', STONE);
    m.box(-18.5, -7.75, 3, 10.5, C, 4, 'fels', STONE); m.box(-18.5, 7.75, 3, 10.5, C, 4, 'fels', STONE); m.box(-18.5, 0, 3, 5, C + 2.9, 1.1, 'fels', STONE);
    for (let x = -13.8; x <= 14; x += 2.3) m.box(x, -15.75, 1.2, 0.5, C + 4, 1, 'fels', STONE); for (let z = -9.2; z <= 9.3; z += 2.3) m.box(-19.75, z, 0.5, 1.2, C + 4, 1, 'fels', STONE);
    // Ecktürme mit Dach
    for (const k of [-1, 1]) {
      const x = k * 18.5, z = -14.5; m.box(x, z, 7, 7, -3, C + 7, 'fels', STONE); for (const i of [-1, 1]) for (const j of [-1, 1]) m.box(x + i * 3, z + j * 3, 0.9, 0.9, C + 4, 3.2, 'fels', DARK);
      m.box(x, z, 7.6, 7.6, C + 7.2, 0.4, 'holz', WOOD); m.deco({ kind: 'dach', x, y: C + 7.6, z, s: 3.9, h: 4.6, color: k < 0 ? ROOF : BLUE }); m.box(x, z - 3.2, 5, 0.4, C + 4, 0.9, 'fels', STONE); m.box(x + k * 3.2, z, 0.4, 5, C + 4, 0.9, 'fels', STONE);
    }
    m.ramp(-9.5, -11.9, 11, 2.2, C, 4, 1, 'fels', DARK);
    m.deco({ kind: 'banner', x: -5, y: C + 3.3, z: -16.03, w: 1.6, h: 3, rot: 2, color: BLUE }); m.deco({ kind: 'banner', x: 5, y: C + 3.3, z: -16.03, w: 1.6, h: 3, rot: 2, color: BLUE }); m.deco({ kind: 'banner', x: -20.03, y: C + 3.3, z: -4.4, w: 1.6, h: 3, rot: 3, color: ROOF }); m.deco({ kind: 'banner', x: -20.03, y: C + 3.3, z: 4.4, w: 1.6, h: 3, rot: 3, color: ROOF });
    // Bergfried: Wände, Brücke zum Wehrgang
    m.box(-4.2, -5.1, 5.6, 0.8, C, 3.6, 'fels', STONE); m.box(4.2, -5.1, 5.6, 0.8, C, 3.6, 'fels', STONE); m.box(-6.6, -3.2, 0.8, 3.8, C, 3.6, 'fels', STONE); m.box(-6.6, 3.2, 0.8, 3.8, C, 3.6, 'fels', STONE);
    m.box(0, -9.25, 2.6, 7.5, C + 3.6, 0.4, 'holz', PLANK); m.box(-4.4, -5.3, 5, 0.4, C + 4, 0.9, 'fels', STONE); m.box(4.4, -5.3, 5, 0.4, C + 4, 0.9, 'fels', STONE); m.box(-6.8, -2.5, 0.4, 4, C + 4, 0.9, 'fels', STONE);
    m.box(-3.6, -2.4, 1, 1, C, 3.6, 'fels', DARK); m.box(3.6, -2.4, 1, 1, C, 3.6, 'fels', DARK); m.deco({ kind: 'banner', x: 0, y: C + 9, z: -2.33, w: 2, h: 3.6, rot: 2, color: GOLD }); m.deco({ kind: 'fackel', x: -2, y: C + 2, z: -4.65 });
    // Burghof
    m.box(-11.5, 5, 4.6, 1.8, C, 1.3, 'holz', WOOD); m.box(-14.6, -5.4, 2, 2, C, 1.3, 'holz', PLANK); m.box(-10.4, -8, 1.8, 1.8, C, 1.3, 'holz', PLANK); m.box(-10.4, -8, 1.2, 1.2, C + 1.3, 1, 'holz', WOOD); m.clip(12, -7.6, 1.6, C, 1.6); m.deco({ kind: 'brunnen', x: 12, y: C, z: -7.6, s: 1, color: DARK });
    m.box(-14.6, 9.6, 4.6, 4, C + 2.6, 0.25, 'holz', STRAW); for (const z of [7.8, 11.4]) m.box(-12.5, z, 0.3, 0.3, C, 2.6, 'holz', WOOD); m.box(-15.4, 11.8, 2.2, 1.6, C, 1.2, 'sand', STRAW);

    // Dorf im Westen
    haus(m, -42, -14, 10, 8, CREAM, ROOF); haus(m, -34, 13, 9, 8, 0xd8b98c, 0x6b5a4a); haus(m, -46, 15, 8, 7, CREAM, 0x7a3a30);
    m.ramp(-36, 6.3, 2.4, 4.8, 0, 3.4, 2, 'holz', PLANK); m.box(-32.3, 28.4, 8.4, 1.4, 4, 0.3, 'holz', PLANK); m.ramp(-34.4, -17.3, 5.2, 2.6, 0, 3.4, 1, 'sand', STRAW); m.box(-40.3, 16.4, 4, 1.6, 3.6, 0.3, 'holz', PLANK);
    for (const [x, z, c] of [[-46.5, -4.6, ROOF], [-33, -5.4, BLUE], [-45.5, 6.6, STRAW]] as const) { m.box(x, z, 3.6, 1.2, 0, 1.1, 'holz', PLANK); m.deco({ kind: 'markise', x, y: 2.9, z: z - 0.7, w: 4, s: 1.8, h: 2.9, color: c }); }
    m.clip(-39, 0, 1.8, 0, 1.7); m.deco({ kind: 'brunnen', x: -39, y: 0, z: 0, s: 1.1, color: DARK }); m.box(-31, 3.6, 1.4, 4.4, 0, 1.3, 'fels', MOSS); m.box(-29.8, -8.6, 1.4, 4, 0, 1.3, 'fels', MOSS);
    // Windmühle, oben eine Galerie
    m.box(-41, 32, 5.4, 5.4, 0, 9, 'putz', CREAM); m.deco({ kind: 'dach', x: -41, y: 9, z: 32, s: 3.2, h: 3, color: WOOD }); m.deco({ kind: 'windrad', x: -41, y: 8.4, z: 28.7, s: 6, color: WOOD });
    m.box(-41, 32, 9.4, 9.4, 3.9, 0.3, 'holz', PLANK); for (const i of [-1, 1]) for (const j of [-1, 1]) m.box(-41 + i * 4.2, 32 + j * 4.2, 0.4, 0.4, 0, 3.9, 'holz', WOOD); m.ramp(-31.8, 34.6, 9, 2.4, 0, 4.2, 1, 'holz', PLANK); m.box(-41, 27.5, 6, 0.2, 4.2, 0.9, 'holz', WOOD);
    // Scheune
    m.box(-22, 36.8, 12, 0.5, 0, 4, 'holz', ROOF); m.box(-22, 28.2, 5, 0.5, 0, 4, 'holz', ROOF); m.box(-27.8, 32.5, 0.5, 9, 0, 4, 'holz', ROOF); m.box(-22, 32.5, 12.4, 9.4, 4, 0.3, 'holz', WOOD); m.ramp(-22, 30.1, 12.4, 4.7, 4.3, 2, 2, 'holz', 0x6b5a4a); m.ramp(-22, 34.9, 12.4, 4.7, 4.3, 2, 3, 'holz', 0x6b5a4a);
    m.box(-25.4, 34.8, 4, 3, 0, 1.2, 'sand', STRAW); m.box(-26, 35.4, 2.8, 1.8, 1.2, 1.2, 'sand', STRAW); m.box(-18.4, 35.6, 2, 2, 0, 1.2, 'sand', STRAW);

    // Turnierplatz im Norden
    m.box(6, -32, 14, 0.25, 0, 1.2, 'holz', CREAM); for (const x of [-4.5, 16.5]) for (const z of [-36.5, -27.5]) m.box(x, z, 0.3, 3.4, 0, 1.2, 'holz', PLANK);
    m.box(6, -39.6, 14, 2.4, 0, 1, 'holz', WOOD); m.box(6, -41, 14, 1.6, 1, 1, 'holz', WOOD); m.deco({ kind: 'banner', x: 1, y: 7, z: -42.45, w: 2, h: 4, color: ROOF }); m.deco({ kind: 'banner', x: 6, y: 7.4, z: -42.45, w: 2.4, h: 4.4, color: GOLD }); m.deco({ kind: 'banner', x: 11, y: 7, z: -42.45, w: 2, h: 4, color: BLUE });
    for (const [x, z, c] of [[24, -36, ROOF], [31, -30, BLUE]] as const) { m.box(x, z, 3.4, 3.4, 0, 2.3, 'holz', c, true); m.zelt(x, z, 2.2, 2.7, 2, c); for (let k = 0; k < 8; k++) m.deco({ kind: 'plane', x: x + Math.cos(k * 0.785) * 2.1, y: 0, z: z + Math.sin(k * 0.785) * 2.1, w: 1.75, h: 2.2, rot: 1 - k / 2, color: k % 2 ? CREAM : c }); }
    // Katapult: wirft einen auf die Burgmauer
    m.pad(12, -25.6, 2, 0, [0, 18.8, 10.4], GOLD); m.deco({ kind: 'katapult', x: 12, y: 0, z: -28.4, s: 1, color: WOOD });
    // Hügel mit Ruine, von dort sieht man auf die Mauer
    m.box(-17, -34, 16, 12, 0, 1.3, 'gras', GRASS); m.box(-18, -35, 11, 8, 1.3, 1.3, 'gras', GRASS); m.box(-18.5, -35.5, 7, 5, 2.6, 1.8, 'fels', MOSS); m.ramp(-7.5, -34, 3.4, 4, 0, 1.3, 1, 'gras', GRASS); m.ramp(-11, -35, 3, 3, 1.3, 1.3, 1, 'gras', GRASS); m.ramp(-13.2, -35.4, 3.6, 2.4, 2.6, 1.8, 1, 'fels', MOSS);
    m.box(-21.6, -37.6, 0.8, 0.8, 4.4, 2.6, 'fels', STONE); m.box(-15.6, -37.6, 0.8, 0.8, 4.4, 1.4, 'fels', STONE); m.box(-18.6, -33.2, 3, 0.5, 4.4, 1, 'fels', STONE);
    // Räuberhöhle in der Ecke: der Eingang steckt hinter Ranken
    m.box(-48.4, -35.6, 9, 1.4, 0, 4.2, 'fels', DARK); m.box(-43.2, -39, 1.4, 2.2, 0, 4.2, 'fels', DARK); m.box(-43.2, -35.6, 1.4, 1.4, 0, 4.2, 'fels', DARK); m.box(-47.8, -39, 10.4, 8, 3, 1.4, 'fels', DARK); m.box(-43.2, -42, 1.4, 1.6, 0, 3, 'fels', DARK);
    m.deco({ kind: 'ranke', x: -42.45, y: 3.2, z: -37.1, w: 2, h: 2.6, rot: 1 }); m.deco({ kind: 'ranke', x: -42.45, y: 4.3, z: -39, w: 6, h: 2.4, rot: 1 }); m.deco({ kind: 'truhe', x: -50.6, y: 0, z: -41, s: 1, rot: 1, color: GOLD }); m.deco({ kind: 'fackel', x: -48, y: 1.8, z: -36.35, rot: 2 });
    // Wald und Steine
    for (const [x, z, s] of [[-33, -38, 1.5], [-30, -31, 1.3], [-35, -27, 1.4], [-28, -25.4, 1.1], [-47, -26, 1.5], [21, -26.5, 1.2], [38, -38, 1.5], [44, -32, 1.3], [36, -24.8, 1.2], [47, -25, 1.5], [-50, 24, 1.4], [-31, 26, 1.2], [-17, 25.4, 1.2], [-13, 38.6, 1.3]] as const) { m.clip(x, z, 0.7, 0, 3); m.deco({ kind: 'tree', x, y: 0, z, s: s * 1.6, color: 0x5f8f3e }); }
    for (const [x, z, w, d, h] of [[-38, -33, 3, 2, 1.3], [-26, -29.6, 2.4, 2.4, 2.2], [40, -28.6, 3.4, 2, 1.3], [27, -24.6, 2, 2, 1.2], [-3.4, -25.4, 3, 1.4, 1.3], [-49.8, -8.6, 2.4, 2.4, 1.3], [-37, 23, 4, 1.4, 1.3], [-49, 30, 2.2, 3, 2.2], [-8, 28.4, 2.4, 2.4, 1.3]] as const) m.box(x, z, w, d, 0, h, 'fels', MOSS);
    for (const x of [-44, -26, -8, 24, 40]) m.deco({ kind: 'ranke', x, y: 8.6, z: -42.45, w: 9, h: 5 }); for (const z of [-22, -4, 14, 34]) m.deco({ kind: 'ranke', x: -52.45, y: 8.6, z, w: 9, h: 5, rot: 1 });
    m.deco({ kind: 'lamp', x: -28.4, y: 0, z: 2.6, h: 3 }); m.deco({ kind: 'lamp', x: 3.4, y: 0, z: -23, h: 3 }); m.deco({ kind: 'girlande', x: -39, y: 4.6, z: -6, w: 14 });
    m.spawn(-50, -20, -90); m.spawn(-50, 1, -90); m.spawn(-50, 9.6, -90); m.spawn(-37, -20.6, -90); m.spawn(-33, 38.6, -45); m.spawn(-28.6, 22, -60); m.spawn(-39, -29.4, -90); m.spawn(-29, -36, -90); m.spawn(-46, 37.6, -45);
  });
  return {
    id: 'burg', name: 'Ritterburg', blurb: 'Riesig: Burg mit Wassergraben, zwei Dörfer und ein Kanal', accent: '#6fa8ff', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [52.5, 42.5], killY: -12,
    loot: [{ kind: 11, x: 0, y: -0.2, z: 0 }, { kind: 10, x: -48, y: 0, z: -39 }, { kind: 10, x: 48, y: 0, z: 39 }, { kind: 12, x: -18.5, y: C + 4, z: -14.5 }, { kind: 12, x: 18.5, y: C + 4, z: 14.5 }, { kind: 10, x: -25, y: 0, z: 31 }, { kind: 10, x: 25, y: 0, z: -31 }],
    places: [{ name: 'Schatzkammer im Kanal', x: 0, y: -0.2, z: 0, r: 4.4 }, { name: 'Räuberhöhle', x: -48, y: 0, z: -39, r: 3.4 }, { name: 'Räuberversteck', x: 48, y: 0, z: 39, r: 3.4 }, { name: 'Windmühle', x: -41, y: 4.2, z: 28.6, r: 3 }],
    look: {
      skyTop: 0x3f86c9, skyHorizon: 0xe6eed8, ground: 0x5f7f48,
      sun: [-0.52, 0.62, -0.46], sunColor: 0xffefcf, sunPower: 3.2,
      ambient: 0xcfe2f4, ambientGround: 0x8f9468, ambientPower: 1.5,
      fog: 0xd3e2dc, fogNear: 70, fogFar: 240, horizon: 'berge', water: { y: -0.55, color: 0x3f7f86 }, wet: { fels: 0.2, pflaster: 0.25 }, grass: { on: 'gras', open: true, dry: false, n: 5200 },
    },
  };
}
