/**
 * Rechnet viele Runden nur mit Bots durch, verteilt auf alle Kerne:
 *   npm run balance                 Waffen: wer gewinnt die Duelle? Dahinter optional Minuten pro Map und Stärken der Bots
 *   npm run balance modi [Runden]   Team-Modi: gewinnt eine Seite zu oft, wie lange dauert eine Runde?
 * Bots zielen anders als Menschen (kaum Kopftreffer, kein Anschleichen). Die Zahlen zeigen Ausreißer, echte Spielzahlen stehen in D1 (stat_weapons, stat_modes).
 */
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { MAP_IDS, type MapId } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import { MODES, type ModeId } from '../src/shared/modes';
import { Room } from '../src/shared/room';
import type { Report, WeaponRow } from '../src/shared/tally';
import { LADDER, PRIMARIES, WEAPONS } from '../src/shared/weapons';

type Job = { skill: number; map: MapId; mode: ModeId; seed: number; mins: number };
const TEAM = (process.env.MODI?.split(',') ?? ['team', 'zone', 'marken', 'flagge', 'infektion', 'verstecken', 'eis']) as ModeId[];

/** Ein Raum voller Bots. mins > 0: endlos mit zufälligen Waffen, sonst eine normale Runde */
function play(j: Job): Report | null {
  let out: Report | null = null; const rnd = rng(1000 + j.seed);
  const room = new Room({ id: 'B', map: j.map, mode: j.mode, fill: j.mins ? 8 : 9, botSkill: j.skill, rotate: false, seed: 77 + j.seed, onReport: (r) => { out = r; } });
  if (!j.mins) {
    // Der Raum rechnet nur mit Mensch: einer kommt rein, damit Bots da sind, und wird dann selbst zum Bot
    const p = room.join('Ich', 0, null, () => {}); room.opt.fill = 8; const spare = [...room.players.values()].find((q) => q.bot && q.team === p.team)!;
    p.bot = spare.bot; room.players.delete(spare.id); Object.defineProperty(room, 'humans', { get: () => 1 });
    for (let t = 0; t < 30 * 1000 && !room.over; t++) room.step(); room.report(); return out;
  }
  // Ohne Menschen zählt der Raum keine Zeit: einer ist dabei, spielt aber nie mit
  const ghost = room.join('Niemand', 0, null, () => {}), deal = (p: { primary: number }) => { p.primary = LADDER[Math.floor(rnd() * LADDER.length)]; };
  for (const p of room.players.values()) { deal(p); room.spawn(p); }
  for (let t = 0; t < j.mins * 1800; t++) {
    ghost.alive = false; ghost.respawn = 9; room.time = 300;
    for (const p of room.players.values()) { p.score = p.kills = 0; if (!p.alive) deal(p); }
    room.step();
  }
  room.report(); return out;
}

/** Aufgaben auf die Kerne verteilen: dieses Programm startet sich dafür selbst noch einmal */
async function spread(jobs: Job[]): Promise<(Report | null)[]> {
  const n = Math.max(1, cpus().length), out: (Report | null)[] = Array(jobs.length).fill(null);
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise<void>((ok, bad) => {
    const mine = jobs.map((j, i) => [i, j] as const).filter(([i]) => i % n === k); if (!mine.length) { ok(); return; }
    const c = spawn(process.execPath, [process.argv[1], '--teil'], { stdio: ['pipe', 'pipe', 'inherit'] }); let text = '';
    c.stdout.on('data', (d) => { text += d; }); c.on('close', (code) => { if (code) { bad(new Error(`Teil ${k} abgebrochen`)); return; } (JSON.parse(text) as Report[]).forEach((r, i) => { out[mine[i][0]] = r; }); ok(); });
    c.stdin.end(JSON.stringify(mine.map(([, j]) => j)));
  })));
  return out;
}
const pad = (v: string | number, n: number) => String(v).padStart(n), args = process.argv.slice(2);

async function weapons() {
  const mins = Number(args[0]) || 30, levels = args.length > 1 ? args.slice(1).map(Number) : [0.3, 0.6, 0.9], jobs = levels.flatMap((skill) => MAP_IDS.map((map, seed): Job => ({ skill, map, mode: 'ffa', seed, mins })));
  const res = await spread(jobs), sums = levels.map(() => WEAPONS.map(() => ({ secs: 0, botkills: 0, botdeaths: 0 })));
  res.forEach((r, i) => { for (const w of r!.bots as WeaponRow[]) { const s = sums[Math.floor(i / MAP_IDS.length)][w.weapon]; s.secs += w.secs; s.botkills += w.botkills; s.botdeaths += w.botdeaths; } });
  console.log(`Anteil gewonnener Duelle und Abschüsse pro Minute, Bots Stärke ${levels.join(' / ')}, ${mins} min auf ${MAP_IDS.length} Maps`);
  const list = LADDER.map((id) => { const l = sums.map((s) => ({ ...s[id], duel: s[id].botkills / (s[id].botkills + s[id].botdeaths || 1) })); return { id, l, avg: l.reduce((a, b) => a + b.duel, 0) / l.length }; }).sort((a, b) => b.avg - a.avg);
  for (const { id, l, avg } of list) console.log(WEAPONS[id].name.padEnd(20), PRIMARIES.includes(id) ? 'wählbar' : '       ', pad((avg * 100).toFixed(0), 3) + ' %', ...l.map((e) => pad((e.duel * 100).toFixed(0), 5) + ' %' + pad((e.botkills / e.secs * 60).toFixed(2), 7) + '/min' + pad(e.botkills, 6)));
}

async function modes() {
  const n = Number(args[1]) || 4, jobs = TEAM.flatMap((mode) => MAP_IDS.flatMap((map, m) => Array.from({ length: n }, (_, k): Job => ({ skill: 0.5, map, mode, seed: TEAM.indexOf(mode) * 5000 + m * 50 + k, mins: 0 })))), res = await spread(jobs);
  for (const mode of TEAM) {
    const mine = res.filter((_, i) => jobs[i].mode === mode), won = (l: (Report | null)[], w: number) => l.filter((r) => r?.result?.win === w).length;
    console.log(`${MODES[mode].name}: ${MODES[mode].sides[0].name} ${won(mine, 0)}, ${MODES[mode].sides[1].name} ${won(mine, 1)}, unentschieden ${won(mine, 2)}, im Schnitt ${Math.round(mine.reduce((a, r) => a + (r?.secs ?? 0), 0) / mine.length)} s, Abstand ${(mine.reduce((a, r) => a + (r?.result?.gap ?? 0), 0) / mine.length * 100).toFixed(0)} % vom Ziel`);
    console.log('   ' + MAP_IDS.map((map) => { const l = res.filter((_, i) => jobs[i].mode === mode && jobs[i].map === map); return `${map} ${won(l, 0)}:${won(l, 1)}`; }).join('  '));
  }
}

if (args[0] === '--teil') {
  let text = ''; process.stdin.on('data', (d) => { text += d; }); process.stdin.on('end', () => { process.stdout.write(JSON.stringify((JSON.parse(text) as Job[]).map(play))); });
} else await (args[0] === 'modi' ? modes() : weapons());
