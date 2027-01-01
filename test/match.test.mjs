import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { until } from "./helpers.mjs";
import { bot_match, create_bot } from "../src/match/bot.js";
import { create_app } from "../src/app.js";
import { COURTS } from "../src/courts.js";
import { LEFT, RIGHT, SPACE, UP } from "../src/keys.js";
import { MATCH, match_scripts } from "../src/match/match.js";
import { BACK, flight, FORE, SMASH } from "../src/match/physics.js";
import { PS_SERVE, PS_STROKE, PS_WAIT } from "../src/match/states.js";
import { Movie } from "../src/movie.js";
import { ROSTER } from "../src/players.js";
import { points_text } from "../src/score.js";
import { seeded } from "../src/util.js";
import { in_weather } from "../src/match/weather.js";
import { BREATH_MAN, BREATH_WOMAN, GASP, SQUEAK } from "../src/sound/ids.js";

const game = JSON.parse(
  readFileSync(new URL("../assets/game.json", import.meta.url)),
);
const SOUND_NAMES = {
  1: "app2.wav",
  2: "app.wav",
  3: "Hit.wav",
  4: "Bound.wav",
  serve: "Hit.wav",
};

function new_match({
  pname = ["YOU", "COM"],
  players,
  court = COURTS.hard,
  random,
  settings,
  weather,
  opponent = "normal",
}) {
  const log = [],
    sounds = [],
    volumes = [],
    murmurs = [],
    reports = [];
  const fixture = {
    players: players.map((player, i) => ({ ...player, name: pname[i] })),
    court,
    weather,
    opponent,
    on_end(report) {
      const { won, names, score } = report;

      reports.push(report);
      log.push(
        won
          ? `won ${names[0]} ${score[0]} - ${score[1]} ${names[1]}`
          : "goto title",
      );
    },
  };
  const app = create_app({
    random,
    on_murmur: (level) => murmurs.push(level),
    on_sound: (id, { volume }) => {
      sounds.push(id);
      if (!SOUND_NAMES[id]) return;
      log.push(SOUND_NAMES[id]);
      volumes.push(volume);
    },
  });

  Object.assign(app.settings, { tips: false }, settings);
  const movie = new Movie(game, MATCH, {
    scripts: match_scripts(() => fixture),
    app,
  });

  return {
    root: movie.root,
    log,
    sounds,
    volumes,
    murmurs,
    reports,
    step: () => movie.step(),
    key: (code, down) => (down ? movie.key_down(code) : movie.key_up(code)),
  };
}

function athlete({
  serve = 6,
  speed = 6,
  net = 6,
  control = 6,
  spin = 6,
  stamina = 6,
} = {}) {
  return { skills: [6, 6, serve, speed, net, control, spin, stamina] };
}

const pick = (from, keys) =>
  Object.fromEntries(keys.split(" ").map((k) => [k, from[k]]));

function situation(
  setup,
  { you = athlete(), com = athlete(), ...options } = {},
) {
  const port = new_match({
    players: [you, com],
    random: seeded(7),
    ...options,
  });

  Object.assign(port.root, setup);

  return port;
}

const run = (port, n) => {
  for (let i = 0; i < n; i++) port.step();
};

const press_space = (port) => {
  port.step();
  port.key(SPACE, true);
  port.key(SPACE, false);
  run(port, 13);
};

// Starts the replay of a game's last point, skips it once that is allowed, and goes on from the charts.
const press_past_replay = (port) => {
  press_space(port);
  run(port, 10);
  press_space(port);
  press_space(port);
};

test("the crowd gasps at a near miss, not at a wild one, and falls silent when the match is left", () => {
  const heard = (vx) => {
    const port = situation({ rally_cnt: 4 });

    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound: 0,
      vx,
      vy: -100,
      vh: 1,
      ax: 0,
      ay: -5,
      up: 0,
      down: 3,
    });
    port.step();
    assert.equal(port.root.play_result, 2);

    return port;
  };

  assert.ok(heard(190).sounds.includes(GASP));
  assert.ok(!heard(260).sounds.includes(GASP));
  const port = heard(190);

  port.root._remove();
  assert.equal(port.murmurs.at(-1), 0);
});

test("at 2-2 in games the next game makes it 3-2 and the match goes on", () => {
  const port = situation({ gpoint: [2, 2], point: [3, 0], play_winner: 0 });

  port.root.start_score();
  assert.equal(port.root.mcMes.mes_txt, "Game won by YOU");
  press_space(port);
  assert.deepEqual(port.root.gpoint, [3, 2]);
  assert.equal(port.root.mcMes._currentframe, 2);
  assert.deepEqual(port.root.point, [0, 0]);
});

test("at 2-1 in games the next game wins the match 3-1", () => {
  const port = situation({ gpoint: [2, 1], point: [3, 0], play_winner: 0 });

  port.root.start_score();
  press_space(port);
  assert.deepEqual(port.root.gpoint, [3, 1]);
  assert.equal(port.root.match_winner, 0);
  assert.equal(port.root.mcMes._currentframe, 25);
  press_space(port);
  assert.deepEqual(port.log, ["app2.wav", "won YOU 3 - 1 COM"]);
});

test("a second fault shows DOUBLE FAULT and gives the receiver the point", () => {
  const port = situation({ fault_cnt: 1, rally_cnt: 1 });

  Object.assign(port.root.mcBall, {
    moving: 1,
    vx: 0,
    vy: -300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
    bound: 0,
  });
  port.step();
  assert.equal(port.root.mcMes.mes_txt, "DOUBLE FAULT");
  run(port, 30);
  assert.deepEqual(port.root.point, [0, 1]);
});

test("hitting the serve before it bounces gives the server the point", () => {
  const port = situation({ server: 1, receiver: 0, rally_cnt: 1 });

  Object.assign(port.root.mcPlayer0, {
    ...mid_swing(0, 1),
    vx: 0,
    vy: 380,
  });
  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 10,
    vy: 370,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
  });
  port.step();
  assert.deepEqual(port.root.point, [0, 1]);
});

test("deuce: a point gives the advantage, losing the next returns to deuce", () => {
  const { root } = situation({ point: [3, 3], play_winner: 0 });

  root.start_score();
  assert.equal(root.mcMes.mes_txt, "Advantage YOU");
  root.play_winner = 1;
  root.start_score();
  assert.equal(root.mcMes.mes_txt, "DEUCE");
});

// A player one step before the racket meets the ball: 0 is you and 1 the computer.
function mid_swing(pn, stroke_type) {
  const [hit_x1, hit_x2] = pn
    ? stroke_type === SMASH
      ? [-50, 30]
      : [-60, 10]
    : [-10, 60];
  const [hit_y1, hit_y2] = pn ? [-80, 120] : [-120, 80];

  return { stat: 3, cnt: 2, stroke_type, hit_x1, hit_x2, hit_y1, hit_y2 };
}

function strike(port, ball = {}) {
  Object.assign(port.root, { rally_cnt: 2, play_result: 0 });
  Object.assign(port.root.mcPlayer0, {
    ...mid_swing(0, 1),
    vx: 0,
    vy: 340,
  });
  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 20,
    vy: 320,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
    ...ball,
  });
  port.step();

  return port.root.mcBall;
}

const speed = (ball) => Math.hypot(ball.ax, ball.ay);

function bounce(court, ball = {}) {
  const { root, step } = situation({ rally_cnt: 2 }, { court });

  Object.assign(root.mcBall, {
    moving: 1,
    side: 0,
    bound: 0,
    spin: 6,
    vx: 0,
    vy: -200,
    vh: 1,
    ax: 3,
    ay: -6,
    up: 0,
    down: 5,
    ...ball,
  });
  step();

  return pick(root.mcBall, "up ax ay");
}

test("clay bounces slower and higher than hard, grass faster and lower, and only the first time", () => {
  assert.deepEqual(bounce(COURTS.hard), { up: 10 / 3, ax: 9 / 5, ay: -18 / 5 });
  assert.deepEqual(bounce(COURTS.clay), { up: 3.7, ax: 1.5, ay: -3 });
  assert.deepEqual(bounce(COURTS.grass), { up: 2.9, ax: 2.1, ay: -4.2 });
  assert.deepEqual(bounce(COURTS.night), bounce(COURTS.hard));
  assert.deepEqual(bounce(COURTS.clay, { bound: 1 }), bounce(COURTS.hard));
});

test("a shot with Spin 10 bounces higher and jumps further than with Spin 1", () => {
  const after = (spin) => {
    const port = situation({}, { you: athlete({ spin }) });
    const ball = strike(port);

    assert.equal(port.root.rally_cnt, 3);
    Object.assign(ball, { vh: 0.1, up: 0, down: 5, ax: 3, ay: -6 });
    port.step();

    return pick(ball, "up ay");
  };

  assert.ok(after(10).up > after(1).up);
  assert.ok(after(10).ay < after(1).ay);
});

test("a high clay bounce is not a free smash", () => {
  const stroke = (court, vh) => {
    const port = situation({ rally_cnt: 2 }, { court });
    const { mcBall, mcPlayer0 } = port.root;

    Object.assign(mcBall, {
      moving: 1,
      side: 1,
      bound: 0,
      spin: 6,
      vx: 0,
      vy: 300,
      vh: 1,
      ax: 0,
      ay: 0,
      up: 0,
      down: 5,
    });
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

test("Control 10 lands closer to the aim than Control 1, which can miss the court from a corner aim", () => {
  const shots = (control) => {
    const port = situation({}, { you: athlete({ control }) });

    port.key(LEFT, true);
    port.key(UP, true);
    let miss = 0,
      out = 0;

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

test("Net 10 reaches a volley that Net 1 misses, and hits volleys harder", () => {
  const volley = (net, ball) => {
    const port = situation({}, { you: athlete({ net }) });
    const hit = strike(port, ball);

    return { reached: port.root.rally_cnt === 3, speed: speed(hit) };
  };

  assert.equal(volley(10, { vx: 70 }).reached, true);
  assert.equal(volley(1, { vx: 70 }).reached, false);
  assert.equal(volley(10, { vx: 70, bound: 1, lift: 1 }).reached, false); // only before the bounce
  assert.ok(volley(10).speed > volley(1).speed);
  assert.equal(
    volley(10, { bound: 1, lift: 1 }).speed,
    volley(1, { bound: 1, lift: 1 }).speed,
  );
});

function stride(you, rally_cnt = 0) {
  const port = situation({ rally_cnt }, { you });
  const me = port.root.mcPlayer0;

  me.stat = 1;
  const from = me.vx;

  port.key(LEFT, true);
  port.step();

  return from - me.vx;
}

test("after 20 shots Stamina 1 has slowed more than Stamina 10", () => {
  const tired = (stamina, rally) => stride(athlete({ stamina }), rally);
  const fresh = tired(6, 0);

  assert.ok(tired(1, 20) < tired(10, 20));
  assert.ok(tired(10, 20) < fresh);
  assert.ok(Math.abs(tired(1, 100) - fresh * 0.7) < 1e-9);
});

test("letting go of an arrow stops at once on every court", () => {
  for (const court of Object.values(COURTS)) {
    const port = situation({ rally_cnt: 2 }, { court });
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

const roster = (name) => {
  const player = ROSTER.find((p) => p.name === name);

  return { ...player, skills: player.sets[COURTS.hard.surface] };
};

// A neutral athlete with one player's trait and hand, so nothing else differs.
const like = (name) => ({
  ...athlete(),
  trait: roster(name).trait,
  left: roster(name).left,
});

test("a left-hander plays a forehand on the left and a backhand on the right, as you and as the computer", () => {
  const swing = (pn, player, x) => {
    const port = situation(
      { rally_cnt: 2 },
      pn ? { com: player } : { you: player },
    );
    const mc = port.root[`mcPlayer${pn}`];

    Object.assign(mc, { stat: 1, wm: 1, vx: 0 });
    Object.assign(port.root.mcBall, {
      moving: 0,
      vx: x,
      vy: mc.vy - 1,
      vh: 30,
      ax: 0,
      ay: 0,
    });
    if (!pn) port.key(SPACE, true);
    port.step();

    return {
      stroke: mc.stroke_type,
      zone: [mc.hit_x1, mc.hit_x2],
      mirrored: mc._m[0] < 0,
    };
  };

  const nadal = like("NADAL");

  // The computer faces you, so its right hand is on your left.
  assert.deepEqual(swing(0, athlete(), -30), {
    stroke: BACK,
    zone: [-60, 10],
    mirrored: false,
  });
  assert.deepEqual(swing(0, nadal, -30), {
    stroke: FORE,
    zone: [-60, 10],
    mirrored: true,
  });
  assert.deepEqual(swing(0, nadal, 30), {
    stroke: BACK,
    zone: [-10, 60],
    mirrored: true,
  });
  assert.deepEqual(swing(1, athlete(), -30), {
    stroke: FORE,
    zone: [-60, 10],
    mirrored: false,
  });
  assert.deepEqual(swing(1, nadal, -30), {
    stroke: BACK,
    zone: [-60, 10],
    mirrored: true,
  });
  assert.deepEqual(swing(1, nadal, 30), {
    stroke: FORE,
    zone: [-10, 60],
    mirrored: true,
  });
});

test("a left-hander tosses from the other side and swaps the running poses", () => {
  const { left } = like("NADAL");

  const toss = (pn, player) => {
    const port = situation(
      { server: pn, receiver: 1 - pn },
      pn ? { com: player } : { you: player },
    );
    const mc = port.root[`mcPlayer${pn}`];

    Object.assign(mc, { stat: 5, cnt: 6, vx: 100 });
    port.step();

    return port.root.mcBall.vx - mc.vx;
  };

  assert.equal(left, true);
  assert.deepEqual([toss(0, athlete()), toss(0, like("NADAL"))], [10, -10]);
  assert.deepEqual([toss(1, athlete()), toss(1, like("NADAL"))], [-10, 10]);

  const pose = (pn, player) => {
    const port = situation(
      { rally_cnt: 2 },
      pn ? { com: player } : { you: player },
    );
    const mc = port.root[`mcPlayer${pn}`];

    Object.assign(mc, { stat: 1, wm: 2, vx: 100, dest_x: -100, dest_y: mc.vy });
    if (!pn) port.key(LEFT, true);
    port.step();

    return Object.entries(game.sprites[mc._id].labels).find(
      ([, f]) => f === mc._currentframe,
    )[0];
  };

  for (const pn of [0, 1])
    assert.notEqual(pose(pn, athlete()), pose(pn, like("NADAL")));
});

test("each court has its own ground", () => {
  const ground = (court) =>
    situation({}, { court }).root.mcNet.tint?.("#5f9700") ?? "#5f9700"; // the net is seen through

  assert.equal(ground(COURTS.grass), "#5f9700"); // as drawn
  assert.equal(new Set(Object.values(COURTS).map(ground)).size, 4);
});

// One shot by the user from a chosen situation. A random number near one aims wide, which shows the spread.
function rally_shot(you, { setup, stroke = FORE, me, ball } = {}) {
  const port = situation({}, { you, random: () => 0.9 });

  Object.assign(port.root, { rally_cnt: 2, play_result: 0, ...setup });
  const [hit_x1, hit_x2] = stroke === BACK ? [-60, 10] : [-10, 60];

  Object.assign(port.root.mcPlayer0, {
    stat: 3,
    cnt: 2,
    stroke_type: stroke,
    hit_x1,
    hit_x2,
    hit_y1: -120,
    hit_y2: 80,
    vx: 0,
    vy: 340,
    ...me,
  });
  const { vy } = port.root.mcPlayer0;

  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 1,
    bound: 1,
    lift: 1,
    vx: stroke === BACK ? -20 : 20,
    vy: vy - 20,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
    ...ball,
  });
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
  const [plain, traited] = [athlete(), like(name)].map((you) =>
    rally_shot(you, options),
  );

  assert.ok(plain.hit && traited.hit, `${name} hit the ball`);

  return {
    faster: traited.speed / plain.speed,
    wider: traited.wide / plain.wide,
  };
}

const same_shot = { faster: 1, wider: 1 };

test("Federer hits harder only from inside the court", () => {
  assert.ok(against("FEDERER").faster > 1.05);
  assert.deepEqual(against("FEDERER", { me: { vy: 380 } }), same_shot);
});

test("Djokovic returns serve faster and more exactly, and the next shot is as usual", () => {
  const back = against("DJOKOVIC", { setup: { rally_cnt: 1 } });

  assert.ok(back.faster > 1.05 && back.wider < 1, JSON.stringify(back));
  assert.deepEqual(against("DJOKOVIC"), same_shot);
});

test("Wawrinka hits a backhand as hard as a forehand", () => {
  const forehand = rally_shot(athlete(), { ball: { vx: 0 } });
  const backhand = rally_shot(like("WAWRINKA"), {
    stroke: BACK,
    ball: { vx: 0 },
  });

  assert.ok(against("WAWRINKA", { stroke: BACK }).faster > 1.05);
  assert.ok(
    Math.abs(backhand.speed / forehand.speed - 1) < 0.05,
    `${backhand.speed} against ${forehand.speed}`,
  );
  assert.deepEqual(against("WAWRINKA"), same_shot);
});

test("Medvedev is more exact only from behind the baseline", () => {
  assert.ok(against("MEDVEDEV", { me: { vy: 390 } }).wider < 1);
  assert.deepEqual(against("MEDVEDEV"), same_shot);
});

test("Alcaraz hits volleys and smashes harder, and not other shots", () => {
  assert.ok(against("ALCARAZ", { ball: { bound: 0 } }).faster > 1.05);
  assert.ok(
    against("ALCARAZ", { stroke: SMASH, ball: { vh: 90 } }).faster > 1.05,
  );
  assert.deepEqual(against("ALCARAZ"), same_shot);
});

test("Sinner hits harder from the fifth shot of a rally", () => {
  assert.deepEqual(against("SINNER", { setup: { rally_cnt: 3 } }), same_shot);
  assert.ok(against("SINNER", { setup: { rally_cnt: 4 } }).faster > 1.05);
});

test("Sabalenka hits groundstrokes harder and wider, but not volleys", () => {
  const ground = against("SABALENKA");

  assert.ok(ground.faster > 1.05 && ground.wider > 1, JSON.stringify(ground));
  assert.deepEqual(against("SABALENKA", { ball: { bound: 0 } }), same_shot);
});

test("Sharapova is more exact on a break point, against her or for her", () => {
  assert.ok(against("SHARAPOVA", { setup: { point: [0, 3] } }).wider < 1);
  assert.ok(
    against("SHARAPOVA", { setup: { server: 1, receiver: 0, point: [3, 0] } })
      .wider < 1,
  );
  assert.deepEqual(
    against("SHARAPOVA", { setup: { point: [3, 0] } }),
    same_shot,
  ); // a game point only
  assert.deepEqual(
    against("SHARAPOVA", { setup: { point: [3, 3] } }),
    same_shot,
  );
});

// A serve is struck high, as a smash.
const serve = (point, fault_cnt = 0) => ({
  setup: { rally_cnt: 0, point, fault_cnt },
  stroke: SMASH,
  ball: { bound: 0, vh: 90 },
});

test("Serena serves faster on a break point or game point", () => {
  const at = (point) => rally_shot(like("SERENA"), serve(point)).speed;

  assert.ok(at([2, 3]) > at([0, 0]) * 1.05); // 30-40
  assert.ok(Math.abs(at([3, 1]) - at([2, 3])) < 1e-9);
  assert.equal(at([0, 0]), rally_shot(athlete(), serve([0, 0])).speed);
  assert.deepEqual(against("SERENA", { setup: { point: [2, 3] } }), same_shot); // not a rally shot
});

test("Osaka hits only the first serve harder", () => {
  assert.ok(against("OSAKA", serve([0, 0])).faster > 1.05);
  assert.deepEqual(against("OSAKA", serve([0, 0], 1)), same_shot);
  assert.deepEqual(against("OSAKA"), same_shot);
});

test("the computer has its trait too", () => {
  const serve_speed = (com) => {
    const port = situation({ server: 1, receiver: 0, point: [3, 2] }, { com });

    Object.assign(port.root.mcPlayer1, {
      ...mid_swing(1, SMASH),
      vx: 0,
      vy: -380,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound: 0,
      vx: -10,
      vy: -370,
      vh: 90,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    port.step();
    assert.equal(port.root.rally_cnt, 1);

    return speed(port.root.mcBall);
  };

  assert.ok(serve_speed(like("SERENA")) > serve_speed(athlete()) * 1.05);
});

test("Henin keeps her backhand low and Swiatek kicks her forehand up, each on that stroke only", () => {
  assert.ok(height(like("HENIN"), BACK) < height(athlete(), BACK) * 0.9);
  assert.equal(height(like("HENIN"), FORE), height(athlete(), FORE));
  assert.ok(height(like("SWIATEK"), FORE) > height(athlete(), FORE) * 1.1);
  assert.equal(height(like("SWIATEK"), BACK), height(athlete(), BACK));
});

test("Venus reaches further on any shot", () => {
  const at = (name) =>
    rally_shot(name ? like(name) : athlete(), { ball: { vx: 65 } }).hit;

  assert.deepEqual([at(), at("VENUS")], [false, true]);
});

test("Gauff runs faster, and Murray does when behind in games, as you and as the computer", () => {
  const run = (pn, player, gpoint) => {
    const port = situation(
      { rally_cnt: 2, gpoint },
      pn ? { com: player } : { you: player },
    );
    const mc = port.root[`mcPlayer${pn}`];

    Object.assign(mc, { stat: 1, wm: 2, vx: 100, dest_x: -100, dest_y: mc.vy });
    if (!pn) port.key(LEFT, true);
    port.step();

    return 100 - mc.vx;
  };

  for (const pn of [0, 1]) {
    const behind = pn ? [1, 0] : [0, 1];

    assert.ok(
      run(pn, like("GAUFF"), [0, 0]) > run(pn, athlete(), [0, 0]) * 1.05,
    );
    assert.ok(
      run(pn, like("MURRAY"), behind) > run(pn, athlete(), behind) * 1.05,
    );
    assert.equal(
      run(pn, like("MURRAY"), [...behind].reverse()),
      run(pn, athlete(), [0, 0]),
    );
  }
});

test("pressing Space swings at once, without waiting for the release", () => {
  const port = situation({ rally_cnt: 2 });

  port.root.mcPlayer0.stat = 1;
  port.key(SPACE, true);
  port.step();
  assert.equal(port.root.mcPlayer0.stat, 3);
});

test("the fans applaud an ace and a rally in a quick match too, but not a short ordinary point", () => {
  const heard = (rally_cnt, vx, bound) => {
    const port = situation({ rally_cnt });

    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound,
      vx,
      vy: -100,
      vh: 0,
      ax: 0,
      ay: -5,
      up: 0,
      down: 5,
    });
    port.step();

    return port.log.includes("app.wav");
  };

  assert.ok(heard(1, 0, 1));
  assert.ok(!heard(2, 0, 1));
  assert.ok(heard(5, 0, 1));
  assert.ok(heard(4, 260, 0));
  assert.ok(!heard(2, 260, 0));
});

test("the applause after a long rally is louder than after a short one", () => {
  const volume = (rally_cnt) => {
    const port = situation({ rally_cnt });

    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound: 1,
      vx: 0,
      vy: -300,
      vh: 0,
      ax: 0,
      ay: 0,
      up: 0,
      down: 5,
    });
    port.step();

    return port.volumes[port.log.indexOf("app.wav")];
  };

  assert.ok(volume(16) > volume(3), `${volume(16)} against ${volume(3)}`);
  assert.equal(volume(40), 1);
});

test("the server is less exact facing a break point, unless calm, and the receiver is not", () => {
  const wide = (point, { server = 0, you = athlete() } = {}) =>
    rally_shot(you, { setup: { server, receiver: 1 - server, point } }).wide;

  assert.ok(wide([2, 3]) > wide([3, 2])); // 30-40 against 40-30
  assert.equal(wide([3, 2]), wide([0, 0]));
  assert.equal(wide([2, 3], { server: 1 }), wide([0, 0])); // your break point
  assert.equal(wide([3, 2], { server: 1 }), wide([0, 0]));
  assert.equal(
    wide([2, 3], { you: { ...athlete(), trait: { calm: true } } }),
    wide([0, 0]),
  );
});

test("the computer gets nervous on its own serve too", () => {
  const landed = (point) => {
    const port = situation(
      { server: 1, receiver: 0, point },
      { random: () => 0.9 },
    );

    Object.assign(port.root.mcPlayer1, {
      ...mid_swing(1, SMASH),
      vx: 0,
      vy: -380,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound: 0,
      vx: -10,
      vy: -370,
      vh: 90,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    port.step();

    return [port.root.mcBall.dx, port.root.mcBall.dy];
  };

  // 40-30 to you is its break point. A high random number lands on the far side of its aim.
  const [nervous, calm] = [landed([3, 2]), landed([0, 0])];

  assert.ok(
    nervous[0] > calm[0] && nervous[1] > calm[1],
    `${nervous} against ${calm}`,
  );
  assert.deepEqual(landed([2, 3]), landed([0, 0]));
});

test("Stamina 5 starts to slow after the fifth shot", () => {
  const at = (rally) => stride(athlete({ stamina: 5 }), rally);

  assert.equal(at(5), at(0));
  assert.ok(at(6) < at(0));
});

function com_shot(com, { ball, setup, you } = {}) {
  const port = situation(
    { rally_cnt: 2, ...setup },
    { you, com, random: () => 0.5 },
  );

  Object.assign(port.root.mcPlayer1, {
    ...mid_swing(1, FORE),
    vx: 0,
    vy: -340,
  });
  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 0,
    bound: 1,
    lift: 1,
    vx: -20,
    vy: -320,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
    ...ball,
  });
  const before = port.root.rally_cnt;

  port.step();

  return {
    port,
    hit: port.root.rally_cnt > before,
    speed: speed(port.root.mcBall),
  };
}

test("the computer's shot bounces with its own spin and trait", () => {
  const up = (com, you) => {
    const { port } = com_shot(com, { you });

    Object.assign(port.root.mcBall, { vh: 0.1, up: 0, down: 5 });
    port.step();

    return port.root.mcBall.up;
  };

  assert.ok(
    up(athlete({ spin: 10 }), athlete({ spin: 1 })) >
      up(athlete({ spin: 1 }), athlete({ spin: 10 })),
  );
  assert.ok(up(like("SWIATEK")) > up(athlete()) * 1.1);
});

test("the computer reaches further with Net and trait, and hits its volleys harder", () => {
  const at = (com, bound) => com_shot(com, { ball: { vx: -67, bound } }).hit;

  assert.deepEqual(
    [
      at(athlete(), 0),
      at(athlete({ net: 10 }), 0),
      at(athlete({ net: 10 }), 1),
      at(like("VENUS"), 1),
    ],
    [false, true, false, true],
  );
  const volley = (net) =>
    com_shot(athlete({ net }), { ball: { bound: 0 } }).speed;

  assert.ok(volley(10) > volley(1));
});

test("the computer starts its swing for any ball it can reach, volley or bounced", () => {
  const swings = (com, ball) => {
    const port = situation({ rally_cnt: 2 }, { com });
    const mc = port.root.mcPlayer1;

    Object.assign(mc, { stat: 1, wm: 1, vx: 0 });
    Object.assign(port.root.mcBall, {
      moving: 0,
      side: 0,
      bound: 0,
      vx: 66,
      vy: mc.vy - 1,
      vh: 40,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
      ...ball,
    });
    port.step();

    return mc.stat === 3;
  };

  const net = athlete({ net: 10 });

  assert.deepEqual(
    [swings(athlete()), swings(net), swings(like("VENUS"))],
    [false, true, true],
  );
  assert.equal(swings(net, { bound: 1, lift: 1 }), false); // net reach is for volleys
  assert.equal(swings(like("VENUS"), { bound: 1, lift: 1 }), true);
  assert.equal(swings(net, { vh: 5, down: 4 }), false); // it bounces before the racket meets it
});

test("the computer tires too", () => {
  const step = (rally_cnt) => {
    const port = situation({ rally_cnt }, { com: athlete({ stamina: 1 }) });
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
  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 0,
    bound: 1,
    vx: 0,
    vy: -300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
    ...ball,
  });
  port.step();
}

const row = (mcStats, key) => [mcStats[`${key}0`], mcStats[`${key}1`]];

test("the table after a game counts aces, winners and double faults for both players", () => {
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
  Object.assign(root, {
    server: 1,
    receiver: 0,
    fault_cnt: 1,
    rally_cnt: 1,
    play_result: 0,
    point: [0, 0],
  });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 0,
    vy: 300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
  });
  port.step(); // the computer's double faults
  Object.assign(root, { fault_cnt: 1, play_result: 0 });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 0,
    vy: 300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
  });
  port.step();
  Object.assign(root, {
    server: 0,
    receiver: 1,
    fault_cnt: 1,
    rally_cnt: 1,
    play_result: 0,
    point: [3, 0],
  });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 0,
    bound: 0,
    vx: 0,
    vy: -300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
  });
  port.step(); // your double fault
  assert.equal(root.mcMes.mes_txt, "DOUBLE FAULT");
  run(port, 30);
  assert.equal(mcStats._visible, false); // no game yet
  Object.assign(root, { rally_cnt: 3, point: [3, 0] });
  let_bounce(port);
  assert.equal(root.mcMes.mes_txt, "Game won by YOU");
  assert.equal(mcStats._visible, true);
  assert.deepEqual(
    [
      row(mcStats, "name"),
      row(mcStats, "aces"),
      row(mcStats, "winners"),
      row(mcStats, "faults"),
      row(mcStats, "fastest"),
    ],
    [
      ["YOU", "COM"],
      [1, 1],
      [2, 1],
      [1, 2],
      ["-", "-"],
    ],
  );
  press_past_replay(port);
  assert.equal(mcStats._visible, false); // the next game has begun
});

test("a single fault is not a double fault, and a returned serve is not an ace", () => {
  const port = situation({ rally_cnt: 1, point: [3, 0] });

  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 0,
    bound: 0,
    vx: 0,
    vy: -300,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
  });
  port.step(); // lands long of the service box
  assert.equal(port.root.mcMes.mes_txt, "FAULT");
  run(port, 30);
  Object.assign(port.root, { rally_cnt: 3, point: [3, 0] });
  let_bounce(port);
  const { mcStats } = port.root;

  assert.deepEqual(
    [row(mcStats, "aces"), row(mcStats, "faults")],
    [
      [0, 0],
      [0, 0],
    ],
  );
});

test("the table stays on the screen at the end of the match, won or lost", () => {
  for (const winner of [0, 1]) {
    const port = situation({
      gpoint: winner ? [0, 2] : [2, 0],
      point: winner ? [0, 3] : [3, 0],
      play_winner: winner,
    });

    port.root.start_score();
    press_space(port);
    run(port, 40);
    assert.equal(port.root.match_winner, winner);
    assert.equal(port.root.mcStats._visible, true);
  }
});

test("a serve shows its speed: Serve 1 about 130 km/h, Serve 10 about 220, and traits show", () => {
  const shown = (you) => {
    const { port } = rally_shot(you, serve([0, 0]));

    return port.root.record.serve;
  };

  const slow = shown(athlete({ serve: 1 }));

  assert.ok(slow > 80 && slow < 150, `${slow}`);
  assert.equal(shown(athlete({ serve: 10 })), 220);
  assert.ok(shown(like("OSAKA")) > shown(athlete()));
  // A rally shot leaves the last serve's speed alone.
  assert.equal(rally_shot(athlete()).port.root.record.serve, "");
});

test("a slower serve keeps the fastest one, the computer has its own, and a serve after the fault shows nothing", () => {
  const serve_again = (port, setup) => {
    Object.assign(port.root, { rally_cnt: 0, play_result: 0, ...setup });
    Object.assign(port.root.mcPlayer0, {
      ...mid_swing(0, SMASH),
      serve: 40,
      vx: 0,
      vy: 340,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 1,
      bound: 0,
      vx: 20,
      vy: 320,
      vh: 90,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    port.step();
    assert.equal(port.root.rally_cnt, 1);
  };

  const fastest = (port) => {
    Object.assign(port.root, { point: [3, 0], play_winner: 0 });
    port.root.start_score();

    return row(port.root.mcStats, "fastest");
  };

  const { port } = rally_shot(athlete({ serve: 10 }), serve([0, 0]));

  serve_again(port);
  assert.notEqual(port.root.record.serve, 220);
  assert.deepEqual(fastest(port), [220, "-"]);

  const com = com_shot(athlete(), {
    setup: { rally_cnt: 0, server: 1, receiver: 0 },
    ball: { bound: 0 },
  });

  assert.deepEqual(fastest(com.port), ["-", com.port.root.record.serve]);

  const late = situation({});

  serve_again(late, { play_result: 1 });
  assert.equal(late.root.record.serve, "");
  assert.deepEqual(fastest(late), ["-", "-"]);
});

test("the rally counter counts shots, and the table keeps the fastest serve and the longest rally", () => {
  const { port } = rally_shot(athlete({ serve: 10 }), serve([0, 0]));
  const { root } = port;

  assert.equal(root.record.rally, 1);
  strike(port);
  Object.assign(root, { rally_cnt: 6 });
  strike(port);
  Object.assign(root, { rally_cnt: 6, play_result: 0 });
  Object.assign(root.mcPlayer0, { stat: 3, cnt: 2 });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 20,
    vy: 320,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
  });
  port.step();
  assert.equal(root.record.rally, 7);
  // A shot after the point is decided does not count.
  Object.assign(root, { play_result: 2, rally_cnt: 30 });
  Object.assign(root.mcPlayer0, { stat: 3, cnt: 2 });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 1,
    bound: 0,
    vx: 20,
    vy: 320,
    vh: 40,
    ax: 0,
    ay: 0,
    up: 0,
    down: 0,
  });
  port.step();
  assert.equal(root.rally_cnt, 31);
  assert.equal(root.record.rally, 7);
  strike(port); // a shorter rally
  assert.equal(root.record.rally, 3);
  Object.assign(root, { point: [3, 0], play_winner: 0 });
  root.start_score();
  assert.equal(root.mcStats.longest, 7);
  assert.deepEqual(row(root.mcStats, "fastest"), [220, "-"]);
  press_past_replay(port);
  assert.equal(root.record.rally, "");
});

test("the waits after a point are as they were: the next serve comes by itself, a game waits for Space", () => {
  const port = situation({ point: [1, 0], play_winner: 0, rally_cnt: 3 });

  const until_inplay = () => {
    let steps = 0;

    while (port.root.mcMes._currentframe !== 2 && steps < 100) {
      port.step();
      steps++;
    }

    return steps;
  };

  port.root.start_score();
  assert.equal(until_inplay(), 30);
  Object.assign(port.root, { point: [3, 0], play_winner: 0 });
  port.root.start_score();
  assert.equal(until_inplay(), 100);
});

test("the effects follow the ball and stay away when switched off", () => {
  for (const on of [true, false]) {
    const port = situation({ rally_cnt: 2 }, { settings: { effects: on } });
    const { mcBall, mcDust, mcTrail } = port.root;

    mcBall._visible = true;
    Object.assign(mcBall, {
      moving: 1,
      side: 1,
      bound: 0,
      vx: 0,
      vy: -200,
      vh: 30,
      ax: 0,
      ay: 20,
      up: 0,
      down: 0,
    });
    run(port, 3);
    assert.equal(mcTrail._visible && mcTrail.mcDot0._visible, on);
    until(() => mcBall.bound, port.step);
    assert.equal(mcDust._currentframe > 1, on);
    run(port, 12);
    assert.equal(mcDust._currentframe, 1);
  }
});

test("after a game the last point is shown again, then the charts, and Space goes on from there", () => {
  for (const wait of [5, 40, 400]) {
    const port = situation({});
    const { root } = port;

    port.key(SPACE, true);
    run(port, 20);
    port.key(SPACE, false);
    run(port, 25);
    assert.ok(root.rally_cnt >= 1);
    Object.assign(root, {
      gpoint: [1, 0],
      point: [3, 0],
      play_winner: 0,
      play_result: 3,
    });
    root.start_score();
    const seen = new Set();

    for (let i = 0; i < wait; i++) {
      port.step();
      seen.add(root.mcPlayer0._visible);
    }

    if (wait > 10)
      assert.ok(seen.has(false), "the TV camera draws the players");
    if (wait === 40) assert.equal(root.mcPlayer0._visible, false);
    if (wait === 400)
      assert.equal(root.mcPlayer0._currentframe, game.sprites[253].labels.win);
    assert.deepEqual(
      [root.gpoint, root.point],
      [
        [2, 0],
        [4, 0],
      ],
    );

    // Before the replay Space starts it, then it skips it, and from the charts it goes on.
    if (wait === 5) {
      press_space(port);
      assert.equal(root.mcPlayer0._visible, false);
      run(port, 10);
    }

    if (wait < 400) press_space(port);
    assert.deepEqual([root.server, root.mcPlayer0._visible], [0, true]);
    press_space(port);
    // The next game starts as if nothing had been shown.
    assert.ok(root.mcPlayer0._visible && root.mcPlayer1._visible);
    assert.deepEqual(
      [root.server, root.rally_cnt, root.mcPlayer1.stat, root.mcPlayer0.stat],
      [1, 0, PS_SERVE, 1],
    );
    assert.deepEqual(
      [root.mcPlayer0.vy, root.mcPlayer0._y, root.mcPlayer1.vy],
      [380, 490, -380],
    );
    run(port, 60);
    assert.ok(root.rally_cnt >= 1, "the computer serves");
  }
});

// A rally of the computer's and yours, and then the point that wins the game.
const game_won = (games) => {
  const port = situation({});

  port.key(SPACE, true);
  run(port, 20);
  port.key(SPACE, false);
  run(port, 25);
  Object.assign(port.root, {
    gpoint: games,
    point: [3, 0],
    play_winner: 0,
    play_result: 3,
  });
  port.root.start_score();

  return port;
};

// How many steps the replay starts after the point, and how many it takes.
const replay_of = (games) => {
  const port = game_won(games),
    { mcPlayer0 } = port.root;
  let from = 0,
    length = 0;

  until(
    () => !mcPlayer0._visible,
    () => {
      port.step();
      from++;
    },
  );
  until(
    () => mcPlayer0._visible,
    () => {
      port.step();
      length++;
    },
  );

  return { from, length };
};

test("Space during any angle of a replay shows the charts, and a second one starts the next game", () => {
  const { from, length } = replay_of([1, 0]);

  for (let part = 0; part < 0.95; part += 0.1) {
    const port = game_won([1, 0]),
      { root } = port;

    run(port, from + Math.floor(part * length));
    assert.equal(root.mcPlayer0._visible, false);
    press_space(port);
    // Right after the start of a replay a press does nothing: it was meant for what was there before.
    assert.deepEqual(
      [root.server, root.mcPlayer0._visible],
      [0, Math.floor(part * length) + 1 >= 20],
      `at ${part}`,
    );

    if (!root.mcPlayer0._visible) {
      run(port, 10);
      press_space(port);
    }

    press_space(port);
    assert.deepEqual(
      [root.server, root.mcPlayer0._visible, root.mcPlayer1._visible],
      [1, true, true],
      `at ${part}`,
    );
  }
});

test("the replay screen shows a point from the toss until the score has been called", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const port = situation({}, { random: seeded(seed) }),
      { root } = port;
    let steps = 0,
      served = 0,
      over = 0;

    const counted_step = () => {
      port.step();
      steps++;
    };

    port.key(SPACE, true);

    while (!root.play_result || !over) {
      assert.ok(steps < 20_000, "the point never ends");
      port.step();
      steps++;
      if (steps === 20) port.key(SPACE, false);
      if (root.rally_cnt && !served) served = steps;

      if (root.play_result) {
        if (root.play_winner >= 0) over = steps;
        else until(() => !root.play_result, counted_step);
      }

      if (!over && !root.rally_cnt && steps % 60 === 30) port.key(SPACE, true);
      if (steps % 60 === 50) port.key(SPACE, false);
    }

    port.key(SPACE, false);
    until(() => !root.play_result, counted_step);
    root.replay_last();
    port.step();
    const { at, start, end } = root.viewer.now();

    assert.ok(at <= start + 1, "it opens at the start");
    assert.ok(
      end - start >= steps - over + 20,
      `${seed}: ${end - start} steps, ${steps - over} of them after the point`,
    );
  }
});

// A point that you serve and somebody wins, up to the next one.
const point_played = (port) => {
  const { root } = port;

  port.key(SPACE, true);
  run(port, 20);
  port.key(SPACE, false);
  assert.equal(root.can_replay(), false, "not during a point");
  until(() => root.play_winner >= 0, port.step);
};

test("the replay screen opens before the next serve, and the match goes on as if nothing had been shown", () => {
  const port = situation({}),
    { root } = port,
    { mcPlayer0: you, mcBall: ball, viewer } = root;

  assert.equal(root.can_replay(), false, "nothing to show yet");
  point_played(port);
  root.replay_last(); // while the score is called
  assert.equal(viewer.now(), null);
  until(() => !root.play_result, port.step);
  const now = () =>
      JSON.stringify([
        root.point,
        root.rally_cnt,
        you.stat,
        you.vx,
        you.vy,
        root.mcPlayer1.stat,
        ball.vx,
        ball.vy,
      ]),
    before = now();

  port.step();
  assert.deepEqual(
    [viewer.now().playing, you._visible, root.mcScore._visible],
    [true, false, false],
  );
  run(port, 600);
  assert.deepEqual(
    [viewer.now().playing, viewer.now().at],
    [false, viewer.now().end],
    "it stops at the end, and stays open",
  );
  press_space(port);
  assert.ok(viewer.now(), "Space is for the controls of the page");
  viewer.close();
  assert.equal(viewer.now(), null);
  assert.deepEqual(
    [you, root.mcPlayer1, root.mcMes, root.mcScore].map(
      (clip) => clip._visible,
    ),
    [true, true, true, true],
  );
  assert.equal(now(), before);
  port.step();
  assert.equal(now(), before, "and nobody serves");
});

test("the controls of the replay screen", () => {
  const port = situation({}),
    { root } = port,
    { viewer } = root;

  point_played(port);
  until(() => !root.play_result, port.step);
  root.replay_last();
  port.step();
  const { start, end } = viewer.now(),
    at = () => viewer.now().at;

  const moved = () => {
    const from = at();

    port.step();

    return at() - from;
  };

  assert.equal(moved(), 0.5);
  viewer.change_speed();
  assert.equal(moved(), 1);
  viewer.toggle();
  assert.equal(moved(), 0);
  viewer.seek(-50);
  viewer.nudge(-1);
  assert.equal(at(), start);
  viewer.nudge(1);
  assert.equal(at(), start + 1);
  viewer.seek(1e4);
  assert.equal(at(), end);
  viewer.toggle();
  assert.ok(viewer.now().playing && at() < end, "from the end it starts again");
  const seen = [1, 2, 3].map(() => {
    viewer.turn();

    return viewer.now().angle;
  });

  assert.deepEqual(seen, ["BASELINE", "COURTSIDE", "BROADCAST"]);
  viewer.turn(-1);
  assert.equal(viewer.now().angle, "COURTSIDE");
});

test("a point without a hit opens too, and one from the charts after a game goes back to them", () => {
  const missed = situation({}),
    { root } = missed;
  let i = 0;

  const two_tosses = () => {
    // and no swing
    if (i % 40 === 0) missed.key(SPACE, true);
    if (i % 40 === 6) missed.key(SPACE, false);
    i++;
    missed.step();
  };

  until(() => root.play_winner >= 0, two_tosses);
  missed.key(SPACE, false);
  until(() => !root.play_result, missed.step);
  root.replay_last();
  missed.step();
  assert.ok(root.viewer.now());

  const { from, length } = replay_of([1, 0]),
    port = game_won([1, 0]),
    { root: won } = port;

  run(port, from + length);
  assert.deepEqual([won.mcPlayer0._visible, won.can_replay()], [true, true]);
  won.replay_last();
  assert.ok(won.viewer.now() && !won.mcMes._visible);
  press_space(port);
  won.viewer.close();
  assert.deepEqual(
    [
      won.server,
      won.mcPlayer0._visible,
      won.mcMes._visible,
      won.mcBall._visible,
    ],
    [0, true, true, false],
  );
  press_space(port);
  assert.equal(won.server, 1);
});

test("Space during any angle of the match point replay shows the end of the match", () => {
  const { from, length } = replay_of([2, 0]);

  for (let part = 0; part < 1; part += 0.1) {
    const port = game_won([2, 0]),
      { root } = port;

    run(port, from + 20 + Math.floor(part * (length - 20)));
    assert.equal(root.mcPlayer0._visible, false);
    press_space(port);
    press_space(port);
    assert.deepEqual(
      [root.match_winner, root.mcPlayer0._visible, root.mcPlayer1._visible],
      [0, true, true],
      `at ${part}`,
    );
  }
});

test("after the replay the winner is seen from near by, and then the charts", () => {
  const { from, length } = replay_of([1, 0]),
    port = game_won([1, 0]),
    { root } = port;

  run(port, from + length - 1);
  assert.equal(root.mcPlayer0._visible, false, "the winner is still shown");
  port.step();
  assert.equal(root.mcPlayer0._visible, true);
  assert.ok(length > 66 + 20, String(length));
  const skipped = game_won([1, 0]);

  run(skipped, from + length - 30); // while the winner is shown
  press_space(skipped);
  assert.deepEqual(
    [skipped.root.server, skipped.root.mcPlayer0._visible],
    [0, true],
    "Space goes to the charts",
  );
});

test("at match point you are heard breathing before the serve, and the shoes on a hard court", () => {
  const heard = (games, court, you = athlete()) => {
    const port = situation({ gpoint: games, point: [3, 0] }, { court, you });

    run(port, 100);
    const breaths = port.sounds.filter(
      (id) => id === BREATH_MAN || id === BREATH_WOMAN,
    ).length;

    Object.assign(port.root, { rally_cnt: 2 });
    Object.assign(port.root.mcPlayer0, { stat: 1 });
    Object.assign(port.root.mcBall, { moving: 0 });
    port.key(RIGHT, true);
    run(port, 5);
    port.key(RIGHT, false);
    run(port, 5);

    return [breaths > 0, port.sounds.includes(SQUEAK)];
  };

  assert.deepEqual(heard([2, 0], COURTS.hard), [true, true]);
  assert.deepEqual(heard([2, 0], COURTS.clay), [true, false]);
  assert.deepEqual(heard([1, 0], COURTS.hard), [false, false]);
});

test("a smash shakes the picture for a moment, and a serve does not", () => {
  const jolt = (stroke_type, rally_cnt) => {
    const port = situation({ rally_cnt });

    Object.assign(port.root.mcPlayer0, {
      ...mid_swing(0, stroke_type),
      vx: 0,
      vy: 340,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 1,
      bound: 0,
      vx: 20,
      vy: 320,
      vh: 40,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    port.step();
    const now = port.root.jolt();

    run(port, 12);

    return [now > 0, port.root.jolt()];
  };

  assert.deepEqual(
    [jolt(3, 2), jolt(1, 2), jolt(3, 0)],
    [
      [true, 0],
      [false, 0],
      [false, 0],
    ],
  );
});

// The loudness of the crowd's murmur at a score.
const murmur = (score) => {
  const port = situation({});

  port.step();
  Object.assign(port.root, score);
  run(port, 2);

  return port.murmurs.at(-1);
};

test("the crowd is quieter at match point than at an ordinary point", () => {
  assert.ok(
    murmur({ gpoint: [2, 0], point: [3, 0] }) <
      murmur({ gpoint: [0, 0], point: [0, 0] }),
  );
  assert.ok(
    murmur({ gpoint: [0, 2], point: [0, 3] }) <
      murmur({ gpoint: [0, 0], point: [0, 0] }),
  );
});

test("the crowd is loud again once the match point is decided", () => {
  assert.ok(
    murmur({ gpoint: [2, 0], point: [3, 0], play_result: 3 }) >
      5 * murmur({ gpoint: [2, 0], point: [3, 0] }),
  );
});

test("deuce in what may be the last game keeps the crowd as it is", () => {
  assert.equal(
    murmur({ gpoint: [2, 0], point: [3, 3] }),
    murmur({ gpoint: [0, 0], point: [0, 0] }),
  );
});

const written = ({ root }) => {
  const texts = new Set();

  root.mcOver.paint(
    new Proxy(
      {},
      {
        get:
          (_, name) =>
          (...args) => {
            if (name === "fillText") texts.add(args[0]);

            return { addColorStop() {} };
          },
        set: () => true,
      },
    ),
    [1, 0, 0, 1, 0, 0],
  );

  return [...texts].join();
};

test("it says why a point ended: by how much a ball was out, or what was wrong with your swing", () => {
  const out = (ball, setup) => {
    const port = situation({ rally_cnt: 3, ...setup });

    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 0,
      bound: 0,
      vx: 0,
      vy: -300,
      vh: 0,
      ax: 0,
      ay: 0,
      up: 0,
      down: 5,
      ...ball,
    });
    port.step();

    return written(port);
  };

  assert.equal(out({ vy: -370 }), "LONG 33 CM");
  assert.equal(out({ vx: 190 }), "WIDE 23 CM");
  assert.equal(out({ vx: 280, vy: -365 }), "WIDE 2.3 M");
  assert.equal(out({ vy: 40 }), "NET");
  assert.equal(out({ vy: 370, side: 1 }), "LONG 33 CM");
  assert.equal(out({}), "");
  assert.equal(
    out({ vy: -380 }, { rally_cnt: 0 }),
    "",
    "a toss that nobody hit",
  );
  assert.equal(
    out({ vx: 0, vy: -230 }, { rally_cnt: 1, serve_pos: 1 }),
    "LONG 99 CM",
  );

  const swing = (vy, vx = 20, vh = 40) => {
    const port = situation({ rally_cnt: 4 });

    Object.assign(port.root.mcPlayer0, {
      ...mid_swing(0, 1),
      vx: 0,
      vy: 340,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 1,
      bound: 1,
      vx,
      vy,
      vh,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    port.step();
    Object.assign(port.root.mcBall, { vh: 0, up: 0, down: 5 });
    port.step();

    return written(port);
  };

  assert.deepEqual(
    [swing(100), swing(440), swing(320, 150), swing(320, 20, 200)],
    ["TOO EARLY", "TOO LATE", "TOO FAR", "TOO HIGH"],
  );
});

test("the computer sees a ball fly just as it does, with spin, wind and both bounces", () => {
  for (const surface of ["hard", "clay", "grass"])
    for (const [spin, weather] of [
      [6, null],
      [10, { kind: "windy", kmh: 40, angle: 1 }],
      [2, { kind: "windy", kmh: 30, angle: 4 }],
    ]) {
      const court = COURTS[surface];
      const port = situation({ rally_cnt: 2 }, { court, weather });
      const { mcBall } = port.root;

      Object.assign(mcBall, {
        moving: 1,
        side: 1,
        bound: 0,
        spin,
        kick: 1.1,
        vx: -40,
        vy: -300,
        vh: 40,
        ax: 1.5,
        ay: 14,
        up: 12,
        down: 0,
      });
      const path = flight(mcBall, in_weather(court, weather));

      assert.equal(path.at(-1).bound, 2);
      path.slice(1).forEach((seen, i) => {
        port.step();
        for (const key of ["vx", "vy", "vh", "bound"])
          assert.ok(
            Math.abs(seen[key] - mcBall[key]) < 1e-9,
            `${surface}, spin ${spin}, step ${i + 1}, ${key}`,
          );
      });
    }
});

test("effects are drawing only: a match plays the same with them on and off", () => {
  let reviews = 0;
  const [on, off] = [true, false].map((effects) => {
    let drawn = 0;
    const own = seeded(60),
      bot = seeded(9);
    const [near, far] = [ROSTER[1], ROSTER[6]].map((player) => ({
      ...player,
      skills: player.sets.clay,
    }));
    const port = new_match({
      pname: ["A", "B"],
      players: [near, far],
      court: COURTS.clay,
      random: () => {
        drawn++;

        return own();
      },
      settings: { effects },
      opponent: "hard",
    });
    const act = create_bot(port.root, COURTS.clay, bot, port.key, 8);
    const reviewing = () => !!port.root.reviewing?.();

    return Array.from({ length: 2500 }, () => {
      act();
      port.step();
      if (reviewing()) reviews++;
      until(() => !reviewing(), port.step); // the match stands still for a closer look

      return [
        drawn,
        port.root.point.join("-"),
        ...Object.values(pick(port.root.mcBall, "vx vy vh")),
        ...Object.values(pick(port.root.mcPlayer0, "vx vy stat")),
        ...Object.values(pick(port.root.mcPlayer1, "vx vy stat")),
      ].join();
    });
  });

  assert.ok(on.at(-1).split(",")[0] > 100);
  assert.ok(reviews > 0, "a ball near a line");
  assert.deepEqual(on, off);
});

test("only the winner of a game or a point celebrates, and only a game gets the full celebration", () => {
  for (const effects of [true, false])
    for (const winner of [0, 1])
      for (const point of [0, 3]) {
        const jumper = { ...athlete(), look: { cheer: "jump" } },
          port = situation(
            {},
            { you: jumper, com: jumper, settings: { effects } },
          );
        const { root } = port,
          players = [root.mcPlayer0, root.mcPlayer1];

        Object.assign(root, {
          play_winner: winner,
          point: winner ? [0, point] : [point, 0],
        });
        root.start_score();
        port.step();
        players.forEach((mc, i) => {
          const { win, lose } = mc._sprite.labels;

          if (point || i === 1)
            assert.equal(
              mc._currentframe,
              i === winner ? win : lose,
              `player ${i}, won by ${winner}`,
            );
          if (effects)
            assert.equal(
              mc.act.mood,
              i !== winner ? "lose" : point ? "jump" : "fist",
            );
        });
      }
});

test("the computer does not celebrate a ball that went past it", () => {
  const { root } = situation({ rally_cnt: 3 }),
    { mcPlayer1, mcBall } = root;

  Object.assign(mcPlayer1, { stat: 3, vy: -380 });
  Object.assign(mcBall, { vy: -400, side: 0 });
  root.start_wait(1);
  assert.equal(mcPlayer1._currentframe, mcPlayer1._sprite.labels.wait);
});

test("rain and ice slow the players, and heat tires them", () => {
  const ran = (kind, rally_cnt = 0) => {
    const port = situation(
      { rally_cnt },
      { weather: { kind, kmh: 0, angle: 0 } },
    );
    const { mcPlayer0 } = port.root;

    Object.assign(mcPlayer0, { stat: 1, vx: 0 });
    port.key(RIGHT, true);
    port.step();

    return mcPlayer0.vx;
  };

  assert.ok(
    ran("rain") < ran("sunny") && ran("icy") < ran("sunny"),
    `${ran("rain")} ${ran("sunny")}`,
  );
  assert.equal(ran("hot"), ran("sunny"));
  assert.ok(ran("hot", 8) < ran("sunny", 8));
});

test("the computer lets a long ball go, and plays one that is in", () => {
  const swings = (vx) => {
    const port = situation({ rally_cnt: 3 });
    const { mcBall, mcPlayer1 } = port.root;

    Object.assign(mcPlayer1, { stat: 6, cnt: 0, vx: 0, vy: -380 });
    // your shot from the baseline
    Object.assign(mcBall, {
      moving: 1,
      side: 0,
      bound: 0,
      spin: 6,
      kick: 1,
      vx: 0,
      vy: 360,
      vh: 40,
      ax: 0,
      ay: vx,
      up: 14,
      down: 0,
      _visible: true,
      dx: 0,
      dy: -300,
    });
    let hit = false;

    for (let i = 0; i < 80 && !port.root.play_result; i++) {
      port.step();
      hit ||= mcPlayer1.stat === 3;
    }

    return [hit, port.root.play_result, port.root.play_winner];
  };

  assert.deepEqual([swings(-15)[0], swings(-20)], [true, [false, 2, 1]]);
});

test("the report does not mix up your numbers and the computer's", () => {
  const port = situation({});
  const { root } = port;

  Object.assign(root, { rally_cnt: 1 });
  Object.assign(root.mcBall, {
    moving: 1,
    side: 0,
    bound: 1,
    vx: 0,
    vy: -200,
    vh: 0,
    ax: 0,
    ay: 0,
    up: 0,
    down: 5,
  });
  port.step(); // your ace
  Object.assign(root, { gpoint: [0, 1], point: [0, 3], play_winner: 1 });
  root.start_score();
  Object.assign(root, { gpoint: [3, 2], match_winner: 0 });
  root.after_match();
  const [told] = port.reports;

  assert.deepEqual(
    [told.won, told.you.aces, told.them.aces, told.was_behind],
    [true, 1, 0, true],
  );
});

test("the computer plays its drop shots softly", () => {
  const random = seeded(6);
  const {
    movie: { root },
    step,
  } = bot_match(
    game,
    {
      players: [ROSTER[1], ROSTER[6]].map((player) => ({
        ...player,
        skills: player.sets.clay,
      })),
      court: COURTS.clay,
      opponent: "normal",
    },
    { random, slowness: 8, app: { random } },
  );
  const speeds = [];
  let shot = 0;

  for (let i = 0; i < 6000; i++) {
    step();
    const { side, dy, ax, ay } = root.mcBall;

    if (root.rally_cnt !== shot && side === 1 && root.rally_cnt > 1 && dy < 150)
      speeds.push(Math.hypot(ax, ay));
    shot = root.rally_cnt;
  }

  assert.ok(speeds.length > 5 && Math.max(...speeds) < 18, `${speeds}`);
});

test("the score board counts points as in tennis, the server first", () => {
  assert.deepEqual(
    [
      [0, 0],
      [1, 3],
      [3, 3],
      [4, 4],
      [4, 3],
      [5, 6],
      [4, 1],
    ].map((points) => points_text(...points)),
    ["0 - 0", "15 - 40", "40 - 40", "DEUCE", "AD - 40", "40 - AD", "40 - 15"],
  );
});

test("the top row shows the games won, on the side of the player who won them", () => {
  const port = situation({ gpoint: [2, 1] });

  port.step();
  const drawn = [];
  const ctx = new Proxy(
    {
      measureText: () => ({ width: 50 }),
      fillText: (text) => drawn.push(text),
      createImageData: () => ({ data: [] }),
    },
    {
      get: (it, key) =>
        key in it ? it[key] : () => ({ addColorStop() {}, setTransform() {} }),
    },
  );
  const { document, DOMMatrix } = globalThis;

  Object.assign(globalThis, {
    document: { createElement: () => ({ getContext: () => ctx }) },
    DOMMatrix: class {},
  }); // the boards are kept as a picture

  try {
    port.root.mcScore.paint(ctx, [1, 0, 0, 1, 0, 0], 1);
  } finally {
    Object.assign(globalThis, { document, DOMMatrix });
  }

  const { server, receiver, pname } = port.root;
  const text = drawn.join(" ");

  assert.ok(
    text.includes([pname[server], [2, 1][server]].join(" ").toUpperCase()) &&
      text.includes(
        [[2, 1][receiver], pname[receiver]].join(" ").toUpperCase(),
      ),
    text,
  );
});

test("a save at full stretch goes back softer than a ball within reach", () => {
  const at = (stroke, vx, vh = 15) => {
    const { hit, speed } = rally_shot(athlete(), { stroke, ball: { vx, vh } });

    assert.ok(hit);

    return speed;
  };

  for (const [stroke, way] of [
    [FORE, 1],
    [BACK, -1],
  ]) {
    assert.ok(
      at(stroke, way * 55) < 0.8 * at(stroke, way * 30),
      `${stroke}: ${at(stroke, way * 55)} ${at(stroke, way * 30)}`,
    );
    assert.ok(at(stroke, way * 55, 60) > 0.85 * at(stroke, way * 30, 60)); // a high one is not a save
  }
});

test("a swing shows from its start where the shot will go, yours by the arrows and the computer by its choice", () => {
  for (const [key, way] of [
    [LEFT, -1],
    [RIGHT, 1],
    [null, 0],
  ]) {
    const port = situation({ rally_cnt: 2 }),
      { mcPlayer0: me } = port.root;

    Object.assign(me, { stat: 1, vx: 0, vy: 340 });
    port.key(SPACE, true);
    port.step();
    if (key) port.key(key, true);
    port.step();
    assert.equal(me.stat, 3);
    assert.equal(Math.sign(me.plan.x), way);
  }

  let same = 0,
    all = 0,
    plan;
  const seeds = [3, 4].map(seeded);
  const {
    movie: { root },
    step,
  } = bot_match(
    game,
    {
      players: [ROSTER[1], ROSTER[0]].map((player) => ({
        ...player,
        skills: player.sets.hard,
      })),
      court: COURTS.hard,
      opponent: "normal",
    },
    { random: seeds[0], slowness: 8, app: { random: seeds[1] } },
  );

  for (let i = 0; i < 9000 && all < 120; i++) {
    const { mcPlayer1: com, mcBall } = root,
      shots = root.rally_cnt;

    plan = com.stat === 3 && com.cnt === 0 ? com.plan : plan;
    step();
    if (root.rally_cnt !== shots + 1 || mcBall.side !== 1 || !plan) continue;
    all++;
    if (Math.abs(plan.x - mcBall.dx) < 60) same++;
  }

  assert.ok(all > 60 && same > 0.85 * all, `${same} of ${all}`);
});

test("Up is a lob over a computer at the net, deep and out of its reach, and a normal deep shot at any other time", () => {
  const shot = ({ com = -150, keys = [UP], x = 20, rally_cnt = 2 } = {}) => {
    const port = situation({}, {});

    Object.assign(port.root, { rally_cnt, play_result: 0 });
    Object.assign(port.root.mcPlayer1, { vx: 0, vy: com });
    Object.assign(port.root.mcPlayer0, {
      ...mid_swing(0, FORE),
      vx: 0,
      vy: 340,
    });
    Object.assign(port.root.mcBall, {
      moving: 1,
      side: 1,
      bound: 1,
      lift: 1,
      vx: x,
      vy: 320,
      vh: 40,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
    });
    keys.forEach((key) => port.key(key, true));
    port.step();
    const { mcBall } = port.root,
      path = flight({ ...mcBall }, COURTS.hard);

    return {
      speed: speed(mcBall),
      over: path.find(({ vy }) => vy < com).vh,
      lands: path.find(({ bounce }) => bounce),
      to: mcBall.dx,
    };
  };

  const lob = shot(),
    deep = shot({ com: -380 });

  assert.ok(lob.speed < 0.65 * deep.speed, `${lob.speed} ${deep.speed}`);
  assert.ok(lob.over > 120 && lob.lands.vy < -270, JSON.stringify(lob));
  assert.ok(
    shot({ keys: [UP, LEFT] }).to < -50 && shot({ keys: [UP, RIGHT] }).to > 50,
  );
  for (const keys of [[], [LEFT], [RIGHT]])
    assert.ok(shot({ keys }).speed > 0.9 * shot({ keys, com: -380 }).speed); // to pass it
});

// Your shot comes down at vx in a rally, and nobody gets to it.
const shot_down_at = (vx, settings) => {
  const port = situation({ rally_cnt: 4 }, { settings });

  Object.assign(port.root.mcBall, {
    moving: 1,
    side: 0,
    bound: 0,
    vx,
    vy: -100,
    vh: 1,
    ax: 0,
    ay: -5,
    up: 0,
    down: 3,
    _visible: true,
  });
  port.step();

  return port;
};

test("a ball that is just out gets a closer look, for a second and a half, and then the point goes on", () => {
  for (const [vx, looks] of [
    [183, true],
    [194, false],
    [230, false],
  ]) {
    const port = shot_down_at(vx),
      { root } = port;

    assert.equal(root.play_result, 2);
    let from = 0,
      seen = 0;

    for (let i = 1; i < 90 && root.mcMes._currentframe !== 13; i++) {
      port.step();

      if (root.reviewing()) {
        from ||= i;
        seen++;
      }
    }

    assert.equal(seen > 0, looks, `${vx}`);
    assert.deepEqual(root.point, [0, 1]);
    if (looks) assert.deepEqual([from, seen], [30, 45]); // after the call, and 45 steps are 1.5 s
    assert.ok(root.mcPlayer0._visible && root.mcBall._visible);
  }

  const off = shot_down_at(183, { effects: false });

  run(off, 31);
  assert.equal(off.root.mcMes._currentframe, 13);
});

test("Space skips the closer look, but neither serves nor swings", () => {
  const port = shot_down_at(183),
    { root } = port;

  until(() => root.reviewing(), port.step);
  press_and_hold(port, 2);
  assert.ok(root.reviewing(), "not at once: that press was meant for the ball");
  run(port, 8);
  port.key(SPACE, true);
  run(port, 2);
  assert.ok(!root.reviewing());
  run(port, 40);
  assert.equal(root.mcPlayer0.stat, PS_SERVE); // the key is still down
});

const press_and_hold = (port, steps) => {
  port.key(SPACE, true);
  run(port, steps);
  port.key(SPACE, false);
};

test("a smash holds the picture for one step, and the ball goes on", () => {
  const port = situation({ rally_cnt: 4 }),
    { root } = port,
    { mcPlayer0, mcBall } = root;

  Object.assign(mcPlayer0, { stat: 1, vx: 0, vy: 300 });
  Object.assign(mcBall, {
    moving: 1,
    side: 1,
    bound: 1,
    lift: 1,
    vx: 10,
    vy: 280,
    vh: 100,
    ax: 0,
    ay: 1,
    up: 3,
    down: 0,
    _visible: true,
  });
  port.key(SPACE, true);
  const held = Array.from({ length: 8 }, () => {
    const was = mcBall.vy;

    port.step();

    return [root.hit_stop(), mcBall.vy !== was];
  });

  assert.equal(root.mcPlayer0.stroke_type, SMASH);
  assert.equal(held.filter(([stops]) => stops).length, 1);
  assert.ok(held.every(([, moves]) => moves));
});

// Your serve with Space at a step of the toss: what was told of the hit, and where the ball was going.
const serve_at = (
  press,
  { fault = 0, skills = { control: 1 }, seed = 7 } = {},
) => {
  const port = situation({}, { you: athlete(skills), random: seeded(seed) }),
    { root } = port,
    { mcPlayer0: me, mcBall } = root;

  root.fault_cnt = fault;
  if (fault) port.key(UP, true); // deep, where a serve can go long
  port.key(SPACE, true);
  port.step();
  port.key(SPACE, false);
  until(() => me.cnt >= press - 1, port.step);
  port.key(SPACE, true);
  port.step();
  port.key(SPACE, false);
  run(port, 3);
  assert.equal(root.rally_cnt, 1, `pressed at step ${press}`);

  return {
    pace: Math.hypot(mcBall.ax, mcBall.ay),
    kick: mcBall.kick,
    x: mcBall.dx,
    y: mcBall.dy,
    banner: root.spectacle_state().lastCallout,
  };
};

test("a serve at the top of the toss is faster, and any other is as it was", () => {
  const perfect = Array.from({ length: 21 }, (_, i) => i + 10).filter(
    (press) => serve_at(press).banner === "PERFECT!",
  );

  assert.deepEqual(perfect, [14, 15, 16, 17, 18, 19, 20]);
  const [early, top, late] = [10, 17, 28].map((press) => serve_at(press));

  assert.ok(
    Math.abs(early.pace - late.pace) < 0.5,
    `${early.pace} ${late.pace}`,
  );
  assert.ok(top.pace / early.pace > 1.05, `${top.pace} ${early.pace}`);
  assert.equal(top.kick, early.kick);
});

test("a second serve at the top of the toss lands safely and bounces higher", () => {
  const out = (press) =>
    Array.from({ length: 60 }, (_, seed) =>
      serve_at(press, { fault: 1, seed }),
    ).filter(({ x, y }) => y < -200 || y > 0 || x < -180 || x > 0).length;

  assert.ok(out(10) > 3, `${out(10)}`);
  assert.equal(out(17), 0);
  const [plain, top] = [10, 17].map((press) => serve_at(press, { fault: 1 }));

  assert.ok(top.kick > plain.kick);
});

test("only on hard the computer dives for a ball that passes it, also further back but never for a serve, and then needs time to get up", () => {
  // You hit to the left from the middle, with the computer further and further to the right.
  const dives = (opponent, vy, net_flg = 1, rally_cnt = 3) => {
    let count = 0;

    for (let vx = 0; vx <= 170; vx += 10) {
      const port = situation(
          { rally_cnt },
          { opponent, random: seeded(vx + 1) },
        ),
        { root } = port,
        { mcPlayer0: you, mcPlayer1: com, mcBall } = root;

      Object.assign(you, { stat: PS_WAIT, vx: 0, vy: 350 });
      Object.assign(com, { stat: PS_WAIT, wm: 1, vx, vy, net_flg });
      Object.assign(mcBall, {
        vx: 20,
        vy: 310,
        vh: 40,
        ax: 0,
        ay: 8,
        up: 0,
        down: 0,
        side: 1,
        bound: 1,
        moving: 1,
      });
      port.key(LEFT, true);
      port.key(SPACE, true);
      let down = 0;

      for (let k = 0; k < 55; k++) {
        port.step();
        port.key(SPACE, false);

        if (com.down && !down) {
          down = com.down;
          count++;
          assert.ok(down > 15 && com.stat === PS_STROKE);
          assert.equal(root.spectacle_state().lastCallout, "DIVE!");
        }
      }
    }

    return count;
  };

  for (const opponent of ["easy", "normal"])
    assert.equal(dives(opponent, -90) + dives(opponent, -370, 0), 0);
  assert.ok(dives("hard", -90) > 0, "at the net");
  assert.ok(dives("hard", -370, 0) > 0, "further back");
  assert.equal(dives("hard", -370, 0, 0), 0, "an ace stays an ace");
});
