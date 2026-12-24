// Plays thousands of matches to check that the players are balanced: `bun run balance [rounds]`.
// A bot plays the near side through the same keys as a person, so every player is measured on both sides.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Movie } from '../src/player.js';
import { COURTS, draw_form, FORMS, ROSTER } from '../src/players.js';
import { scripts as screens } from '../src/screens.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;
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

// Where the ball will be after each of the next steps, moved as src/match.js moves it.
function flight(ball, court) {
  let { vx, vy, vh, ax, ay, up, down, bound, moving, spin, kick } = ball;
  const path = [{ vx, vy, vh, bound }];
  while (path.length < 60 && moving) {
    vh += up - down;
    if (vh < 0) {
      const first = bound === 0;
      const { height, speed } = first ? court : COURTS.hard;
      const turn = first ? spin - 6 : 0;
      up = (((down - up) * height[0]) / height[1]) * (1 + 0.03 * turn) * (first ? kick : 1);
      if (up < 1.3) moving = 0;
      down = vh = 0;
      ax = ((ax * speed[0]) / speed[1]) * (1 + 0.02 * turn);
      ay = ((ay * speed[0]) / speed[1]) * (1 + 0.02 * turn);
      bound++;
    } else down += 0.8;
    vx += ax;
    vy += ay;
    path.push({ vx, vy, vh, bound, bounce: bound === 1 && path.at(-1).bound === 0 });
  }
  return path;
}

// Would a swing started now meet the ball? The hit comes three steps later.
function meets(me, ball, path) {
  const { hand } = me;
  const reach = me.trait.reach ?? 0; // net reach is for volleys, and the bot plays none
  const at = path[3];
  if (!at || at.bound !== 1 || at.vh > 120 || at.vy < me.vy - 120 || at.vy > me.vy + 80) return false;
  const nx = ball.vx + ball.ax * 2;
  const zone = (x1, x2) => (hand > 0 ? [x1, x2] : [-x2, -x1]);
  const smash = zone(-30, 50);
  const smash_height = ball.bound > 0 ? 70 * ball.lift ** 2 : 70;
  const [x1, x2] = ball.vh > smash_height && nx > me.vx + smash[0] && nx < me.vx + smash[1] ? smash
    : hand * (ball.vx + ball.ax * 3 - me.vx) < 0 ? zone(-60, 10) : zone(-10, 60);
  return at.vx >= me.vx + x1 - reach && at.vx <= me.vx + x2 + reach;
}

// Runs to where the ball will be, taps Space when it can reach, and aims away from the opponent.
function bot(root, court, random, key) {
  let waited = 0, reaction;
  let serve_keys = [];
  const held = new Set();
  const hold = (...codes) => {
    for (const code of [LEFT, UP, RIGHT, DOWN]) {
      if (codes.includes(code) === held.has(code)) continue;
      held[codes.includes(code) ? 'add' : 'delete'](code);
      key(code, codes.includes(code));
    }
  };
  const tap = () => key(SPACE, true);
  return () => {
    key(SPACE, false); // a tap lasts one step
    const { mcBall: ball, mcPlayer0: me, mcPlayer1: com, mcMes: mes } = root;
    const away = com.vx > 0 ? LEFT : RIGHT;
    if (mes._currentframe >= 19) return tap();
    if (me.stat === 4) return tap(); // toss
    if (me.stat === 5) {
      if (me.cnt === 1) serve_keys = [[LEFT], [RIGHT], []][Math.floor(random() * 3)];
      hold(...serve_keys);
      if (me.cnt === 8) tap();
      return;
    }
    if (me.stat === 3) return hold(away);
    const coming = ball.side === 1 && ball.moving && root.rally_cnt > 0;
    waited = coming ? waited + 1 : 0;
    let goal = { x: 0, y: 370 };
    if (coming) {
      if (waited === 1) reaction = Math.floor(REACTION + random());
      if (waited <= reaction) return hold();
      const path = flight(ball, court);
      const first = path.find((p) => p.bounce);
      const out = first && (Math.abs(first.vx) > 180 || first.vy > (root.rally_cnt === 1 ? 200 : 360));
      if (!out && meets(me, ball, path)) tap();
      // The first place after the bounce that can be reached in time, or else the last one.
      for (let k = 3; k < path.length; k++) {
        const p = path[k];
        if (p.bound !== 1 || p.vh > 110) continue;
        goal = { x: p.vx - me.hand * 20, y: Math.min(420, Math.max(40, p.vy)) };
        if (Math.max(Math.abs(goal.x - me.vx), Math.abs(goal.y - me.vy)) <= me.footwork * (k - 2)) break;
      }
    }
    const near = me.footwork / 2;
    const keys = [];
    if (me.vx > goal.x + near) keys.push(LEFT);
    if (me.vx < goal.x - near) keys.push(RIGHT);
    if (me.vy > goal.y + near) keys.push(UP);
    if (me.vy < goal.y - near) keys.push(DOWN);
    hold(...keys);
  };
}

// One match. Returns 0 if the near side (the bot) won. rallies collects the length of each rally.
function play(near, far, court, seed, rallies) {
  const random = seeded(seed);
  const parent = {
    pname: ['YOU', 'COM'], players: [near, far], court, modern: true, match_mode: 0,
    _world: () => [1, 0, 0, 1, 0, 0], gotoAndStop: () => {},
  };
  const init = screens[282][1];
  const scripts = { ...screens, 282: { 1: (clip, movie) => { clip._parent = parent; init(clip, movie); } } };
  const movie = new Movie(game, 282, { scripts, random });
  const { root } = movie;
  const act = bot(root, court, seeded(seed ^ 0x5bd1e995), (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)));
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
  const even = results.filter((r) => r.i === undefined);
  const near_wins = even.filter((r) => r.winner === 0).length;
  console.log(`Baseline, neutral players on hard, ${BASELINE} matches: bot ${percent(near_wins, BASELINE)}, computer ${percent(BASELINE - near_wins, BASELINE)}; ${lengths(even.flatMap((r) => r.rallies))}`);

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
    ['even baseline (35-65%)', near_wins >= 0.35 * BASELINE && near_wins <= 0.65 * BASELINE],
    [`Nadal best on clay (next: ${rival.name} ${percent(rival.clay.wins, rival.clay.games)})`, rate(rival.clay) < rate(nadal.clay)],
    ['Nadal loses at least 10% on clay', rate(nadal.clay) <= 0.9],
    ['everyone between 15% and 85% overall', table.every((p) => rate(p.all) >= 0.15 && rate(p.all) <= 0.85)],
  ];
  console.log();
  for (const [text, ok] of checks) console.log(ok ? 'ok    ' : 'NOT   ', text);
  process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
}

const neutral = (name) => ({ name, skills: Array(8).fill(6) });

function fixtures(rounds) {
  const list = [];
  for (let i = 0; i < BASELINE; i++) list.push({ surface: 'hard', seed: i + 1 });
  for (let round = 0; round < rounds; round++) {
    for (const surface of SURFACES) {
      ROSTER.forEach((_, i) => ROSTER.forEach((_, j) => {
        if (i !== j) list.push({ i, j, surface, seed: 1000 + list.length });
      }));
    }
  }
  for (let round = 0; round < NADAL_CLAY_ROUNDS; round++) {
    ROSTER.forEach((_, j) => {
      if (j === NADAL) return;
      for (const [i, far] of [[NADAL, j], [j, NADAL]]) list.push({ i, j: far, surface: 'clay', extra: true, seed: 1000 + list.length });
    });
  }
  return list;
}

function run({ i, j, surface, seed, extra }) {
  const rallies = [];
  const court = COURTS[surface];
  // Both players draw a form before the match, as the bracket has them do.
  const random = seeded(seed ^ 0x2545f491);
  const forms = i === undefined ? [] : [i, j].map((p) => draw_form(ROSTER[p], court, random));
  const [near, far] = i === undefined ? [neutral('A'), neutral('B')] : [i, j].map((p, side) => ({ ...ROSTER[p], skills: forms[side].skills }));
  const winner = play(near, far, court, seed, rallies);
  return { i, j, surface, winner, extra, drawn: forms.map(({ form }) => form), rallies };
}

if (!isMainThread) {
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
