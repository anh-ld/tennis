import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bot_match, createBot } from '../src/bot.js';
import { flight } from '../src/brain.js';
import { matchScripts } from '../src/match.js';
import { Movie } from '../src/player.js';
import { COURTS, ROSTER } from '../src/players.js';
import { how_far } from '../src/poses.js';
import { points_text, PS_SERVE, PS_STROKE } from '../src/rules.js';
import { scripts as screens } from '../src/screens.js';
import { seeded } from '../src/util.js';
import { in_weather } from '../src/weather.js';
import { originalMatch } from './oracle.mjs';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;
const SOUND_NAMES = { 1: 'app2.wav', 2: 'app.wav', 3: 'Hit.wav', 4: 'Bound.wav', serve: 'Hit.wav' };

function portedMatch({ pname, players, court = COURTS.hard, modern = false, match_mode, random, settings, weather }) {
  const log = [];
  const volumes = [];
  const crowd = [];
  const parent = {
    pname, players, court, modern, weather, match_mode, kaisen: 0, result_txt: [], _world: () => [1, 0, 0, 1, 0, 0],
    gotoAndStop: (label) => log.push(`goto ${label}`),
    after_match: () => log.push(`won ${parent.result_txt[0]}`),
  };
  const init = matchScripts[282][1];
  const scripts = { ...matchScripts, 282: { 1: (clip, movie) => { clip._parent = parent; init(clip, movie); } }, 50: screens[50] };
  const movie = new Movie(game, 282, { scripts, random, settings, onCrowd: (...it) => crowd.push(it), onSound: (id, { volume }) => {
    if (!SOUND_NAMES[id]) return;
    log.push(SOUND_NAMES[id]);
    volumes.push(volume);
  } });
  return { root: movie.root, log, volumes, crowd, step: () => movie.step(), key: (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)) };
}

function athlete({ serve = 6, speed = 6, net = 6, control = 6, spin = 6, stamina = 6 } = {}) {
  return { skills: [6, 6, serve, speed, net, control, spin, stamina] };
}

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

function compare(seed, maxSteps = 40000) {
  const skills = seeded(seed + 5000);
  for (let i = 0; i < 5; i++) skills();
  const row = () => Array.from({ length: 4 }, () => Math.floor(skills() * 10));
  let rows = [row(), row()];
  if (seed % 2) rows = [[9, 9, 9, 9], [0, 0, 0, 0]]; // so that you win some
  const setup = { pname: ['YOU', 'COM'], match_mode: (seed >> 1) % 2 };
  // Net play and technique stay at the original's 5, which is skill 6 here.
  const original = originalMatch({ ...setup, player_data: rows.map((four) => [...four, 5, 5]), random: seeded(seed) });
  const players = rows.map((four) => ({ skills: [...four.map((skill) => skill + 1), 6, 6, 6, 6] }));
  const port = portedMatch({ ...setup, players, random: seeded(seed) });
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

test('the port matches the original script on every step of complete matches', { timeout: 30000 }, () => { // sixteen whole matches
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

function situation(setup, { you = athlete(), com = athlete(), ...options } = {}) {
  const port = portedMatch({ pname: ['YOU', 'COM'], players: [you, com], match_mode: 0, random: seeded(7), ...options });
  Object.assign(port.root, setup);
  return port;
}
const run = (port, n) => { for (let i = 0; i < n; i++) port.step(); };
const pressSpace = (port) => { port.step(); port.key(SPACE, true); port.key(SPACE, false); run(port, 13); };

test('the crowd gasps at a near miss, not at a wild one, and falls silent when the match is left', () => {
  const heard = (vx, modern = true) => {
    const port = situation({ rally_cnt: 4 }, { modern });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 0, vx, vy: -100, vh: 1, ax: 0, ay: -5, up: 0, down: 3 });
    port.step();
    assert.equal(port.root.play_result, 2);
    return port;
  };
  const kinds = ({ crowd }) => crowd.map(([kind]) => kind);
  assert.ok(kinds(heard(190)).includes('gasp'));
  assert.ok(!kinds(heard(260)).includes('gasp'));
  assert.deepEqual(heard(190, false).crowd, []);
  const port = heard(190);
  port.root._remove();
  assert.deepEqual(port.crowd.at(-1), ['level', 0]);
});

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

function strike(port, ball = {}) {
  Object.assign(port.root, { rally_cnt: 2, play_result: 0 });
  Object.assign(port.root.mcPlayer0, { stat: 3, cnt: 2, stroke_type: 1, hit_x1: -10, hit_x2: 60, hit_y1: -120, hit_y2: 80, vx: 0, vy: 340 });
  Object.assign(port.root.mcBall, { moving: 1, side: 1, bound: 0, vx: 20, vy: 320, vh: 40, ax: 0, ay: 0, up: 0, down: 0, ...ball });
  port.step();
  return port.root.mcBall;
}
const speed = (ball) => Math.hypot(ball.ax, ball.ay);

function bounce(court, ball = {}) {
  const { root, step } = situation({ rally_cnt: 2 }, { court });
  Object.assign(root.mcBall, { moving: 1, side: 0, bound: 0, spin: 6, vx: 0, vy: -200, vh: 1, ax: 3, ay: -6, up: 0, down: 5, ...ball });
  step();
  return pick(root.mcBall, 'up ax ay');
}

test('clay bounces slower and higher than hard, grass faster and lower, and only the first time', () => {
  assert.deepEqual(bounce(COURTS.hard), { up: 10 / 3, ax: 9 / 5, ay: -18 / 5 });
  assert.deepEqual(bounce(COURTS.clay), { up: 3.7, ax: 1.5, ay: -3 });
  assert.deepEqual(bounce(COURTS.grass), { up: 2.9, ax: 2.1, ay: -4.2 });
  assert.deepEqual(bounce(COURTS.night), bounce(COURTS.hard));
  assert.deepEqual(bounce(COURTS.clay, { bound: 1 }), bounce(COURTS.hard));
});

test('a shot with Spin 10 bounces higher and jumps further than with Spin 1', () => {
  const after = (spin) => {
    const port = situation({}, { you: athlete({ spin }) });
    const ball = strike(port);
    assert.equal(port.root.rally_cnt, 3);
    Object.assign(ball, { vh: 0.1, up: 0, down: 5, ax: 3, ay: -6 });
    port.step();
    return pick(ball, 'up ay');
  };
  assert.ok(after(10).up > after(1).up);
  assert.ok(after(10).ay < after(1).ay);
});

test('a high clay bounce is not a free smash', () => {
  const stroke = (court, vh) => {
    const port = situation({ rally_cnt: 2 }, { court });
    const { mcBall, mcPlayer0 } = port.root;
    Object.assign(mcBall, { moving: 1, side: 1, bound: 0, spin: 6, vx: 0, vy: 300, vh: 1, ax: 0, ay: 0, up: 0, down: 5 });
    port.step();
    mcPlayer0.stat = 1;
    Object.assign(mcBall, { moving: 0, vx: mcPlayer0.vx + 10, vh });
    port.key(SPACE, true);
    port.step();
    return mcPlayer0.stroke_type;
  };
  assert.equal(stroke(COURTS.hard, 80), 3);
  assert.equal(stroke(COURTS.clay, 80), 1);
  assert.equal(stroke(COURTS.hard, 60), 1);
  assert.equal(stroke(COURTS.grass, 60), 3); // a low bounce is smashed lower
});

test('Control 10 lands closer to the aim than Control 1, which can miss the court from a corner aim', () => {
  const shots = (control) => {
    const port = situation({}, { you: athlete({ control }) });
    port.key(LEFT, true);
    port.key(UP, true);
    let miss = 0, out = 0;
    for (let i = 0; i < 200; i++) {
      const { dx, dy } = strike(port);
      miss += Math.hypot(dx + 120, dy + 1040 / 3); // the middle of the far left corner cell
      if (dx < -180 || dy < -360) out++;
    }
    return { miss, out };
  };
  const [wild, exact] = [shots(1), shots(10)];
  assert.ok(exact.miss < wild.miss * 0.6, `${exact.miss} against ${wild.miss}`);
  assert.equal(exact.out, 0);
  assert.ok(wild.out > 0);
});

test('Net 10 reaches a volley that Net 1 misses, and hits volleys harder', () => {
  const volley = (net, ball) => {
    const port = situation({}, { you: athlete({ net }) });
    const hit = strike(port, ball);
    return { reached: port.root.rally_cnt === 3, speed: speed(hit) };
  };
  assert.equal(volley(10, { vx: 70 }).reached, true);
  assert.equal(volley(1, { vx: 70 }).reached, false);
  assert.equal(volley(10, { vx: 70, bound: 1, lift: 1 }).reached, false); // only before the bounce
  assert.ok(volley(10).speed > volley(1).speed);
  assert.equal(volley(10, { bound: 1, lift: 1 }).speed, volley(1, { bound: 1, lift: 1 }).speed);
});

function stride(you, options, rally_cnt = 0) {
  const port = situation({ rally_cnt }, { you, ...options });
  const me = port.root.mcPlayer0;
  me.stat = 1;
  const from = me.vx;
  port.key(LEFT, true);
  port.step();
  return from - me.vx;
}

test('after 20 shots Stamina 1 has slowed more than Stamina 10, in modern matches only', () => {
  const tired = (stamina, rally, modern = true) => stride(athlete({ stamina }), { modern }, rally);
  const fresh = tired(6, 0);
  assert.ok(tired(1, 20) < tired(10, 20));
  assert.ok(tired(10, 20) < fresh);
  assert.ok(Math.abs(tired(1, 100) - fresh * 0.7) < 1e-9);
  assert.equal(tired(1, 20, false), fresh);
});

test('letting go of an arrow stops at once on every court', () => {
  for (const court of Object.values(COURTS)) {
    const port = situation({ rally_cnt: 2 }, { court, modern: true });
    const me = port.root.mcPlayer0;
    me.stat = 1;
    port.key(LEFT, true);
    run(port, 3);
    port.key(LEFT, false);
    const { vx, vy } = me;
    run(port, 3);
    assert.deepEqual([me.vx, me.vy], [vx, vy], court.name);
  }
});

const [FORE, BACK, SMASH] = [1, 2, 3];
const roster = (name) => {
  const player = ROSTER.find((p) => p.name === name);
  return { ...player, skills: player.sets[COURTS.hard.surface] };
};
// A neutral athlete with one player's trait and hand, so nothing else differs.
const like = (name) => ({ ...athlete(), trait: roster(name).trait, left: roster(name).left });

test('a left-hander plays a forehand on the left and a backhand on the right, as you and as the computer', () => {
  const swing = (pn, player, x) => {
    const port = situation({ rally_cnt: 2 }, pn ? { com: player } : { you: player });
    const mc = port.root[`mcPlayer${pn}`];
    Object.assign(mc, { stat: 1, wm: 1, vx: 0 });
    Object.assign(port.root.mcBall, { moving: 0, vx: x, vy: mc.vy - 1, vh: 30, ax: 0, ay: 0 });
    if (!pn) port.key(SPACE, true);
    port.step();
    return { stroke: mc.stroke_type, zone: [mc.hit_x1, mc.hit_x2], mirrored: mc._m[0] < 0 };
  };
  const nadal = like('NADAL');
  // The computer faces you, so its right hand is on your left.
  assert.deepEqual(swing(0, athlete(), -30), { stroke: BACK, zone: [-60, 10], mirrored: false });
  assert.deepEqual(swing(0, nadal, -30), { stroke: FORE, zone: [-60, 10], mirrored: true });
  assert.deepEqual(swing(0, nadal, 30), { stroke: BACK, zone: [-10, 60], mirrored: true });
  assert.deepEqual(swing(1, athlete(), -30), { stroke: FORE, zone: [-60, 10], mirrored: false });
  assert.deepEqual(swing(1, nadal, -30), { stroke: BACK, zone: [-60, 10], mirrored: true });
  assert.deepEqual(swing(1, nadal, 30), { stroke: FORE, zone: [-10, 60], mirrored: true });
});

test('a left-hander tosses from the other side and swaps the running poses', () => {
  const { left } = like('NADAL');
  const toss = (pn, player) => {
    const port = situation({ server: pn, receiver: 1 - pn }, pn ? { com: player } : { you: player });
    const mc = port.root[`mcPlayer${pn}`];
    Object.assign(mc, { stat: 5, cnt: 6, vx: 100 });
    port.step();
    return port.root.mcBall.vx - mc.vx;
  };
  assert.equal(left, true);
  assert.deepEqual([toss(0, athlete()), toss(0, like('NADAL'))], [10, -10]);
  assert.deepEqual([toss(1, athlete()), toss(1, like('NADAL'))], [-10, 10]);
  const pose = (pn, player) => {
    const port = situation({ rally_cnt: 2 }, pn ? { com: player } : { you: player });
    const mc = port.root[`mcPlayer${pn}`];
    Object.assign(mc, { stat: 1, wm: 2, vx: 100, dest_x: -100, dest_y: mc.vy });
    if (!pn) port.key(LEFT, true);
    port.step();
    return Object.entries(game.sprites[mc._id].labels).find(([, f]) => f === mc._currentframe)[0];
  };
  for (const pn of [0, 1]) assert.notEqual(pose(pn, athlete()), pose(pn, like('NADAL')));
});

test('each court has its own ground', () => {
  const ground = (court) => situation({}, { court }).root.mcGround.colour?.('#5f9700') ?? '#5f9700';
  assert.equal(ground(COURTS.grass), '#5f9700'); // as drawn
  assert.equal(new Set(Object.values(COURTS).map(ground)).size, 4);
});

// One shot by the user from a chosen situation. A random number near one aims wide, which shows the spread.
function rally_shot(you, { setup, stroke = FORE, me, ball, modern } = {}) {
  const port = situation({}, { you, modern, random: () => 0.9 });
  Object.assign(port.root, { rally_cnt: 2, play_result: 0, ...setup });
  const [hit_x1, hit_x2] = stroke === BACK ? [-60, 10] : [-10, 60];
  Object.assign(port.root.mcPlayer0, { stat: 3, cnt: 2, stroke_type: stroke, hit_x1, hit_x2, hit_y1: -120, hit_y2: 80, vx: 0, vy: 340, ...me });
  const { vy } = port.root.mcPlayer0;
  Object.assign(port.root.mcBall, { moving: 1, side: 1, bound: 1, lift: 1, vx: stroke === BACK ? -20 : 20, vy: vy - 20, vh: 40, ax: 0, ay: 0, up: 0, down: 0, ...ball });
  const before = port.root.rally_cnt;
  port.step();
  const { mcBall } = port.root;
  const hit = port.root.rally_cnt > before;
  return { hit, port, speed: speed(mcBall), wide: mcBall.dx };
}

function height(you, stroke) {
  const { port } = rally_shot(you, { stroke });
  Object.assign(port.root.mcBall, { vh: 0.1, up: 0, down: 5 });
  port.step();
  return port.root.mcBall.up;
}

function against(name, options) {
  const [plain, traited] = [athlete(), like(name)].map((you) => rally_shot(you, options));
  assert.ok(plain.hit && traited.hit, `${name} hit the ball`);
  return { faster: traited.speed / plain.speed, wider: traited.wide / plain.wide };
}
const same_shot = { faster: 1, wider: 1 };

test('Federer hits harder only from inside the court', () => {
  assert.ok(against('FEDERER').faster > 1.05);
  assert.deepEqual(against('FEDERER', { me: { vy: 380 } }), same_shot);
});

test('Djokovic returns serve faster and more exactly, and the next shot is as usual', () => {
  const back = against('DJOKOVIC', { setup: { rally_cnt: 1 } });
  assert.ok(back.faster > 1.05 && back.wider < 1, JSON.stringify(back));
  assert.deepEqual(against('DJOKOVIC'), same_shot);
});

test('Wawrinka hits a backhand as hard as a forehand', () => {
  const forehand = rally_shot(athlete(), { ball: { vx: 0 } });
  const backhand = rally_shot(like('WAWRINKA'), { stroke: BACK, ball: { vx: 0 } });
  assert.ok(against('WAWRINKA', { stroke: BACK }).faster > 1.05);
  assert.ok(Math.abs(backhand.speed / forehand.speed - 1) < 0.05, `${backhand.speed} against ${forehand.speed}`);
  assert.deepEqual(against('WAWRINKA'), same_shot);
});

test('Medvedev is more exact only from behind the baseline', () => {
  assert.ok(against('MEDVEDEV', { me: { vy: 390 } }).wider < 1);
  assert.deepEqual(against('MEDVEDEV'), same_shot);
});

test('Alcaraz hits volleys and smashes harder, and not other shots', () => {
  assert.ok(against('ALCARAZ', { ball: { bound: 0 } }).faster > 1.05);
  assert.ok(against('ALCARAZ', { stroke: SMASH, ball: { vh: 90 } }).faster > 1.05);
  assert.deepEqual(against('ALCARAZ'), same_shot);
});

test('Sinner hits harder from the fifth shot of a rally', () => {
  assert.deepEqual(against('SINNER', { setup: { rally_cnt: 3 } }), same_shot);
  assert.ok(against('SINNER', { setup: { rally_cnt: 4 } }).faster > 1.05);
});

test('Sabalenka hits groundstrokes harder and wider, but not volleys', () => {
  const ground = against('SABALENKA');
  assert.ok(ground.faster > 1.05 && ground.wider > 1, JSON.stringify(ground));
  assert.deepEqual(against('SABALENKA', { ball: { bound: 0 } }), same_shot);
});

test('Sharapova is more exact on a break point, against her or for her', () => {
  assert.ok(against('SHARAPOVA', { setup: { point: [0, 3] } }).wider < 1);
  assert.ok(against('SHARAPOVA', { setup: { server: 1, receiver: 0, point: [3, 0] } }).wider < 1);
  assert.deepEqual(against('SHARAPOVA', { setup: { point: [3, 0] } }), same_shot); // a game point only
  assert.deepEqual(against('SHARAPOVA', { setup: { point: [3, 3] } }), same_shot);
  assert.equal(like('SHARAPOVA').trait.calm, true);
});

// A serve is struck high, as a smash.
const serve = (point, fault_cnt = 0) => ({ setup: { rally_cnt: 0, point, fault_cnt }, stroke: SMASH, ball: { bound: 0, vh: 90 } });

test('Serena serves faster on a break point or game point', () => {
  const at = (point) => rally_shot(like('SERENA'), serve(point)).speed;
  assert.ok(at([2, 3]) > at([0, 0]) * 1.05); // 30-40
  assert.equal(at([3, 1]), at([2, 3]));
  assert.equal(at([0, 0]), rally_shot(athlete(), serve([0, 0])).speed);
  assert.deepEqual(against('SERENA', { setup: { point: [2, 3] } }), same_shot); // not a rally shot
});

test('Osaka hits only the first serve harder', () => {
  assert.ok(against('OSAKA', serve([0, 0])).faster > 1.05);
  assert.deepEqual(against('OSAKA', serve([0, 0], 1)), same_shot);
  assert.deepEqual(against('OSAKA'), same_shot);
});

test('the computer has its trait too', () => {
  const serve_speed = (com) => {
    const port = situation({ server: 1, receiver: 0, point: [3, 2] }, { com });
    Object.assign(port.root.mcPlayer1, { stat: 3, cnt: 2, stroke_type: SMASH, hit_x1: -50, hit_x2: 30, hit_y1: -80, hit_y2: 120, vx: 0, vy: -380 });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 0, vx: -10, vy: -370, vh: 90, ax: 0, ay: 0, up: 0, down: 0 });
    port.step();
    assert.equal(port.root.rally_cnt, 1);
    return speed(port.root.mcBall);
  };
  assert.ok(serve_speed(like('SERENA')) > serve_speed(athlete()) * 1.05);
});

test('Henin keeps her backhand low and Swiatek kicks her forehand up, each on that stroke only', () => {
  assert.ok(height(like('HENIN'), BACK) < height(athlete(), BACK) * 0.9);
  assert.equal(height(like('HENIN'), FORE), height(athlete(), FORE));
  assert.ok(height(like('SWIATEK'), FORE) > height(athlete(), FORE) * 1.1);
  assert.equal(height(like('SWIATEK'), BACK), height(athlete(), BACK));
});

test('Venus reaches further on any shot', () => {
  const at = (name) => rally_shot(name ? like(name) : athlete(), { ball: { vx: 65 } }).hit;
  assert.deepEqual([at(), at('VENUS')], [false, true]);
});

test('Gauff runs faster, and Murray does when behind in games, as you and as the computer', () => {
  const run = (pn, player, gpoint) => {
    const port = situation({ rally_cnt: 2, gpoint }, pn ? { com: player } : { you: player });
    const mc = port.root[`mcPlayer${pn}`];
    Object.assign(mc, { stat: 1, wm: 2, vx: 100, dest_x: -100, dest_y: mc.vy });
    if (!pn) port.key(LEFT, true);
    port.step();
    return 100 - mc.vx;
  };
  for (const pn of [0, 1]) {
    const behind = pn ? [1, 0] : [0, 1];
    assert.ok(run(pn, like('GAUFF'), [0, 0]) > run(pn, athlete(), [0, 0]) * 1.05);
    assert.ok(run(pn, like('MURRAY'), behind) > run(pn, athlete(), behind) * 1.05);
    assert.equal(run(pn, like('MURRAY'), [...behind].reverse()), run(pn, athlete(), [0, 0]));
  }
});

test('pressing Space swings at once, without waiting for the release', () => {
  const port = situation({ rally_cnt: 2 }, { modern: true });
  port.root.mcPlayer0.stat = 1;
  port.key(SPACE, true);
  port.step();
  assert.equal(port.root.mcPlayer0.stat, 3);
});

test('the fans applaud an ace and a rally in a quick match too, but not a short ordinary point', () => {
  const heard = (rally_cnt, vx, bound) => {
    const port = situation({ rally_cnt }, { modern: true, match_mode: 0 });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound, vx, vy: -100, vh: 0, ax: 0, ay: -5, up: 0, down: 5 });
    port.step();
    return port.log.includes('app.wav');
  };
  assert.ok(heard(1, 0, 1));
  assert.ok(!heard(2, 0, 1));
  assert.ok(heard(5, 0, 1));
  assert.ok(heard(4, 260, 0));
  assert.ok(!heard(2, 260, 0));
});

test('the applause after a long rally is louder than after a short one', () => {
  const volume = (rally_cnt) => {
    const port = situation({ rally_cnt }, { match_mode: 1 });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 1, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
    port.step();
    return port.volumes[port.log.indexOf('app.wav')];
  };
  assert.ok(volume(16) > volume(3), `${volume(16)} against ${volume(3)}`);
  assert.equal(volume(40), 1);
});

test('the server is less exact facing a break point, unless calm, and the receiver is not', () => {
  const wide = (point, { server = 0, you = athlete(), modern = true } = {}) =>
    rally_shot(you, { setup: { server, receiver: 1 - server, point }, modern }).wide;
  assert.ok(wide([2, 3]) > wide([3, 2])); // 30-40 against 40-30
  assert.equal(wide([3, 2]), wide([0, 0]));
  assert.equal(wide([2, 3], { server: 1 }), wide([0, 0])); // your break point
  assert.equal(wide([3, 2], { server: 1 }), wide([0, 0]));
  assert.equal(wide([2, 3], { you: like('SHARAPOVA') }), wide([2, 3], { you: like('SHARAPOVA'), modern: false }));
  assert.equal(wide([2, 3], { modern: false }), wide([0, 0]));
});

test('the computer gets nervous on its own serve too', () => {
  const landed = (point) => {
    const port = situation({ server: 1, receiver: 0, point }, { modern: true, random: () => 0.9 });
    Object.assign(port.root.mcPlayer1, { stat: 3, cnt: 2, stroke_type: SMASH, hit_x1: -50, hit_x2: 30, hit_y1: -80, hit_y2: 120, vx: 0, vy: -380 });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 0, vx: -10, vy: -370, vh: 90, ax: 0, ay: 0, up: 0, down: 0 });
    port.step();
    return [port.root.mcBall.dx, port.root.mcBall.dy];
  };
  // 40-30 to you is its break point. A high random number lands on the far side of its aim.
  const [nervous, calm] = [landed([3, 2]), landed([0, 0])];
  assert.ok(nervous[0] > calm[0] && nervous[1] > calm[1], `${nervous} against ${calm}`);
  assert.deepEqual(landed([2, 3]), landed([0, 0]));
});

test('Stamina 5 starts to slow after the fifth shot', () => {
  const at = (rally) => stride(athlete({ stamina: 5 }), { modern: true }, rally);
  assert.equal(at(5), at(0));
  assert.ok(at(6) < at(0));
});

function com_shot(com, { ball, setup, you } = {}) {
  const port = situation({ rally_cnt: 2, ...setup }, { you, com, random: () => 0.5 });
  Object.assign(port.root.mcPlayer1, { stat: 3, cnt: 2, stroke_type: FORE, hit_x1: -60, hit_x2: 10, hit_y1: -80, hit_y2: 120, vx: 0, vy: -340 });
  Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 1, lift: 1, vx: -20, vy: -320, vh: 40, ax: 0, ay: 0, up: 0, down: 0, ...ball });
  const before = port.root.rally_cnt;
  port.step();
  return { port, hit: port.root.rally_cnt > before, speed: speed(port.root.mcBall) };
}

test("the computer's shot bounces with its own spin and trait", () => {
  const up = (com, you) => {
    const { port } = com_shot(com, { you });
    Object.assign(port.root.mcBall, { vh: 0.1, up: 0, down: 5 });
    port.step();
    return port.root.mcBall.up;
  };
  assert.ok(up(athlete({ spin: 10 }), athlete({ spin: 1 })) > up(athlete({ spin: 1 }), athlete({ spin: 10 })));
  assert.ok(up(like('SWIATEK')) > up(athlete()) * 1.1);
});

test('the computer reaches further with Net and trait, and hits its volleys harder', () => {
  const at = (com, bound) => com_shot(com, { ball: { vx: -67, bound } }).hit;
  assert.deepEqual([at(athlete(), 0), at(athlete({ net: 10 }), 0), at(athlete({ net: 10 }), 1), at(like('VENUS'), 1)], [false, true, false, true]);
  const volley = (net) => com_shot(athlete({ net }), { ball: { bound: 0 } }).speed;
  assert.ok(volley(10) > volley(1));
});

test('the computer starts its swing for any ball it can reach, volley or bounced', () => {
  const swings = (com, ball) => {
    const port = situation({ rally_cnt: 2 }, { com });
    const mc = port.root.mcPlayer1;
    Object.assign(mc, { stat: 1, wm: 1, vx: 0 });
    Object.assign(port.root.mcBall, { moving: 0, side: 0, bound: 0, vx: 66, vy: mc.vy - 1, vh: 40, ax: 0, ay: 0, up: 0, down: 0, ...ball });
    port.step();
    return mc.stat === 3;
  };
  const net = athlete({ net: 10 });
  assert.deepEqual([swings(athlete()), swings(net), swings(like('VENUS'))], [false, true, true]);
  assert.equal(swings(net, { bound: 1, lift: 1 }), false); // net reach is for volleys
  assert.equal(swings(like('VENUS'), { bound: 1, lift: 1 }), true);
  assert.equal(swings(net, { vh: 5, down: 4 }), false); // it bounces before the racket meets it
});

test('the computer tires too', () => {
  const step = (rally_cnt) => {
    const port = situation({ rally_cnt }, { modern: true, com: athlete({ stamina: 1 }) });
    const mc = port.root.mcPlayer1;
    Object.assign(mc, { stat: 1, wm: 2, vx: 100, dest_x: -100, dest_y: mc.vy });
    port.step();
    return 100 - mc.vx;
  };
  assert.ok(step(20) < step(0));
});

// A ball about to bounce for the second time, so that whoever hit it wins the point.
function let_bounce(port, ball) {
  Object.assign(port.root, { play_result: 0 });
  Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 1, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5, ...ball });
  port.step();
}
const row = (mcStats, key) => [mcStats[`${key}0`], mcStats[`${key}1`]];

test('the table after a game counts aces, winners and double faults for both players', () => {
  const port = situation({});
  const { root } = port;
  const { mcStats } = root;
  assert.equal(mcStats._visible, false);
  Object.assign(root, { rally_cnt: 1 }); // your serve, untouched
  let_bounce(port);
  Object.assign(root, { rally_cnt: 4 }); // your shot, untouched
  let_bounce(port);
  Object.assign(root, { rally_cnt: 2 }); // the computer's return, untouched: not an ace
  let_bounce(port, { side: 1, vy: 300 });
  Object.assign(root, { rally_cnt: 1 }); // the computer's serve, untouched
  let_bounce(port, { side: 1, vy: 300 });
  Object.assign(root, { server: 1, receiver: 0, fault_cnt: 1, rally_cnt: 1, play_result: 0, point: [0, 0] });
  Object.assign(root.mcBall, { moving: 1, side: 1, bound: 0, vx: 0, vy: 300, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
  port.step(); // the computer's double faults
  Object.assign(root, { fault_cnt: 1, play_result: 0 });
  Object.assign(root.mcBall, { moving: 1, side: 1, bound: 0, vx: 0, vy: 300, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
  port.step();
  Object.assign(root, { server: 0, receiver: 1, fault_cnt: 1, rally_cnt: 1, play_result: 0, point: [3, 0] });
  Object.assign(root.mcBall, { moving: 1, side: 0, bound: 0, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
  port.step(); // your double fault
  assert.equal(root.mcMes.mes_txt, 'DOUBLE FAULT');
  run(port, 30);
  assert.equal(mcStats._visible, false); // no game yet
  Object.assign(root, { rally_cnt: 3, point: [3, 0] });
  let_bounce(port);
  assert.equal(root.mcMes.mes_txt, 'Game won by YOU');
  assert.equal(mcStats._visible, true);
  assert.deepEqual([row(mcStats, 'name'), row(mcStats, 'aces'), row(mcStats, 'winners'), row(mcStats, 'faults'), row(mcStats, 'fastest')],
    [['YOU', 'COM'], [1, 1], [2, 1], [1, 2], ['-', '-']]);
  pressSpace(port);
  assert.equal(mcStats._visible, false); // the next game has begun
});

test('a single fault is not a double fault, and a returned serve is not an ace', () => {
  const port = situation({ rally_cnt: 1, point: [3, 0] });
  Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 0, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
  port.step(); // lands long of the service box
  assert.equal(port.root.mcMes.mes_txt, 'FAULT');
  run(port, 30);
  Object.assign(port.root, { rally_cnt: 3, point: [3, 0] });
  let_bounce(port);
  const { mcStats } = port.root;
  assert.deepEqual([row(mcStats, 'aces'), row(mcStats, 'faults')], [[0, 0], [0, 0]]);
});

test('the table stays on the screen at the end of the match, won or lost', () => {
  for (const winner of [0, 1]) {
    const port = situation({ gpoint: winner ? [0, 2] : [2, 0], point: winner ? [0, 3] : [3, 0], play_winner: winner });
    port.root.start_score();
    pressSpace(port);
    run(port, 40);
    assert.equal(port.root.match_winner, winner);
    assert.equal(port.root.mcStats._visible, true);
  }
});

test('a serve shows its speed: Serve 1 about 130 km/h, Serve 10 about 220, and traits show', () => {
  const shown = (you) => {
    const { port } = rally_shot(you, serve([0, 0]));
    return port.root.serve_txt;
  };
  const slow = shown(athlete({ serve: 1 }));
  assert.ok(slow > 80 && slow < 150, `${slow}`);
  assert.equal(shown(athlete({ serve: 10 })), 220);
  assert.ok(shown(like('OSAKA')) > shown(athlete()));
  // A rally shot leaves the last serve's speed alone.
  assert.equal(rally_shot(athlete()).port.root.serve_txt, '');
});

test('a slower serve keeps the fastest one, the computer has its own, and a serve after the fault shows nothing', () => {
  const serve_again = (port, setup) => {
    Object.assign(port.root, { rally_cnt: 0, play_result: 0, ...setup });
    Object.assign(port.root.mcPlayer0, { stat: 3, cnt: 2, stroke_type: SMASH, serve: 40, hit_x1: -10, hit_x2: 60, hit_y1: -120, hit_y2: 80, vx: 0, vy: 340 });
    Object.assign(port.root.mcBall, { moving: 1, side: 1, bound: 0, vx: 20, vy: 320, vh: 90, ax: 0, ay: 0, up: 0, down: 0 });
    port.step();
    assert.equal(port.root.rally_cnt, 1);
  };
  const fastest = (port) => {
    Object.assign(port.root, { point: [3, 0], play_winner: 0 });
    port.root.start_score();
    return row(port.root.mcStats, 'fastest');
  };
  const { port } = rally_shot(athlete({ serve: 10 }), serve([0, 0]));
  serve_again(port);
  assert.notEqual(port.root.serve_txt, 220);
  assert.deepEqual(fastest(port), [220, '-']);

  const com = com_shot(athlete(), { setup: { rally_cnt: 0, server: 1, receiver: 0 }, ball: { bound: 0 } });
  assert.deepEqual(fastest(com.port), ['-', com.port.root.serve_txt]);

  const late = situation({});
  serve_again(late, { play_result: 1 });
  assert.equal(late.root.serve_txt, '');
  assert.deepEqual(fastest(late), ['-', '-']);
});

test('the rally counter counts shots, and the table keeps the fastest serve and the longest rally', () => {
  const { port } = rally_shot(athlete({ serve: 10 }), serve([0, 0]));
  const { root } = port;
  assert.equal(root.rally_txt, 1);
  strike(port);
  Object.assign(root, { rally_cnt: 6 });
  strike(port);
  Object.assign(root, { rally_cnt: 6, play_result: 0 });
  Object.assign(root.mcPlayer0, { stat: 3, cnt: 2 });
  Object.assign(root.mcBall, { moving: 1, side: 1, bound: 0, vx: 20, vy: 320, vh: 40, ax: 0, ay: 0, up: 0, down: 0 });
  port.step();
  assert.equal(root.rally_txt, 7);
  // A shot after the point is decided does not count.
  Object.assign(root, { play_result: 2, rally_cnt: 30 });
  Object.assign(root.mcPlayer0, { stat: 3, cnt: 2 });
  Object.assign(root.mcBall, { moving: 1, side: 1, bound: 0, vx: 20, vy: 320, vh: 40, ax: 0, ay: 0, up: 0, down: 0 });
  port.step();
  assert.equal(root.rally_cnt, 31);
  assert.equal(root.rally_txt, 7);
  strike(port); // a shorter rally
  assert.equal(root.rally_txt, 3);
  Object.assign(root, { point: [3, 0], play_winner: 0 });
  root.start_score();
  assert.equal(root.mcStats.longest, 7);
  assert.deepEqual(row(root.mcStats, 'fastest'), [220, '-']);
  pressSpace(port);
  assert.equal(root.rally_txt, '');
});

test('the waits after a point are as they were: the next serve comes by itself, a game waits for Space', () => {
  const port = situation({ point: [1, 0], play_winner: 0, rally_cnt: 3 });
  const until_inplay = () => {
    let steps = 0;
    while (port.root.mcMes._currentframe !== 2 && steps < 100) { port.step(); steps++; }
    return steps;
  };
  port.root.start_score();
  assert.equal(until_inplay(), 30);
  Object.assign(port.root, { point: [3, 0], play_winner: 0 });
  port.root.start_score();
  assert.equal(until_inplay(), 100);
});

test('the effects follow the ball and stay away when switched off', () => {
  for (const on of [true, false]) {
    const port = situation({ rally_cnt: 2 });
    const { mcBall, mcDust, mcTrail, _movie } = port.root;
    _movie.settings.effects = on;
    mcBall._visible = true;
    Object.assign(mcBall, { moving: 1, side: 1, bound: 0, vx: 0, vy: -200, vh: 30, ax: 0, ay: 20, up: 0, down: 0 });
    run(port, 3);
    assert.equal(mcTrail.mcDot0._visible, on);
    while (!mcBall.bound) port.step();
    assert.equal(mcDust._currentframe > 1, on);
    run(port, 12);
    assert.equal(mcDust._currentframe, 1);
  }
});

test('after a game the last point is shown again, then the charts, and Space goes on at any moment', () => {
  for (const wait of [5, 40, 400]) {
    const port = situation({}, { modern: true });
    const { root } = port;
    port.key(SPACE, true);
    run(port, 20);
    port.key(SPACE, false);
    run(port, 25);
    assert.ok(root.rally_cnt >= 1);
    Object.assign(root, { gpoint: [1, 0], point: [3, 0], play_winner: 0, play_result: 3 });
    root.start_score();
    const seen = new Set();
    for (let i = 0; i < wait; i++) {
      port.step();
      seen.add(root.mcPlayer0._visible);
    }
    if (wait > 25) assert.ok(seen.has(false), 'the TV camera draws the players');
    if (wait === 40) assert.equal(root.mcPlayer0._visible, false);
    if (wait === 400) assert.equal(root.mcPlayer0._currentframe, game.sprites[253].labels.win);
    assert.deepEqual([root.gpoint, root.point], [[2, 0], [4, 0]]);
    pressSpace(port);
    // The next game starts as if nothing had been shown.
    assert.ok(root.mcPlayer0._visible && root.mcPlayer1._visible);
    assert.deepEqual([root.server, root.rally_cnt, root.mcPlayer1.stat, root.mcPlayer0.stat], [1, 0, PS_SERVE, 1]);
    assert.deepEqual([root.mcPlayer0.vy, root.mcPlayer0._y, root.mcPlayer1.vy], [380, 490, -380]);
    run(port, 60);
    assert.ok(root.rally_cnt >= 1, 'the computer serves');
  }
});

// A rally of the computer's and yours, and then the point that wins the game.
const game_won = (games) => {
  const port = situation({}, { modern: true });
  port.key(SPACE, true);
  run(port, 20);
  port.key(SPACE, false);
  run(port, 25);
  Object.assign(port.root, { gpoint: games, point: [3, 0], play_winner: 0, play_result: 3 });
  port.root.start_score();
  return port;
};
// How many steps the replay starts after the point, and how many it takes.
const replay_of = (games) => {
  const port = game_won(games), { mcPlayer0 } = port.root;
  let from = 0, length = 0;
  while (mcPlayer0._visible) { port.step(); from++; }
  while (!mcPlayer0._visible) { port.step(); length++; }
  return { from, length };
};

test('Space during any angle of a replay starts the next game', () => {
  const { from, length } = replay_of([1, 0]);
  for (let part = 0; part < 1; part += 0.1) {
    const port = game_won([1, 0]), { root } = port;
    run(port, from + Math.floor(part * length));
    assert.equal(root.mcPlayer0._visible, false);
    pressSpace(port);
    assert.deepEqual([root.server, root.mcPlayer0._visible, root.mcPlayer1._visible], [1, true, true], `at ${part}`);
  }
});

test('Space during any angle of the match point replay shows the end of the match', () => {
  const { from, length } = replay_of([2, 0]);
  for (let part = 0; part < 1; part += 0.1) {
    const port = game_won([2, 0]), { root } = port;
    run(port, from + Math.floor(part * length));
    assert.equal(root.mcPlayer0._visible, false);
    pressSpace(port);
    assert.deepEqual([root.match_winner, root.mcPlayer0._visible, root.mcPlayer1._visible], [0, true, true], `at ${part}`);
  }
});

// The loudness of the crowd's murmur at a score.
const murmur = (score) => {
  const port = situation({}, { modern: true });
  port.step();
  Object.assign(port.root, score);
  run(port, 2);
  return port.crowd.findLast(([kind]) => kind === 'level')[1];
};

test('the crowd is quieter at match point than at an ordinary point', () => {
  assert.ok(murmur({ gpoint: [2, 0], point: [3, 0] }) < murmur({ gpoint: [0, 0], point: [0, 0] }));
  assert.ok(murmur({ gpoint: [0, 2], point: [0, 3] }) < murmur({ gpoint: [0, 0], point: [0, 0] }));
});

test('the crowd is loud again once the match point is decided', () => {
  assert.ok(murmur({ gpoint: [2, 0], point: [3, 0], play_result: 3 }) > 5 * murmur({ gpoint: [2, 0], point: [3, 0] }));
});

test('deuce in what may be the last game keeps the crowd as it is', () => {
  assert.equal(murmur({ gpoint: [2, 0], point: [3, 3] }), murmur({ gpoint: [0, 0], point: [0, 0] }));
});

const written = ({ root }) => {
  const texts = new Set();
  root.mcOver.paint(new Proxy({}, { get: (_, name) => (...args) => { if (name === 'fillText') texts.add(args[0]); return { addColorStop() {} }; }, set: () => true }), [1, 0, 0, 1, 0, 0]);
  return [...texts].join();
};

test('it says why a point ended: by how much a ball was out, or what was wrong with your swing', () => {
  const out = (ball, setup) => {
    const port = situation({ rally_cnt: 3, ...setup }, { modern: true });
    Object.assign(port.root.mcBall, { moving: 1, side: 0, bound: 0, vx: 0, vy: -300, vh: 0, ax: 0, ay: 0, up: 0, down: 5, ...ball });
    port.step();
    return written(port);
  };
  assert.equal(out({ vy: -370 }), 'LONG 33 CM');
  assert.equal(out({ vx: 190 }), 'WIDE 23 CM');
  assert.equal(out({ vx: 280, vy: -365 }), 'WIDE 2.3 M');
  assert.equal(out({ vy: 40 }), 'NET');
  assert.equal(out({ vy: 370, side: 1 }), 'LONG 33 CM');
  assert.equal(out({}), '');
  assert.equal(out({ vy: -380 }, { rally_cnt: 0 }), '', 'a toss that nobody hit');
  assert.equal(out({ vx: 0, vy: -230 }, { rally_cnt: 1, serve_pos: 1 }), 'LONG 99 CM');

  const swing = (vy, vx = 20, vh = 40) => {
    const port = situation({ rally_cnt: 4 }, { modern: true });
    Object.assign(port.root.mcPlayer0, { stat: 3, cnt: 2, stroke_type: 1, hit_x1: -10, hit_x2: 60, hit_y1: -120, hit_y2: 80, vx: 0, vy: 340 });
    Object.assign(port.root.mcBall, { moving: 1, side: 1, bound: 1, vx, vy, vh, ax: 0, ay: 0, up: 0, down: 0 });
    port.step();
    Object.assign(port.root.mcBall, { vh: 0, up: 0, down: 5 });
    port.step();
    return written(port);
  };
  assert.deepEqual([swing(100), swing(440), swing(320, 150), swing(320, 20, 200)], ['TOO EARLY', 'TOO LATE', 'TOO FAR', 'TOO HIGH']);
});

test('the computer sees a ball fly just as it does, with spin, wind and both bounces', () => {
  for (const surface of ['hard', 'clay', 'grass']) for (const [spin, weather] of [[6, null], [10, { kind: 'windy', kmh: 40, angle: 1 }], [2, { kind: 'windy', kmh: 30, angle: 4 }]]) {
    const court = COURTS[surface];
    const port = situation({ rally_cnt: 2 }, { court, weather, modern: true });
    const { mcBall } = port.root;
    Object.assign(mcBall, { moving: 1, side: 1, bound: 0, spin, kick: 1.1, vx: -40, vy: -300, vh: 40, ax: 1.5, ay: 14, up: 12, down: 0 });
    const path = flight(mcBall, in_weather(court, weather));
    assert.equal(path.at(-1).bound, 2);
    path.slice(1).forEach((seen, i) => {
      port.step();
      for (const key of ['vx', 'vy', 'vh', 'bound']) assert.ok(Math.abs(seen[key] - mcBall[key]) < 1e-9, `${surface}, spin ${spin}, step ${i + 1}, ${key}`);
    });
  }
});

test('effects are drawing only: a match plays the same with them on and off', () => {
  let saves = 0;
  const [on, off] = [true, false].map((effects) => {
    let drawn = 0;
    const own = seeded(7), bot = seeded(9);
    const [near, far] = [ROSTER[1], ROSTER[6]].map((player) => ({ ...player, skills: player.sets[1] }));
    const port = portedMatch({ pname: ['A', 'B'], players: [near, far], court: COURTS.clay, modern: true, random: () => { drawn++; return own(); }, settings: { effects, opponent: 'hard' } });
    const act = createBot(port.root, COURTS.clay, bot, port.key, 8);
    return Array.from({ length: 2500 }, () => {
      act();
      port.step();
      for (const mc of [port.root.mcPlayer0, port.root.mcPlayer1]) if (mc.stat === PS_STROKE && mc.cnt === 5 && mc.motion?.met && how_far(mc.motion) === 1) saves++;
      return [drawn, port.root.score_txt, ...Object.values(pick(port.root.mcBall, 'vx vy vh')), ...Object.values(pick(port.root.mcPlayer0, 'vx vy stat')), ...Object.values(pick(port.root.mcPlayer1, 'vx vy stat'))].join();
    });
  });
  assert.ok(on.at(-1).split(',')[0] > 100);
  assert.ok(saves > 0, 'a player dived or slid for a ball');
  assert.deepEqual(on, off);
});

test('a winner who celebrates keeps the size of their place on the court', () => {
  for (const [near, vy] of [[0, 380], [1, -380]]) {
    const port = situation({}, { modern: true });
    const mc = port.root[`mcPlayer${near}`];
    Object.assign(mc, { stat: 7, vy, look: { cheer: 'jump' } });
    mc.gotoAndStop('win');
    run(port, 3);
    assert.ok(!('weary' in mc.act)); // celebrating
    assert.ok(Math.abs(Math.abs(mc._m[3]) - 0.6 * (1 + vy / 3600)) < 1e-6, String(mc._m[3]));
  }
});

test('rain and ice slow the players, and heat tires them', () => {
  const ran = (kind, rally_cnt = 0) => {
    const port = situation({ rally_cnt }, { modern: true, weather: { kind, kmh: 0, angle: 0 } });
    const { mcPlayer0 } = port.root;
    Object.assign(mcPlayer0, { stat: 1, vx: 0 });
    port.key(RIGHT, true);
    port.step();
    return mcPlayer0.vx;
  };
  assert.ok(ran('rain') < ran('sunny') && ran('icy') < ran('sunny'), `${ran('rain')} ${ran('sunny')}`);
  assert.equal(ran('hot'), ran('sunny'));
  assert.ok(ran('hot', 8) < ran('sunny', 8));
});

test('the computer lets a long ball go, and plays one that is in', () => {
  const swings = (vx) => {
    const port = situation({ rally_cnt: 3 }, { modern: true });
    const { mcBall, mcPlayer1 } = port.root;
    Object.assign(mcPlayer1, { stat: 6, cnt: 0, vx: 0, vy: -380 });
    // your shot from the baseline
    Object.assign(mcBall, { moving: 1, side: 0, bound: 0, spin: 6, kick: 1, vx: 0, vy: 360, vh: 40, ax: 0, ay: vx, up: 14, down: 0, _visible: true, dx: 0, dy: -300 });
    let hit = false;
    for (let i = 0; i < 80 && !port.root.play_result; i++) { port.step(); hit ||= mcPlayer1.stat === 3; }
    return [hit, port.root.play_result, port.root.play_winner];
  };
  assert.deepEqual([swings(-15)[0], swings(-20)], [true, [false, 2, 1]]);
});

test('the report does not mix up your numbers and the computer\'s', () => {
  const port = situation({}, { modern: true });
  const { root } = port;
  let told;
  root._parent.show_news = (it) => { told = it; };
  Object.assign(root, { rally_cnt: 1 });
  Object.assign(root.mcBall, { moving: 1, side: 0, bound: 1, vx: 0, vy: -200, vh: 0, ax: 0, ay: 0, up: 0, down: 5 });
  port.step(); // your ace
  Object.assign(root, { gpoint: [0, 1], point: [0, 3], play_winner: 1 });
  root.start_score();
  Object.assign(root, { gpoint: [3, 2], match_winner: 0 });
  root.after_match();
  assert.deepEqual([told.won, told.you.aces, told.them.aces, told.was_behind], [true, 1, 0, true]);
});


test('the computer plays its drop shots softly', () => {
  const random = seeded(6);
  const { movie: { root }, step } = bot_match(game, screens, { players: [ROSTER[1], ROSTER[6]].map((player) => ({ ...player, skills: player.sets[1] })), court: COURTS.clay, random, slowness: 8, options: { random, settings: { opponent: 'normal' } } });
  let soft = 0, shot = 0;
  for (let i = 0; i < 6000; i++) {
    step();
    if (root.rally_cnt !== shot && root.mcBall.side === 1 && root.rally_cnt > 1 && Math.hypot(root.mcBall.ax, root.mcBall.ay) < 15) soft++;
    shot = root.rally_cnt;
  }
  assert.ok(soft > 5, `${soft}`);
});

test('the score board counts points as in tennis, the server first', () => {
  assert.deepEqual([[0, 0], [1, 3], [3, 3], [4, 4], [4, 3], [5, 6], [4, 1]].map((points) => points_text(...points)),
    ['0 - 0', '15 - 40', '40 - 40', 'DEUCE', 'AD - 40', '40 - AD', '40 - 15']);
});

test('the top row shows the games won, on the side of the player who won them', () => {
  const port = situation({ gpoint: [2, 1], score_txt: 'x' }, { modern: true });
  port.step();
  const drawn = [];
  const ctx = new Proxy({}, { get: (_, key) => key in _ ? _[key] : key === 'measureText' ? () => ({ width: 50 }) : key === 'fillText' ? (text) => drawn.push(text) : () => ({ addColorStop() {} }), set: (it, key, value) => { it[key] = value; return true; } });
  port.root.mcScore.paint(ctx, [1, 0, 0, 1, 0, 0], 1);
  const { server, receiver, pname } = port.root;
  const text = drawn.join(' ');
  assert.ok(text.includes([pname[server], [2, 1][server]].join(' ').toUpperCase()) && text.includes([[2, 1][receiver], pname[receiver]].join(' ').toUpperCase()), text);
});
