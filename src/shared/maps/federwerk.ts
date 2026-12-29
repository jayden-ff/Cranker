import { Builder, type MapDef } from './builder';

const CREAM = 0xe9dcc0, BRICK = 0xa8492f, PETROL = 0x1f5f66, MUSTARD = 0xd99a2b, STEEL = 0x59636b, RED = 0xc23b22, WOOD = 0xa97845, STONE = 0x9c9489;

/** Hof einer alten Blechspielzeugfabrik. Mittig das große Federhaus, zwei Stege darüber. */
export function federwerk(): MapDef {
  const b = new Builder();
  b.box(0, 0, 68, 52, -2, 2, 'pflaster', STONE);
  // Federhaus in der Mitte
  b.box(0, 0, 12, 12, 0, 2.6, 'blech', PETROL);
  b.box(0, 0, 3.4, 3.4, 2.6, 3.4, 'stahl', STEEL);
  b.deco({ kind: 'gear', x: 0, y: 6.35, z: 0, s: 3.6, color: MUSTARD });
  b.zone(0, 0, 5.5, 2.6);
  b.zone(-21, 0, 5); b.zone(21, 0, 5);

  b.both((m) => {
    // Außenmauern mit Fabrikfassade
    m.box(0, -26.5, 68, 1, 0, 10, 'ziegel', BRICK);
    m.box(-34.5, 0, 1, 54, 0, 10, 'ziegel', BRICK);
    // Rampen aufs Federhaus
    m.ramp(-9.5, 2.5, 7, 4, 0, 2.6, 0, 'stahl', STEEL);
    m.ramp(3.5, -9, 4, 6, 0, 2.6, 2, 'stahl', STEEL);
    // Hoher Steg an der Nordseite
    m.box(0, -21, 40, 3.4, 4.2, 0.4, 'holz', WOOD);
    m.box(-9, -19.45, 14, 0.25, 4.6, 0.9, 'blech', MUSTARD);
    m.box(9, -19.45, 14, 0.25, 4.6, 0.9, 'blech', MUSTARD);
    for (const x of [-18, -6, 6, 18]) m.box(x, -21, 0.7, 0.7, 0, 4.2, 'stahl', STEEL);
    m.ramp(-25, -21, 10, 3.4, 0, 4.6, 0, 'holz', WOOD);
    m.box(23, -21, 6, 5, 0, 4.6, 'putz', CREAM);
    m.ramp(23, -15, 4, 7, 0, 4.6, 3, 'holz', WOOD);
    // Brücke vom Steg zum Federhaus
    m.ramp(0, -12.65, 2.6, 13.3, 2.6, 2, 3, 'holz', WOOD);
    // Lagerhaus im Eck, begehbar, mit Dach als Aussichtspunkt
    m.box(-27.5, 10, 9, 0.6, 0, 4, 'putz', CREAM);
    m.box(-27.5, 20, 9, 0.6, 0, 4, 'putz', CREAM);
    m.box(-23.3, 11.7, 0.6, 2.8, 0, 4, 'putz', CREAM);
    m.box(-23.3, 18.4, 0.6, 2.6, 0, 4, 'putz', CREAM);
    m.box(-28, 15, 11, 11, 4, 0.4, 'blech', RED);
    m.box(-19.5, 21, 5, 4, 0, 2.2, 'beton', STONE);
    m.box(-21, 18, 2.4, 2.2, 0, 3.3, 'holz', WOOD);
    // Deckung im Hof
    m.box(-14, 9.5, 2.4, 2.4, 0, 2.4, 'holz', WOOD);
    m.box(-14, 12, 2.4, 2.4, 0, 1.2, 'holz', WOOD);
    m.box(-11.6, 10.5, 1.6, 1.6, 0, 1.2, 'holz', WOOD);
    m.box(-17, -6.5, 1.2, 9, 0, 2.6, 'ziegel', BRICK);
    m.box(-25, -8, 6, 1.2, 0, 1.2, 'beton', STONE);
    m.box(-9, -14.5, 5, 1.2, 0, 1.25, 'beton', STONE);
    m.box(-26, 1.5, 2.6, 2.6, 0, 1.3, 'blech', PETROL);
    m.box(10, 15.5, 6, 1.4, 0, 2.6, 'blech', RED);
    // Deko
    m.deco({ kind: 'gear', x: -33.85, y: 6, z: -8, s: 3, rot: 1, color: PETROL });
    m.deco({ kind: 'gear', x: -33.85, y: 5.4, z: -12.6, s: 1.7, rot: 1, color: MUSTARD });
    m.deco({ kind: 'chimney', x: -22, y: 9, z: -32, s: 1.6, h: 15, color: BRICK });
    m.deco({ kind: 'chimney', x: 12, y: 9, z: -34, s: 1.2, h: 11, color: BRICK });
    m.deco({ kind: 'tank', x: 24, y: 8, z: -33, s: 3.4, h: 6, color: PETROL });
    for (let x = -28; x <= 28; x += 8) m.deco({ kind: 'window', x, y: 7.4, z: -25.97, s: 1.5 });
    m.deco({ kind: 'sign', x: 0, y: 8.7, z: -25.9, s: 1.2, text: 'FEDERWERK', color: RED });
    m.deco({ kind: 'lamp', x: -17, y: 2.6, z: -10.4, h: 2.4 });
    m.deco({ kind: 'lamp', x: 10, y: 2.6, z: 15.5, h: 2.2 });
    m.deco({ kind: 'pipe', x: -33.7, y: 2.2, z: 1, s: 0.22, h: 12, rot: 1, color: MUSTARD });
    m.spawn(-31, -23, -120); m.spawn(-31, -14, -90); m.spawn(-30, 14, -90);
    m.spawn(-30, 5, -90); m.spawn(-30, 23.5, -60); m.spawn(-14, 23, -30);
  });
  return {
    id: 'federwerk', name: 'Federwerk', blurb: 'Fabrikhof mit Federhaus in der Mitte',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [34, 26], killY: -10,
    look: {
      skyTop: 0x4f9cc4, skyHorizon: 0xf6e3bd, ground: 0x8a8070,
      sun: [0.55, 0.75, 0.36], sunColor: 0xffe2b0, sunPower: 3.1,
      ambient: 0xbfdcec, ambientGround: 0x8d7355, ambientPower: 1.25,
      fog: 0xefdcb8, fogNear: 60, fogFar: 190, horizon: 'stadt',
    },
  };
}
