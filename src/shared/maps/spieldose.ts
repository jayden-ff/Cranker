import { Builder, type MapDef } from './builder';

const WINE = 0x7a2a33, VELVET = 0x9c2f45, BRASS = 0xc9962f, KEY = 0xf0e4c8, NAVY = 0x27405e, STEEL = 0x8a949a, WALNUT = 0x8a5a3a, MINT = 0x5fa08c;

/** Das Innere einer Spieldose. Über der Mitte dreht sich die Stiftwalze, die Zinken der Kämme sind Treppen. */
export function spieldose(): MapDef {
  const b = new Builder();
  b.box(0, 0, 66, 50, -2, 2, 'holz', WALNUT);
  // Stiftwalze: außen rund, für Treffer ein abgestuftes Achteck
  b.deco({ kind: 'walze', x: 0, y: 4.7, z: 0, s: 1.9, h: 16, color: BRASS });
  b.box(0, 0, 16, 3.5, 3.95, 1.5, 'stahl', BRASS, true);
  b.box(0, 0, 16, 2.7, 3.35, 2.7, 'stahl', BRASS, true);
  b.box(0, 0, 16, 1.5, 2.95, 3.5, 'stahl', BRASS, true);
  b.zone(0, 0, 5); b.zone(-19.5, 0, 4.5); b.zone(19.5, 0, 4.5);

  b.both((m) => {
    m.box(0, -25.5, 66, 1, 0, 9, 'holz', WINE);
    m.box(-33.5, 0, 1, 52, 0, 9, 'holz', WINE);
    m.box(0, -24.9, 66, 0.3, 7.6, 0.5, 'stahl', BRASS);
    m.box(-32.9, 0, 0.3, 50, 7.6, 0.5, 'stahl', BRASS);
    // Lagerbock der Walze
    m.box(-9.4, 0, 2, 3.4, 0, 6, 'blech', NAVY);
    m.deco({ kind: 'gear', x: -10.7, y: 4.7, z: 0, s: 2.3, rot: 1, color: BRASS });
    m.deco({ kind: 'gear', x: -10.7, y: 2, z: 1.9, s: 1.2, rot: 1, color: STEEL });
    // Tonkamm: neun Zinken, jede eine Stufe höher. Unter den hohen kann man durchlaufen.
    for (let i = 0; i < 9; i++) {
      const top = 0.5 * (i + 1), low = i < 4;
      m.box(-6.4 + i * 1.6, -8.5, 1.5, 7, low ? 0 : top - 0.35, low ? top : 0.35, 'stahl', i % 2 ? STEEL : 0xa9b1b4);
    }
    m.box(9.8, -14, 5.2, 12, 4.1, 0.4, 'holz', WALNUT);
    m.box(8.2, -11.2, 0.7, 0.7, 0, 4.1, 'stahl', BRASS); m.box(11.6, -11.2, 0.7, 0.7, 0, 4.1, 'stahl', BRASS);
    m.box(12.25, -12, 0.25, 5, 4.5, 0.9, 'blech', VELVET);
    // Galerie an der Längswand
    m.box(-2, -22.5, 60, 5, 4.1, 0.4, 'holz', WALNUT);
    for (const x of [-22, -13, -4, 5, 16, 26]) m.box(x, -20.4, 0.7, 0.7, 0, 4.1, 'stahl', BRASS);
    m.box(-9, -20.1, 18, 0.25, 4.5, 0.9, 'blech', VELVET);
    m.box(20, -20.1, 9, 0.25, 4.5, 0.9, 'blech', VELVET);
    m.box(-15, -22.6, 2.2, 2.2, 4.5, 1.3, 'blech', MINT);
    m.box(4, -23.4, 4, 1.4, 4.5, 1.3, 'blech', NAVY);
    m.ramp(-30, -14, 4.4, 12, 0, 4.5, 3, 'holz', WALNUT);
    // Schublade: Raum mit begehbarem Deckel
    m.box(-25, 11.2, 11, 0.6, 0, 3.6, 'blech', NAVY);
    m.box(-19.8, 13, 0.6, 3, 0, 3.6, 'blech', NAVY);
    m.box(-19.8, 21.8, 0.6, 6, 0, 3.6, 'blech', NAVY);
    m.box(-26, 18, 13.6, 14, 3.6, 0.4, 'blech', MINT);
    m.box(-26.5, 18, 2.4, 2.4, 0, 1.3, 'putz', VELVET);
    m.box(-17.6, 10, 2.6, 2.6, 0, 1.3, 'putz', KEY);
    m.box(-20.6, 9.6, 2.6, 2.6, 0, 2.6, 'putz', VELVET);
    // Samtkissen und Bauklötze als Deckung
    m.box(-16, -1.5, 1.4, 8, 0, 2.6, 'putz', VELVET);
    m.box(-24.5, -3, 1.4, 5, 0, 1.3, 'putz', VELVET);
    m.box(-22, -12, 6, 1.4, 0, 2.6, 'blech', NAVY);
    m.box(-14.5, -14.5, 2.4, 2.4, 0, 1.3, 'blech', MINT);
    m.box(-2, -15.5, 5, 1.4, 0, 1.3, 'putz', KEY);
    m.box(-11, 16.5, 2.6, 5, 0, 2.6, 'blech', WINE);
    m.box(-13.4, 5.5, 2.2, 2.2, 0, 1.2, 'putz', KEY);
    m.box(20, -15, 3, 3, 0, 1.3, 'putz', VELVET);
    m.box(-4.5, 4.2, 2, 1.2, 0, 1.2, 'blech', MINT);
    // Deko
    m.deco({ kind: 'schluessel', x: -31.6, y: 5.9, z: 0, s: 1.6, rot: 1, color: BRASS });
    m.deco({ kind: 'sign', x: -2, y: 8.3, z: -24.7, s: 0.95, text: 'SPIELDOSE', color: NAVY });
    m.deco({ kind: 'gear', x: 13, y: 6.6, z: -24.6, s: 1.9, rot: 0, color: BRASS });
    m.deco({ kind: 'gear', x: 16.2, y: 6.9, z: -24.6, s: 1.3, rot: 0, color: STEEL });
    m.deco({ kind: 'lamp', x: -16, y: 2.6, z: 1.9, h: 2 }); m.deco({ kind: 'lamp', x: -22, y: 2.6, z: -12, h: 2 });
    m.deco({ kind: 'lamp', x: 7.6, y: 4.5, z: -19.6, h: 2.2 });
    m.spawn(-30, 4.5, -90); m.spawn(-30, -4.5, -90); m.spawn(-30.5, 9.4, -90);
    m.spawn(-28.5, 14.5, -120); m.spawn(-25.5, -16.5, -120); m.spawn(-16.5, 23, -30);
  });
  return {
    id: 'spieldose', name: 'Spieldose', blurb: 'Unter der Walze durch, über die Zinken hoch',
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, area: [33, 25], killY: -10,
    look: {
      skyTop: 0x17798a, skyHorizon: 0xffd08c, ground: 0x7d5a48,
      sun: [-0.4, 0.82, 0.42], sunColor: 0xffe6bd, sunPower: 3.1,
      ambient: 0xd8e4e0, ambientGround: 0x9a6a52, ambientPower: 1.45,
      fog: 0xf0c48a, fogNear: 60, fogFar: 190, horizon: 'zahnrad',
    },
  };
}
