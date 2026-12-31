import { Builder, type MapDef } from './builder';

const GROUND = 0x9388a8, FLOOR = 0x4a5468, PINK = 0xe0479a, NAVY = 0x2b3f7a, YELLOW = 0xf2b632, RED = 0xd23c3c, CREAM = 0xf3ead6, TURQ = 0x27a5a5, STEEL = 0x8d95a5, WOOD = 0x9a6a45;

/** Freizeitpark bei Nacht. In der Mitte der Autoscooter, darüber die Achterbahn als Laufweg. */
export function freizeitpark(): MapDef {
  const b = new Builder();
  b.box(0, 0, 68, 52, -2, 2, 'pflaster', GROUND);
  // Autoscooter: unten durch, oben auf dem Dach entlang
  b.box(0, 0, 16, 12, 0, 0.4, 'stahl', FLOOR);
  b.box(0, 0, 17, 13, 4.2, 0.4, 'blech', NAVY);
  b.zone(0, 0, 5.5, 0.4); b.zone(-23, 1, 4.8); b.zone(23, -1, 4.8);
  // Kulisse hinter der Mauer: das Riesenrad auf der einen, die große Bahn auf der anderen Seite
  b.deco({ kind: 'riesenrad', x: -6, y: 15, z: -37, s: 13, color: PINK });
  b.deco({ kind: 'achterbahn', x: 0, y: 0, z: 36, w: 78, h: 17, rot: 2, color: RED });

  b.both((m) => {
    m.box(0, -26.5, 68, 1, 0, 7, 'holz', NAVY); m.box(0, -25.95, 68, 0.12, 5.6, 0.5, 'putz', YELLOW);
    m.box(-34.5, 0, 1, 54, 0, 7, 'holz', NAVY); m.box(-33.95, 0, 0.12, 52, 5.6, 0.5, 'putz', YELLOW);
    // Autoscooter: Säulen, Geländer, Wagen
    for (const x of [-7.7, 0, 7.7]) { m.box(x, -5.7, 0.5, 0.5, 0.4, 3.8, 'stahl', CREAM); m.deco({ kind: 'neon', x, y: 2.3, z: -5.98, h: 3, color: 0xff4fb0 }); }
    m.box(-3.6, -6.35, 9, 0.25, 4.6, 0.9, 'blech', PINK);
    m.box(-4, -2, 2.1, 1.3, 0.4, 0.9, 'blech', YELLOW); m.box(3.6, -3, 1.3, 2.1, 0.4, 0.9, 'blech', TURQ); m.box(-0.2, -3.9, 2.1, 1.3, 0.4, 0.9, 'blech', RED);
    m.deco({ kind: 'lichter', x: 0, y: 4.4, z: -6.56, w: 16.6, h: 0.36, rot: 2, color: 0xff7bd0 }); m.deco({ kind: 'lichter', x: -8.56, y: 4.4, z: 0, w: 12.6, h: 0.36, rot: 3, color: 0x4fc3ff });
    m.deco({ kind: 'neon', x: -4, y: 4.1, z: 0, w: 6, color: 0x7fe0ff }); m.deco({ kind: 'neon', x: 0, y: 4.1, z: -4, w: 9, color: 0xff7bd0 });
    m.ramp(-13, -4, 9, 2.6, 0, 4.6, 0, 'stahl', STEEL);
    // Achterbahn-Steg mit einer Senke in der Mitte
    m.ramp(-25.5, -21.5, 11, 3, 0, 4.6, 0, 'stahl', STEEL);
    m.box(-15, -21.5, 10, 3, 4.2, 0.4, 'stahl', STEEL);
    m.ramp(-7.5, -21.5, 5, 3, 3, 1.6, 1, 'stahl', STEEL); m.box(-3, -21.5, 4, 3, 2.6, 0.4, 'stahl', STEEL); m.ramp(1.5, -21.5, 5, 3, 3, 1.6, 0, 'stahl', STEEL);
    m.box(11, -21.5, 14, 3, 4.2, 0.4, 'stahl', STEEL);
    for (const [x, t] of [[-19, 4.2], [-11, 4.2], [-3, 2.6], [5, 4.2], [11, 4.2]] as const) for (const z of [-22.7, -20.3]) m.box(x, z, 0.4, 0.4, 0, t, 'stahl', RED);
    for (const [x, y, w, h] of [[-25.5, 2.3, 11, 4.6], [-15, 4.6, 10, 0], [-7.5, 3.8, 5, -1.6], [-3, 3, 4, 0], [1.5, 3.8, 5, 1.6], [11, 4.6, 14, 0]] as const) m.deco({ kind: 'schiene', x, y, z: -21.5, w, h, s: 1.5, color: RED });
    m.ramp(16.5, -15.5, 3, 9, 0, 4.6, 3, 'stahl', STEEL);
    m.box(6, -13.2, 2.6, 13.6, 4.2, 0.4, 'stahl', STEEL); m.box(7.2, -13.2, 0.2, 9, 4.6, 0.9, 'blech', PINK);
    // Zirkuszelt im Eck, innen begehbar
    m.box(-29.4, 11.5, 5, 0.5, 0, 3.6, 'putz', RED); m.box(-22.4, 11.5, 3.6, 0.5, 0, 3.6, 'putz', RED);
    m.box(-20.6, 12.6, 0.5, 2.6, 0, 3.6, 'putz', CREAM); m.box(-20.6, 20, 0.5, 4.4, 0, 3.6, 'putz', CREAM);
    m.box(-26.3, 22.4, 11.6, 0.5, 0, 3.6, 'putz', RED);
    m.box(-26.3, 17, 12.4, 12, 3.6, 0.3, 'putz', RED); m.zelt(-26.3, 17, 3.9, 6.6, 4, RED);
    m.box(-27, 17.4, 2.4, 2.4, 0, 1.3, 'holz', YELLOW); m.deco({ kind: 'lichterkette', x: -26.3, y: 3.5, z: 17, w: 11, color: 0xffc36a });
    m.deco({ kind: 'lichterkette', x: -26.3, y: 3.9, z: 11, w: 12 });
    // Buden
    m.box(-12, 14.5, 5.4, 2.6, 0, 2.8, 'holz', YELLOW); m.deco({ kind: 'markise', x: -12, y: 2.7, z: 13.2, w: 5.4, s: 1.3, rot: 2, color: RED }); m.deco({ kind: 'sign', x: -12, y: 3.3, z: 13.4, s: 0.6, rot: 2, text: 'LOSE', color: 0xb02a6f });
    m.box(-25, -12, 2.6, 6, 0, 2.8, 'holz', TURQ); m.deco({ kind: 'markise', x: -23.7, y: 2.7, z: -12, w: 6, s: 1.3, rot: 1, color: YELLOW }); m.deco({ kind: 'sign', x: -23.9, y: 3.3, z: -12, s: 0.7, rot: 1, text: 'WAFFELN', color: 0x14607a });
    m.box(10, 17, 6, 2.6, 0, 2.8, 'holz', PINK); m.deco({ kind: 'markise', x: 10, y: 2.7, z: 15.7, w: 6, s: 1.3, rot: 2, color: 0x7a4fd0 }); m.deco({ kind: 'lichter', x: 10, y: 1.4, z: 15.65, w: 5.4, h: 2, rot: 2, color: 0xffd23f });
    // Deckung
    m.box(-17, 4.6, 1.2, 6, 0, 2.4, 'holz', WOOD); m.box(-28, -4.6, 5, 1.2, 0, 1.3, 'holz', CREAM); m.box(-11.4, 8.8, 2.2, 2.2, 0, 1.3, 'blech', TURQ);
    m.box(-18.6, -10.6, 2.2, 2.2, 0, 1.3, 'blech', PINK); m.box(-4, -14.5, 5, 1.3, 0, 1.3, 'holz', CREAM); m.box(0.8, -11, 1.3, 2.6, 0, 2.4, 'holz', YELLOW); m.box(-26.5, 7, 2.2, 2.2, 0, 1.3, 'holz', RED);
    // Licht
    m.deco({ kind: 'lichterkette', x: -20.5, y: 6.3, z: 0, w: 24 }); m.deco({ kind: 'lichterkette', x: -14, y: 6, z: -13, w: 15, rot: 1 }); m.deco({ kind: 'lichterkette', x: -5, y: 6.2, z: 15.5, w: 18, rot: 1 });
    m.deco({ kind: 'sign', x: 20, y: 6.6, z: -25.85, s: 1.3, text: 'FREIZEITPARK', color: 0x8a2468 });
    for (const [x, z] of [[-31.5, -8], [-31.5, 7], [-19, -16.8], [11.6, -9.5]] as const) m.deco({ kind: 'lamp', x, y: 0, z, h: 3.8 });
    m.deco({ kind: 'neon', x: -33.9, y: 4.6, z: -10, w: 18, rot: 1, color: 0x4fc3ff }); m.deco({ kind: 'neon', x: -8, y: 5, z: -25.93, w: 20, color: 0xff4fb0 });
    m.spawn(-31.5, -14, -90); m.spawn(-31.5, -5.8, -90); m.spawn(-31.5, 0, -90); m.spawn(-31.5, 4.5, -90); m.spawn(-31.5, -24.4, -90); m.spawn(-13, 24.6, -30);
  });
  return {
    id: 'freizeitpark', name: 'Freizeitpark', blurb: 'Nachts zwischen Lichtern, Autoscooter und Achterbahn', accent: '#ff5fb4',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 26], killY: -10,
    look: {
      skyTop: 0x14123c, skyHorizon: 0x7a4a86, ground: 0x2a2748,
      sun: [0.4, 0.8, 0.35], sunColor: 0xc4b8ff, sunPower: 2,
      ambient: 0xb3a8ea, ambientGround: 0x6a5570, ambientPower: 2.9,
      fog: 0x4c3a6c, fogNear: 55, fogFar: 200, horizon: 'nachtstadt', clean: true, stars: true, lamps: 11, wet: { pflaster: 0.55 },
    },
  };
}
