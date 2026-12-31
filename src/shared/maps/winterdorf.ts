import { Builder, type MapDef } from './builder';

const SNOW = 0xf2f6fa, ICE = 0xa9d3e2, RED = 0xb8382f, GREEN = 0x2f6b55, CREAM = 0xeadfc6, WOOD = 0x8f6240, POST = 0xdfe6ea, NAVY = 0x2c4a6e, STONE = 0xa7adb3;

/** Ein Winterdorf in den Bergen. Die Dächer sind Wege, in der Mitte steht das Karussell auf dem Eis. */
export function winterdorf(): MapDef {
  const b = new Builder();
  b.box(0, 0, 66, 56, -2, 2, 'schnee', SNOW);
  // Zugefrorener Teich und Karussell
  b.box(0, 0, 21, 17, 0, 0.03, 'eis', ICE);
  b.box(0, 0, 9, 9, 0, 1.2, 'holz', RED);
  b.box(0, 0, 1.4, 1.4, 1.2, 3.4, 'stahl', POST);
  b.box(0, 0, 9.6, 9.6, 4.6, 0.4, 'holz', RED);
  b.zelt(0, 0, 5, 3.2, 2.2, RED);
  b.zone(0, 0, 4.4, 1.2); b.zone(-21, 0, 4.8); b.zone(21, 0, 4.8);

  b.both((m) => {
    // Schneewehen ringsum. Darüber hält eine unsichtbare Wand alle im Dorf.
    m.box(0, -27.5, 66, 3, 0, 3.4, 'schnee', SNOW); m.box(0, -27.5, 66, 3, 3.4, 14, 'schnee', SNOW, true);
    m.box(-33, 0, 3, 58, 0, 3.4, 'schnee', SNOW); m.box(-33, 0, 3, 58, 3.4, 14, 'schnee', SNOW, true);
    for (const [x, z, w, d, h] of [[-29, -23.5, 5, 5, 4.4], [-29.5, 23.5, 4, 5, 4.8]] as const) { m.box(x, z, w, d, 0, h, 'schnee', SNOW); m.box(x, z, w, d, h, 13, 'schnee', SNOW, true); }
    // Karussell: Pfosten, Aufgang, Geländer
    for (const x of [-4.1, 4.1]) m.box(x, -4.1, 0.5, 0.5, 1.2, 3.4, 'stahl', POST);
    m.ramp(-6.7, 1.5, 4.4, 3, 0, 1.2, 0, 'holz', WOOD);
    m.box(2, -4.35, 3.6, 0.3, 1.2, 0.9, 'holz', CREAM);
    // Langhaus: begehbar, Satteldach mit First
    m.box(-17, -21.7, 12, 0.6, 0, 3.4, 'putz', CREAM);
    m.box(-20.6, -13.3, 4.8, 0.6, 0, 3.4, 'putz', CREAM);
    m.box(-13, -13.3, 4, 0.6, 0, 3.4, 'putz', CREAM);
    m.box(-22.7, -19.8, 0.6, 4.4, 0, 3.4, 'putz', CREAM);
    m.box(-11.3, -15, 0.6, 4, 0, 3.4, 'putz', CREAM);
    m.box(-17, -17.5, 12.6, 9.4, 3.4, 0.3, 'holz', WOOD);
    m.ramp(-17, -19.9, 12.8, 4.8, 3.7, 1.8, 2, 'schnee', SNOW);
    m.ramp(-17, -15.1, 12.8, 4.8, 3.7, 1.8, 3, 'schnee', SNOW);
    // Schneewehe aufs Dach
    m.ramp(-5.6, -18, 10, 4.4, 0, 3.7, 1, 'schnee', SNOW);
    // Planke vom Dach zum Karussell
    m.box(-9.4, -10.2, 2.6, 2.6, 0, 4.6, 'holz', GREEN);
    m.box(-11.6, -11.6, 2.4, 2.4, 3.9, 0.3, 'holz', WOOD);
    m.ramp(-6.2, -8.4, 5, 2.2, 4.6, 0.4, 0, 'holz', WOOD);
    m.box(-3.4, -6.2, 2.4, 5.6, 4.6, 0.4, 'holz', WOOD);
    // Turmhaus mit Terrasse
    m.box(-24.5, 11, 7, 0.6, 0, 4.2, 'ziegel', RED);
    m.box(-15.8, 11, 3, 0.6, 0, 4.2, 'ziegel', RED);
    m.box(-14.6, 18.5, 0.6, 5, 0, 4.2, 'ziegel', RED);
    m.box(-21, 21.4, 13.4, 0.6, 0, 4.2, 'ziegel', RED);
    m.box(-21.2, 16.2, 13.8, 11, 4.2, 0.4, 'holz', WOOD);
    m.box(-27.4, 16.2, 0.6, 5, 0, 4.2, 'ziegel', RED);
    m.box(-18, 10.9, 6, 0.25, 4.6, 0.9, 'holz', CREAM);
    m.box(-25, 18.6, 4, 4, 4.6, 3.4, 'ziegel', RED);
    m.ramp(-9.3, 19, 10, 3, 0, 4.6, 1, 'holz', WOOD);
    m.box(-21, 16, 2.4, 2.4, 0, 1.3, 'holz', NAVY);
    // Deckung: Schneemauern, Geschenke, Holzstapel
    m.box(-14.5, -1.5, 1.6, 7, 0, 2.4, 'schnee', SNOW);
    m.box(-14.5, 3.6, 1.6, 3.2, 0, 1.3, 'schnee', SNOW);
    m.box(-25.5, -4, 5, 1.4, 0, 1.3, 'schnee', SNOW);
    m.box(-20, 6.6, 4, 1.4, 0, 1.3, 'schnee', SNOW);
    m.box(-27, -9.5, 2.4, 2.4, 0, 2.4, 'blech', RED); m.box(-24.6, -9.8, 1.6, 1.6, 0, 1.2, 'blech', GREEN);
    m.box(-8, 12, 2.4, 2.4, 0, 1.3, 'blech', NAVY); m.box(-3, 14.5, 5, 1.6, 0, 2.4, 'schnee', SNOW);
    m.box(3, -23.5, 2.2, 2.2, 0, 1.3, 'blech', RED);
    m.box(-17, -18, 2.2, 2.2, 0, 1.3, 'holz', GREEN);
    // Bäume: der Stamm hält Kugeln auf, die Krone hängt über Kopfhöhe, damit sich niemand darin versteckt
    for (const [x, z, s] of [[-11.5, 7.8, 1.1], [-26.5, 5, 1.3], [4.5, -13.5, 1.2]] as const) { m.box(x, z, 0.7, 0.7, 0, 3, 'holz', WOOD, true); m.deco({ kind: 'tanne', x, y: 0, z, s, h: 2.2, color: GREEN }); }
    for (const [x, z, s] of [[-24, -28, 1.7], [-10, -28.2, 1.4], [3, -28, 1.9], [17, -28.3, 1.5], [-33.4, -14, 1.8], [-33.2, -3, 1.4], [-33.5, 9, 1.9]] as const) m.deco({ kind: 'tanne', x, y: 3.2, z, s, color: GREEN });
    m.deco({ kind: 'chimney', x: -21, y: 4.2, z: -19, s: 0.55, h: 2.6, color: RED });
    m.deco({ kind: 'chimney', x: -26, y: 8, z: 19.6, s: 0.5, h: 1.8, color: STONE });
    m.deco({ kind: 'window', x: -20.4, y: 1.9, z: -12.97, s: 0.8 }); m.deco({ kind: 'window', x: -13, y: 1.9, z: -12.97, s: 0.8 });
    m.deco({ kind: 'window', x: -25, y: 2.2, z: 10.66, s: 0.8, rot: 2 });
    m.deco({ kind: 'lamp', x: -14.5, y: 2.4, z: 1.6, h: 2 }); m.deco({ kind: 'lamp', x: -8.6, y: 0, z: 9.4, h: 3.4 });
    m.deco({ kind: 'lamp', x: -24, y: 1.3, z: -4, h: 2.3 });
    m.deco({ kind: 'lichterkette', x: -10, y: 5.6, z: 0, w: 19, color: 0xffc36a }); m.deco({ kind: 'lichterkette', x: -17, y: 3.6, z: -12.9, w: 12 }); m.deco({ kind: 'lichterkette', x: -21, y: 4.3, z: 10.6, w: 13 });
    m.deco({ kind: 'flag', x: -23.4, y: 8, z: 17, h: 3.4, color: RED });
    m.spawn(-29.5, -14, -90); m.spawn(-29.5, -6.5, -90); m.spawn(-29.5, 0.5, -90);
    m.spawn(-29.5, 8.5, -90); m.spawn(-29.5, 13.5, -90); m.spawn(-24.5, 24, -90);
  });
  return {
    id: 'winterdorf', name: 'Winterdorf', blurb: 'Verschneites Dorf, gekämpft wird auf den Dächern', accent: '#ff6a5a',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [31.5, 26], killY: -10,
    look: {
      skyTop: 0x5f93c4, skyHorizon: 0xf3dfdf, ground: 0xb9c8d6,
      sun: [0.62, 0.52, 0.5], sunColor: 0xffdcb8, sunPower: 2.5,
      ambient: 0xc9def2, ambientGround: 0xa9b6c8, ambientPower: 1.1,
      fog: 0xe3e2ea, fogNear: 45, fogFar: 170, horizon: 'berge', snow: true,
    },
  };
}
