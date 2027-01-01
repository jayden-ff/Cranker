import { BALANCE, type Report } from '../shared/tally';

const SUMS = ['secs', 'shots', 'hits', 'damage', 'heads', 'kills', 'deaths', 'botkills', 'botdeaths'];
const WEAPON = `INSERT INTO stat_weapons (stand, mode, weapon, ${SUMS.join(', ')})
  SELECT ?1, ?2, value ->> 'weapon', ${SUMS.map((k) => `value ->> '${k}'`).join(', ')} FROM json_each(?3) WHERE true
  ON CONFLICT DO UPDATE SET ${SUMS.map((k) => `${k} = ${k} + excluded.${k}`).join(', ')}`;
const MODE = `INSERT INTO stat_modes (stand, mode, map, rounds, quits, secs, humans, win0, win1, ties, gap) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
  ON CONFLICT DO UPDATE SET ${['rounds', 'quits', 'secs', 'humans', 'win0', 'win1', 'ties', 'gap'].map((k) => `${k} = ${k} + excluded.${k}`).join(', ')}`;

/** Zählt eine Runde zu den Summen dazu. Nur zwei Abfragen, weil der kostenlose Tarif Abfragen und Zeilen begrenzt. */
export async function saveStats(db: D1Database, r: Report) {
  const won = (n: number) => (r.result?.win === n ? 1 : 0);
  const mode = db.prepare(MODE).bind(BALANCE, r.mode, r.map, r.result ? 1 : 0, r.result ? 0 : 1, r.secs, r.humans, won(0), won(1), won(2), r.result?.gap ?? 0);
  await db.batch(r.weapons.length ? [mode, db.prepare(WEAPON).bind(BALANCE, r.mode, JSON.stringify(r.weapons))] : [mode]);
}
