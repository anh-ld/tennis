// Plays thousands of matches to check that the players are balanced: `bun run balance [rounds]`. With 0 rounds it only compares the computer's strengths.
// A bot plays the near side through the same keys as a person, so every player is measured on both sides.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createBot } from '../src/bot.js';
import { Movie } from '../src/player.js';
import { COURTS, draw_form, FORMS, ROSTER } from '../src/players.js';
import { scripts as screens } from '../src/screens.js';
import { OPPONENTS } from '../src/settings.js';

const NAMED = OPPONENTS.filter((name) => name !== 'auto');
const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const SURFACES = ['hard', 'clay', 'grass'];
const NADAL = ROSTER.findIndex((p) => p.name === 'NADAL');
const NADAL_CLAY_ROUNDS = 20; // more of his clay matches, so that "loses at least 10%" does not hang on chance
const BASELINE = 400; // matches between equal neutral players, to see that the bot is as strong as the computer
const REACTION = 13.5; // steps before the bot runs to a new shot, on average; this makes it as good as the computer

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One match. Returns 0 if the near side (the bot) won. rallies collects the length of each rally.
export function play(near, far, court, seed, rallies, opponent, level) {
  const random = seeded(seed);
  const parent = {
    pname: ['YOU', 'COM'], players: [near, far], court, modern: true, match_mode: 0,
    _world: () => [1, 0, 0, 1, 0, 0], gotoAndStop: () => {},
  };
  const init = screens[282][1];
  const scripts = { ...screens, 282: { 1: (clip, movie) => { clip._parent = parent; init(clip, movie); } } };
  const movie = new Movie(game, 282, { scripts, random, settings: { opponent, level } });
  movie._hover = () => {}; // no mouse here, and looking for one takes a third of the time
  const { root } = movie;
  const act = createBot(root, court, seeded(seed ^ 0x5bd1e995), (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)), REACTION);
  let shots = 0;
  for (let step = 0; step < 200000; step++) {
    if (root.match_winner !== undefined) {
      rallies.push(shots);
      return root.match_winner;
    }
    act();
    movie.step();
    if (root.rally_cnt < shots && root.fault_cnt === 0) rallies.push(shots);
    shots = root.rally_cnt;
  }
  throw new Error(`no winner: ${near.name} against ${far.name} on ${court.name}, seed ${seed}`);
}

const percent = (wins, games) => `${((100 * wins) / games).toFixed(0)}%`;
const at = (sorted, share) => sorted[Math.floor(sorted.length * share)];
const lengths = (rallies) => {
  const sorted = rallies.sort((a, b) => a - b);
  return `rally median ${at(sorted, 0.5)}, 90% ${at(sorted, 0.9)} shots`;
};

function report(results) {
  console.log(`Neutral players on hard, ${BASELINE} matches at each strength of the computer:`);
  const near_wins = {};
  for (const level of NAMED) {
    const even = results.filter((r) => r.i === undefined && r.opponent === level);
    near_wins[level] = even.filter((r) => r.winner === 0).length;
    console.log(`  ${level.padEnd(8)} bot ${percent(near_wins[level], BASELINE)}, computer ${percent(BASELINE - near_wins[level], BASELINE)}; ${lengths(even.flatMap((r) => r.rallies))}`);
  }

  if (results.every((r) => r.i === undefined)) return;
  const tally = () => ({ wins: 0, games: 0 });
  const table = ROSTER.map(({ name }) => ({ name, all: tally(), near: tally(), far: tally(), hard: tally(), clay: tally(), grass: tally() }));
  const rallies = [];
  let matches = 0;
  let bot_wins = 0;
  const forms = new Map([FORMS.fire, FORMS.off].map(({ name }) => [name, tally()]));
  for (const { i, j, surface, winner, extra, drawn, rallies: points } of results) {
    if (i === undefined) continue;
    // The extra matches count for Nadal on clay only, so every other number stays evenly drawn.
    if (extra) {
      table[NADAL].clay.games++;
      table[NADAL].clay.wins += winner === (i === NADAL ? 0 : 1);
      continue;
    }
    matches++;
    bot_wins += winner === 0;
    rallies.push(...points);
    drawn.forEach((form, side) => {
      const count = forms.get(form);
      if (!count) return;
      count.games++;
      count.wins += winner === side;
    });
    [i, j].forEach((p, side) => {
      for (const count of [table[p].all, table[p][surface], table[p][side ? 'far' : 'near']]) {
        count.games++;
        count.wins += winner === side;
      }
    });
  }

  const rate = ({ wins, games }) => wins / games;
  const columns = ['all', 'hard', 'clay', 'grass', 'near', 'far'];
  const row = (name, cells) => console.log(name.padEnd(10), cells.map((cell) => cell.padStart(8)).join(''));
  console.log(`\n${matches} matches: bot side ${percent(bot_wins, matches)}, computer side ${percent(matches - bot_wins, matches)}; ${lengths(rallies)}\n`);
  row('', ['all', 'hard', 'clay', 'grass', 'as bot', 'as com']);
  for (const player of table.sort((a, b) => rate(b.all) - rate(a.all))) {
    row(player.name, columns.map((column) => percent(player[column].wins, player[column].games)));
  }

  console.log(`\nWins by form: ${[...forms].map(([name, { wins, games }]) => `${name} ${percent(wins, games)}`).join(', ')}`);

  const nadal = table.find((p) => p.name === 'NADAL');
  const [rival] = table.filter((p) => p !== nadal).sort((a, b) => rate(b.clay) - rate(a.clay));
  const checks = [
    ['the bot is as strong as the easy computer (35-65%)', near_wins.easy >= 0.35 * BASELINE && near_wins.easy <= 0.65 * BASELINE],
    ['legend at least matches hard, hard beats normal, and normal beats easy', near_wins.legend <= near_wins.hard && near_wins.hard < near_wins.normal && near_wins.normal < near_wins.easy],
    [`Nadal best on clay (next: ${rival.name} ${percent(rival.clay.wins, rival.clay.games)})`, rate(rival.clay) < rate(nadal.clay)],
    ['Nadal loses at least 10% on clay', rate(nadal.clay) <= 0.9],
    ['everyone between 15% and 85% overall', table.every((p) => rate(p.all) >= 0.15 && rate(p.all) <= 0.85)],
  ];
  console.log();
  for (const [text, ok] of checks) console.log(ok ? 'ok    ' : 'NOT   ', text);
  process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
}

export const neutral = (name) => ({ name, skills: Array(8).fill(6) });

function fixtures(rounds) {
  const list = [];
  for (const opponent of NAMED) for (let i = 0; i < BASELINE; i++) list.push({ surface: 'hard', seed: i + 1, opponent });
  for (let round = 0; round < rounds; round++) {
    for (const surface of SURFACES) {
      ROSTER.forEach((_, i) => ROSTER.forEach((_, j) => {
        if (i !== j) list.push({ i, j, surface, seed: 1000 + list.length });
      }));
    }
  }
  for (let round = 0; rounds && round < NADAL_CLAY_ROUNDS; round++) {
    ROSTER.forEach((_, j) => {
      if (j === NADAL) return;
      for (const [i, far] of [[NADAL, j], [j, NADAL]]) list.push({ i, j: far, surface: 'clay', extra: true, seed: 1000 + list.length });
    });
  }
  return list;
}

function run({ i, j, surface, seed, extra, opponent = 'normal' }) {
  const rallies = [];
  const court = COURTS[surface];
  // Both players draw a form before the match, as the bracket has them do.
  const random = seeded(seed ^ 0x2545f491);
  const forms = i === undefined ? [] : [i, j].map((p) => draw_form(ROSTER[p], court, random));
  const [near, far] = i === undefined ? [neutral('A'), neutral('B')] : [i, j].map((p, side) => ({ ...ROSTER[p], skills: forms[side].skills }));
  const winner = play(near, far, court, seed, rallies, opponent);
  return { opponent, i, j, surface, winner, extra, drawn: forms.map(({ form }) => form), rallies };
}

if (!import.meta.main && isMainThread) {
  // Imported for its bot.
} else if (!isMainThread) {
  const { rounds, part, parts } = workerData;
  parentPort.postMessage(fixtures(rounds).filter((_, n) => n % parts === part).map(run));
} else {
  const rounds = Number(process.argv[2] ?? 5);
  const parts = availableParallelism();
  const results = (await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { rounds, part, parts } });
    worker.on('message', resolve);
    worker.on('error', reject);
  })))).flat();
  report(results);
}
