import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { matchScripts } from '../src/match.js';
import { Movie } from '../src/player.js';
import { originalMatch } from './oracle.mjs';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SOUND_NAMES = { 1: 'app2.wav', 2: 'app.wav', 3: 'Hit.wav', 4: 'Bound.wav' };

// The ported match on the real player, inside a stand-in for the main timeline.
function portedMatch({ pname, player_data, match_mode, random }) {
  const log = [];
  const parent = {
    pname, player_data, match_mode, kaisen: 0, result_txt: [], _world: () => [1, 0, 0, 1, 0, 0],
    gotoAndStop: (label) => log.push(`goto ${label}`),
    after_match: () => log.push(`won ${parent.result_txt[0]}`),
  };
  const init = matchScripts[282][1];
  const scripts = { ...matchScripts, 282: { 1: (clip, movie) => { clip._parent = parent; init(clip, movie); } }, 50: SPACE_PROMPT };
  const movie = new Movie(game, 282, { scripts, random, onSound: (id) => SOUND_NAMES[id] && log.push(SOUND_NAMES[id]) });
  return { root: movie.root, log, step: () => movie.step(), key: (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)) };
}
const SPACE_PROMPT = {
  1: (t) => { t.stop(); t.onKeyDown = (code) => { if (code === SPACE) { t.onKeyDown = null; t.gotoAndPlay(2); } }; },
  13: (t) => { t.stop(); t._parent.after_space(); },
};

const pick = (from, keys) => Object.fromEntries(keys.split(' ').map((k) => [k, from[k]]));
const PLAYER = 'vx vy _x _y stat stroke_type wm net_flg forehand backhand serve footwork netplay tech';
const state = ({ root, log }) => ({
  ...pick(root, 'server receiver serve_pos play_winner fault_cnt rally_cnt play_result point gpoint game_winner match_winner score_txt'),
  ball: pick(root.mcBall, 'vx vy vh ax ay up down side bound moving dx dy _x _y _visible'),
  you: pick(root.mcPlayer0, PLAYER),
  com: pick(root.mcPlayer1, PLAYER),
  message: root.mcMes.mes_txt,
  shadows: [pick(root.mcBallShadow, '_x _y _visible'), pick(root.mcShadow0, '_x _y'), pick(root.mcShadow1, '_x _y')],
  court: [root.mcBound._x, root.mcBound._y, root.mcNet._y],
  sounds: [log.length, log.at(-1)],
});
const size = (scale) => Math.round(scale * 1e6);
const frames = {
  original: ({ root }) => [root.mcPlayer0.label, root.mcPlayer1.label, root.mcMes.frame, size(root.mcPlayer0._xscale), size(root.mcPlayer1._xscale)],
  port: ({ root }) => {
    const label = (mc) => Object.entries(game.sprites[mc._id].labels).find(([, f]) => f === mc._currentframe)?.[0];
    return [label(root.mcPlayer0), label(root.mcPlayer1), root.mcMes._currentframe, size(root.mcPlayer0._m[0] * 100), size(root.mcPlayer1._m[0] * 100)];
  },
};

// Keys for a decent player who chases the ball, with some random mistakes.
function chaser(random, rush) {
  let space = false;
  return ({ root: { mcBall: ball, mcPlayer0: me, mcMes: mes, rally_cnt } }) => {
    const swinging = me.stat === 3;
    const coming = ball.side === 1;
    const goalX = coming && rally_cnt ? ball.vx - 20 : 0;
    const wantLeft = swinging ? random() < 0.3 : me.vx > goalX + 8;
    const wantRight = swinging ? !wantLeft && random() < 0.4 : me.vx < goalX - 8;
    const near = coming && ball.vy > me.vy - 90 && (ball.bound > 0 || rally_cnt > 1);
    space = space ? random() < 0.5 : me.stat === 4 || me.stat === 5 ? random() < 0.3 : near || (mes.frame ?? mes._currentframe) >= 19 ? random() < 0.8 : random() < 0.01;
    return { [LEFT]: wantLeft, [RIGHT]: wantRight, [UP]: random() < rush, [DOWN]: random() < 0.15, [SPACE]: space };
  };
}

function same(port, original, where) {
  const actual = [state(port), frames.port(port)];
  const expected = [state(original), frames.original(original)];
  // Comparing text is much faster, so only build the readable difference when there is one.
  if (JSON.stringify(actual) !== JSON.stringify(expected)) assert.deepEqual(actual, expected, where);
}

// Plays both side by side with the same keys and random numbers. Returns the original at the end.
function compare(seed, maxSteps = 40000) {
  const skills = seeded(seed + 5000);
  for (let i = 0; i < 5; i++) skills();
  const row = () => Array.from({ length: 6 }, () => Math.floor(skills() * 10));
  const setup = { pname: ['YOU', 'COM'], player_data: [row(), row()], match_mode: (seed >> 1) % 2 };
  if (seed % 2) setup.player_data = [[9, 9, 9, 9, 0, 0], [0, 0, 0, 0, 0, 0]]; // so that you win some
  const original = originalMatch({ ...setup, random: seeded(seed) });
  const port = portedMatch({ ...setup, random: seeded(seed) });
  const bot = chaser(seeded(seed + 900), seed % 4 ? 0.1 : 0.6); // every fourth one runs to the net
  const held = {};
  const ended = () => original.log.slice(-3).some((line) => /^(goto|won)/.test(line)); // a bounce can follow in the same step
  let step = 0;
  for (; step < maxSteps && !ended(); step++) {
    same(port, original, `seed ${seed}, step ${step}`);
    for (const [code, down] of Object.entries(bot(original))) {
      if (!!held[code] === down) continue;
      held[code] = down;
      original.key(+code, down);
      port.key(+code, down);
    }
    original.step();
    port.step();
  }
  same(port, original, `seed ${seed}, end`);
  return { original, port, step, ended: ended() };
}

test('the port matches the original script on every step of complete matches', () => {
  const results = [];
  const messages = new Set();
  for (let seed = 1; seed <= 16; seed++) {
    const { original, ended } = compare(seed);
    assert.ok(ended, `seed ${seed} finished`);
    results.push(original.root.match_winner);
    for (const line of original.log) messages.add(line.split(' ')[0]);
  }
  assert.ok(results.includes(0) && results.includes(1), `both sides win some matches: ${results}`);
  assert.deepEqual([...messages].sort(), ['Bound.wav', 'Hit.wav', 'app.wav', 'app2.wav', 'goto', 'won']);
});

// A ported match set to a chosen situation.
function situation(setup) {
  const port = portedMatch({ pname: ['YOU', 'COM'], player_data: [[5, 3, 6, 4, 0, 0], [4, 5, 4, 5, 5, 0]], match_mode: 0, random: seeded(7) });
  Object.assign(port.root, setup);
  return port;
}
const run = (port, n) => { for (let i = 0; i < n; i++) port.step(); };
const pressSpace = (port) => { port.step(); port.key(SPACE, true); port.key(SPACE, false); run(port, 13); };

test('at 2-2 in games the next game makes it 3-2 and the match goes on', () => {
  const port = situation({ gpoint: [2, 2], point: [3, 0], play_winner: 0 });
  port.root.start_score();
  assert.equal(port.root.mcMes.mes_txt, 'Game won by YOU');
  pressSpace(port);
  assert.deepEqual(port.root.gpoint, [3, 2]);
  assert.equal(port.root.mcMes._currentframe, 2);
  assert.equal(port.root.score_txt, 'COM 0 - 0 YOU');
});

test('at 2-1 in games the next game wins the match 3-1', () => {
  const port = situation({ gpoint: [2, 1], point: [3, 0], play_winner: 0 });
  port.root.start_score();
  pressSpace(port);
  assert.deepEqual(port.root.gpoint, [3, 1]);
  assert.equal(port.root.match_winner, 0);
  assert.equal(port.root.mcMes._currentframe, 25);
  pressSpace(port);
  assert.deepEqual(port.log, ['goto title']);
});

test('a second fault shows DOUBLE FAULT and gives the receiver the point', () => {
  const port = situation({ fault_cnt: 1, rally_cnt: 1 });
  Object.assign(port.root.mcBall, { moving: 1, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5, bound: 0 });
  port.step();
  assert.equal(port.root.mcMes.mes_txt, 'DOUBLE FAULT');
  run(port, 30);
  assert.deepEqual(port.root.point, [0, 1]);
});

test('hitting the serve before it bounces gives the server the point', () => {
  const port = situation({ server: 1, receiver: 0, rally_cnt: 1 });
  Object.assign(port.root.mcPlayer0, { stat: 3, cnt: 2, stroke_type: 1, hit_x1: -10, hit_x2: 60, hit_y1: -120, hit_y2: 80, vx: 0, vy: 380 });
  Object.assign(port.root.mcBall, { moving: 1, side: 1, bound: 0, vx: 10, vy: 370, vh: 40, ax: 0, ay: 0, up: 0, down: 0 });
  port.step();
  assert.deepEqual(port.root.point, [0, 1]);
});

test('deuce: a point gives the advantage, losing the next returns to deuce', () => {
  const { root } = situation({ point: [3, 3], play_winner: 0 });
  root.start_score();
  assert.equal(root.score_txt, 'Advantage YOU');
  root.play_winner = 1;
  root.start_score();
  assert.equal(root.score_txt, 'DEUCE');
});
