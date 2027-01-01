import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS } from "../src/courts.js";
import { bot_match } from "../src/match/bot.js";
import { animation, create_figure } from "../src/match/figures.js";
import { create_motion } from "../src/match/motion.js";
import { CHEERS } from "../src/figure/cheers.js";
import {
  FOLLOWS,
  gaze_at,
  stance_of,
  strings as ends,
} from "../src/figure/pose_math.js";
import { pose_at } from "../src/figure/poses.js";
import { AIM, prepare, swing } from "../src/figure/swing.js";
import { render_sheet, strain } from "../src/figure/hero.js";
import { ROSTER } from "../src/players.js";
import { seeded } from "../src/util.js";
import { dot, sub, unit } from "../src/vectors.js";
import { fake_canvas } from "./canvas.mjs";
import game from "../assets/game.json";

const { labels } = game.sprites[253];
// A stroke at a frame that meets its ball at { x, h, z }.
const struck = (name, frame, ball, aim = 0) =>
  swing(name, frame, { met: true, from: 0, aim, ...ball }, { save: ball.save });

test("every animation of the match has a pose, at any moment between its frames", () => {
  for (const sprite of [153, 253])
    for (const label of Object.keys(game.sprites[sprite].labels)) {
      for (let frame = 0; frame < 22; frame += 0.25) {
        const pose = pose_at(label, frame, 7);

        for (const joint of ["hip", "chest", "fr", "fl", "r", "l"])
          assert.ok(
            pose[joint].length >= 2 && pose[joint].every(Number.isFinite),
            `${label} ${frame} ${joint}`,
          );
        assert.ok(
          [pose.turn, pose.head, pose.tip, pose.twist].every(Number.isFinite),
        );
      }
    }
});

test("a figure moves without jumps within a stroke, and over the end of a stride", () => {
  const far = (a, b) =>
    Math.max(
      ...["hip", "chest", "fr", "fl", "r", "l"].map((joint) =>
        Math.hypot(
          ...[0, 1, 2].map((i) => (a[joint][i] ?? 0) - (b[joint][i] ?? 0)),
        ),
      ),
    );

  for (const label of ["fore", "back", "back2", "smash", "toss"])
    for (let f = 1; f < 21; f += 0.1)
      assert.ok(
        far(pose_at(label, f), pose_at(label, f + 0.1)) < 4,
        `${label} ${f}`,
      );
  for (const label of ["left", "right"])
    assert.ok(far(pose_at(label, 0), pose_at(label, 13)) < 1e-9, label);
});

test("the ball is met with the racket out to its side, or up high", () => {
  assert.ok(pose_at("fore", 3).r[0] > 20);
  assert.ok(pose_at("back", 3).r[0] < -15);
  assert.ok(pose_at("smash", 3).r[1] < -95);
});

test("the animation is read off the clip as the match left it", () => {
  for (const [label, frame] of Object.entries(labels)) {
    assert.equal(
      animation({ _currentframe: frame, _sprite: { labels } }),
      label,
    );
    assert.equal(
      animation({ _currentframe: frame + 1, _sprite: { labels } }),
      label,
    );
  }
});

const strings = ({ r, turn, tip }) => {
  const long = Math.hypot(1, tip);

  return [
    r[0] + (39.6 * Math.sin(turn)) / long,
    -r[1] + (39.6 * Math.cos(turn)) / long,
  ];
};

test("a stroke reaches the ball, near or wide, low or high, with both feet on legs of their own length", () => {
  for (const [label, way] of [
    ["fore", 1],
    ["back", -1],
    ["back2", -1],
  ])
    for (let far = 45; far <= 105; far += 10)
      for (let h = 25; h <= 120; h += 15) {
        const ball = { x: way * far, h, z: 15 };
        const pose = struck(label, 3, ball);
        const [x, y] = strings(pose);

        assert.ok(
          Math.hypot(x - ball.x, y - h) < 8,
          `${label} ${far} ${h}: ${x} ${y}`,
        );

        for (let frame = 1; frame <= 21; frame += 0.5) {
          const { hip, fr, fl, chest } = struck(label, frame, ball);

          for (const [foot, side] of [
            [fr, 5],
            [fl, -5],
          ])
            assert.ok(
              Math.hypot(
                foot[0] - hip[0] - side,
                foot[1] - hip[1],
                (foot[2] ?? 0) - (hip[2] ?? 0),
              ) < 42,
              `${label} ${far} ${h} ${frame}`,
            );
          assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
        }
      }

  assert.ok(struck("fore", 3, { x: 100, h: 50, z: 15 }).fr[0] > 35); // a long step
});

test("the hand gets to the ball on an arm of its own length", () => {
  for (const [label, way] of [
    ["fore", 1],
    ["back", -1],
    ["back2", -1],
  ])
    for (const save of [null, "slide", "dive"])
      for (let far = 10; far <= 100; far += 15)
        for (const h of [12, 50, 85, 118, 150]) {
          const { chest, twist, r } = struck(label, 3, {
            x: way * far,
            h,
            z: 15,
            save,
          });
          const arm = Math.hypot(
            r[0] - chest[0] - 12 * Math.cos(twist),
            r[1] - chest[1],
            r[2] - (chest[2] ?? 0) + 12 * Math.sin(twist),
          );

          assert.ok(arm < 38, `${label} ${save} ${far} ${h}: ${arm}`);
        }
});

test("a player in the middle of a hop comes down when the point is over", () => {
  // In this match a point ends just as the opponent hops.
  const random = seeded(163),
    players = [ROSTER[9], ROSTER[26 % ROSTER.length]].map((it) => ({
      ...it,
      skills: it.sets.clay,
    }));
  const { movie, step } = bot_match(
    game,
    { players, court: COURTS.clay, opponent: "normal" },
    { random, slowness: 6, app: { random } },
  );
  const { root } = movie,
    still = [0, 0];
  let hops = 0;

  for (let i = 0; i < 1750 && root.mcPlayer0; i++) {
    const before = [root.mcPlayer0, root.mcPlayer1].map((mc) => mc.motion?.hop);

    step();
    if (!root.mcPlayer0) break;
    [root.mcPlayer0, root.mcPlayer1].forEach(({ motion }, k) => {
      if (motion?.hop > 0) hops++;
      still[k] = motion?.hop > 0 && motion.hop === before[k] ? still[k] + 1 : 0;
      assert.ok(still[k] < 4, `player ${k} hangs in the air at ${i}`);
    });
  }

  assert.ok(hops > 20);
});

test("a player at full stretch dives or slides to the ball, and is back on their feet at the end", () => {
  for (const save of ["slide", "dive"])
    for (const [label, way] of [
      ["fore", 1],
      ["fore_jump", 1],
      ["fore_wide", 1],
      ["back", -1],
      ["back2", -1],
    ]) {
      const at = (frame, far = 98) =>
          struck(label, frame, {
            x: way * far,
            h: 30,
            z: 15,
            save,
          }),
        end = save === "dive" ? 28 : 20;

      if (save === "dive")
        assert.ok((at(18).prone ?? 0) < 0.15, "nobody stays on the ground");
      assert.deepEqual(
        at(3, 60),
        struck(label, 3, { x: way * 60, h: 30, z: 15 }),
      );
      const [x, y] = strings(at(3));

      assert.ok(
        Math.hypot(x - way * 98, y - 30) < 8,
        `${save} ${label}: ${x} ${y}`,
      );
      assert.ok(at(8).hip[1] > -25 && at(end).hip[1] < -36);

      for (let frame = 1; frame <= 21; frame += 0.5) {
        const { hip, fr, fl, chest } = at(frame);

        for (const [foot, side] of [
          [fr, 5],
          [fl, -5],
        ])
          assert.ok(
            Math.hypot(
              foot[0] - hip[0] - side,
              foot[1] - hip[1],
              (foot[2] ?? 0) - (hip[2] ?? 0),
            ) < 46,
            `${save} ${label} ${frame}`,
          );
        assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
      }
    }
});

test("a player runs the way they go, turns to the side the ball comes on, and knows where it will be met", () => {
  const mc = { vx: 0, vy: 340, hand: 1, stat: 1, cnt: 0 };
  const ball = {
    vx: 50,
    vy: 40,
    vh: 40,
    ax: 0,
    ay: 20,
    up: 0,
    down: 0,
    side: 1,
    moving: 1,
  };
  const motion = create_motion(mc, ball, true, COURTS.hard);

  motion.step();
  assert.equal(mc.motion.ready, 0); // still far away

  for (let i = 0; i < 8; i++) {
    mc.vy -= 5;
    motion.step();
  }

  assert.ok(mc.motion.uz > 0.99 && Math.abs(mc.motion.ux) < 0.01);
  ball.vy = 220;
  for (let i = 0; i < 8; i++) motion.step();
  assert.ok(mc.motion.ready > 0.8);
  assert.equal(mc.motion.uz, 0);
  assert.ok(prepare(pose_at("wait", 1), mc.motion, "back2").twist > 0.6);
  ball.vx = -50;
  for (let i = 0; i < 8; i++) motion.step();
  assert.ok(mc.motion.ready < -0.8);
  Object.assign(mc, { stat: 3, cnt: 0 });
  Object.assign(ball, { spin: 6, kick: 1, bound: 1 });
  motion.step();
  assert.ok(mc.motion.met && mc.motion.x < -90);
  assert.ok(Math.abs(mc.motion.z - 30) < 1); // no further ahead than an arm
});

test("in a stroke the hips turn before the shoulders", () => {
  for (const [label, way] of [
    ["fore", -1],
    ["back2", 1],
  ]) {
    const [back, hit] = [1, 3].map((frame) => pose_at(label, frame));

    assert.ok(
      Math.abs(back.twist) > Math.abs(stance_of(back)),
      `${label}: coiled`,
    );
    assert.ok((stance_of(hit) - hit.twist) * way > 0.3, `${label}: hips ahead`);
  }
});

test("the hips, the chest and the arms finish towards where the ball went, and the hit stays where it was", () => {
  for (const label of [
    "fore",
    "fore_jump",
    "fore_wide",
    "back",
    "back2",
    "smash",
  ]) {
    const at = (frame, aim) => swing(label, frame, { from: 0 }, { aim: aim });
    const [left, right] = [at(7, -0.6), at(7, 0.6)];

    assert.ok(
      right.twist - left.twist > 0.8 &&
        stance_of(right) - stance_of(left) > 0.8 &&
        right.chest[0] > left.chest[0],
      label,
    );
    assert.deepEqual(
      at(3, 0.6).r.map((v) => Math.round(v * 1e6)),
      pose_at(label === "smash" ? "smash_out" : label, 3).r.map((v) =>
        Math.round(v * 1e6),
      ),
    );

    for (let f = 1; f < 21; f += 0.1) {
      const [a, b] = [at(f, 0.75), at(f + 0.1, 0.75)],
        [way, next] = [a, b].map((pose) => unit(sub(...ends(pose))));

      assert.ok(
        Math.abs(a.twist - b.twist) < 0.35 &&
          Math.acos(Math.min(1, dot(way, next))) < 0.35,
        `${label} jumps at ${f}`,
      );
    }
  }
});

test("the body follows the ball on both ends of the court, also for a left-hander", () => {
  for (const near of [true, false])
    for (const hand of [1, -1])
      for (const ax of [6, -6]) {
        const mc = { vx: 0, vy: near ? 340 : -340, hand, stat: 3, cnt: 2 };
        const ball = {
          vx: 0,
          vy: mc.vy,
          vh: 40,
          ax: 0,
          ay: near ? 20 : -20,
          up: 0,
          down: 0,
          side: near ? 1 : 0,
          moving: 1,
          spin: 6,
          kick: 1,
          bound: 1,
        };
        const motion = create_motion(mc, ball, near, COURTS.hard);

        motion.step();
        assert.equal(mc.motion.aim, 0);
        Object.assign(mc, { cnt: 3 });
        Object.assign(ball, { ax, ay: near ? -20 : 20, side: near ? 0 : 1 });
        motion.step();
        assert.equal(
          Math.sign(mc.motion.aim),
          Math.sign(ax) * hand * (near ? 1 : -1),
        );
        Object.assign(mc, { stat: 1 });
        motion.step();
        assert.equal(mc.motion.aim, 0);
      }
});

test("a backhand has its arms out to the side, clear of the body, also for a ball that comes at it", () => {
  for (const label of ["back", "back2", "back2_jump"])
    for (const x of [-60, -40, -15, 5]) {
      const at = (frame) => struck(label, frame, { x, h: 50, z: 15 });

      for (const frame of [1, 2, 3, 4])
        assert.ok(
          at(frame).chest[0] - at(frame).r[0] > 8,
          `${label} ${x} ${frame}`,
        );
      // Across the court one hand ends far out, and two hands end by the ear. A ball at the body is only blocked.
      const { r, chest } = struck(label, 8, { x, h: 50, z: 15 }, 0.5);

      assert.ok(
        x > -30 || r[0] - chest[0] > (label === "back" ? 20 : 12),
        `${label} ${x}: the finish`,
      );
      const [tip] = strings(at(3));

      assert.ok(
        x < -50 || x > -10 || Math.abs(tip - x) < 8,
        `${label} ${x}: ${tip}`,
      );
    }
});

test("a serve or a smash reaches high, with the arm still up just after the hit", () => {
  const at = (frame, h) => struck("smash", frame, { x: 18, h, z: 0 });
  const top = (pose) => strings(pose)[1];

  assert.ok(Math.abs(top(at(3, 150)) - 150) < 8);
  assert.ok(top(at(3, 190)) > 165, `${top(at(3, 190))}`);
  assert.ok(
    -at(4, 190).r[1] > -at(4, 190).chest[1] + 15,
    "the hand stays above the shoulders",
  );
  assert.deepEqual(at(8, 190).fl, at(8, 140).fl); // back on the ground

  for (let f = 1; f < 17; f += 0.1)
    for (const joint of ["hip", "chest", "r", "l", "fr", "fl"]) {
      const [a, b] = [at(f, 190)[joint], at(f + 0.1, 190)[joint]];

      assert.ok(
        Math.hypot(...a.map((v, i) => v - b[i])) < 7,
        `${joint} jumps at ${f}`,
      );
    }
});

test("a serve or a smash swings down on the side its ball goes to, and the body faces a serve and leans after a smash", () => {
  for (const name of ["smash", "strike"]) {
    const at = (frame, aim) =>
      struck(name, frame, { x: 18, h: 160, z: 0 }, aim);

    for (const aim of [0.05, 0.12, 0.3, 0.6]) {
      for (let f = 4; f <= 11; f += 0.5)
        assert.ok(
          strings(at(f, aim))[0] > at(f, aim).chest[0] + 10,
          `${name} ${aim}: the racket stays on the ball's side at ${f}`,
        );
      for (let f = 4.5; f <= 9; f += 0.5)
        assert.ok(
          name === "smash"
            ? at(f, aim).twist > 0.75
            : Math.abs(at(f, aim).twist - aim) < 0.35,
          `${name} ${aim}: the body at ${f}`,
        );
      const { turn } = at(8, aim);

      assert.ok(
        Math.abs(turn - Math.PI) < 0.3,
        `${name} ${aim}: half a circle, from straight up to straight down: ${turn}`,
      );

      for (let f = 6; f <= 12; f += 0.5) {
        const { r, turn, tip } = at(f, aim);

        assert.ok(
          -r[1] + (57 * Math.cos(turn)) / Math.hypot(1, tip) > 0,
          `${name} ${aim}: the racket is above the ground at ${f}`,
        );
      }
    }

    for (const frame of [5, 6, 8])
      assert.ok(
        strings(at(frame, -0.3))[0] < at(frame, -0.3).chest[0] - 10,
        `${name}: across at ${frame}`,
      );

    for (const aim of [-0.3, 0.05, 0.3, 0.6])
      for (let f = 1; f < 18; f += 0.1) {
        const [a, b] = [at(f, aim), at(f + 0.1, aim)];

        for (const joint of ["chest", "r", "l", "fr", "fl"])
          assert.ok(
            Math.hypot(...a[joint].map((v, i) => v - b[joint][i])) < 7,
            `${name} ${aim} ${joint} jumps at ${f}`,
          );
      }
  }
});

test("a server stands side-on, comes round to the net at the hit and lands on the front foot", () => {
  const start = pose_at("serve", 1),
    hit = pose_at("strike", 3);

  assert.ok(stance_of(start) > 0.8 && start.fl[2] - start.fr[2] > 15);
  assert.ok(
    Math.abs(hit.twist) < 0.3 && hit.fl[1] < -12 && hit.fr[1] < -12,
    "square to the net, off the ground",
  );

  for (const aim of [-0.3, 0.3]) {
    const { chest, fl, fr } = swing("strike", 8, { aim, from: 0 });

    assert.ok(
      fl[1] > -7 && fr[1] < -20 && chest[2] > 15 && chest[0] > 0 === aim > 0,
    );
  }
});

test("during the toss a server faces the racket's side, and the racket goes back and waits up behind the head", () => {
  for (let f = 4; f <= 17; f++) {
    const p = pose_at("toss", f),
      eyes = gaze_at(0, p, false, "toss");

    assert.ok(
      p.twist > 1.5 &&
        stance_of(p) > 1.4 &&
        Math.abs(eyes + p.twist * FOLLOWS - p.twist) < 0.01,
      `the chest, hips and face at ${f}`,
    );
    assert.ok(
      Math.abs(p.r[0] - p.chest[0]) < 6 && p.r[2] < p.chest[2] - 18,
      `the arm is out in line with the shoulders, not behind the back, at ${f}`,
    );
    assert.ok(
      p.l[1] < -80 && p.l[0] > p.chest[0],
      `the other arm is up at ${f}`,
    );
    assert.ok(
      -p.r[1] + (57 * Math.cos(p.turn)) / Math.hypot(1, p.tip) > 0,
      `the racket is above the ground at ${f}`,
    );
    if (f >= 8)
      assert.ok(
        Math.cos(p.turn) > 0.9 && p.r[1] < p.chest[1] - 14,
        `the racket waits up behind the head at ${f}`,
      );
  }
});

test("the racket points at the net before a serve, and goes the way of the ball after it and after a smash, on a stretched arm", () => {
  const way = (pose) => {
    const [x, , z] = sub(...ends(pose).reverse());

    return Math.atan2(x, z);
  };

  assert.ok(Math.abs(way(pose_at("serve", 1))) < 0.15);

  for (const name of ["strike", "smash"])
    for (const aim of [-0.6, -0.3, 0, 0.3, 0.6])
      for (let f = 4; f <= 5; f += 0.2) {
        const p = struck(name, f, { x: 19, h: 180, z: 0 }, aim);

        assert.ok(
          Math.abs(way(p) - aim / AIM) < 0.35,
          `${name} ${aim} at ${f}: ${way(p)}`,
        );
        const arm = [
          p.r[0] - p.chest[0] - 11.4 * Math.cos(p.twist),
          p.r[1] - p.chest[1],
          p.r[2] - p.chest[2] + 11.4 * Math.sin(p.twist),
        ];

        assert.ok(
          Math.hypot(...arm) > 20,
          `${name} ${aim}: the arm folds at ${f}: ${Math.hypot(...arm)}`,
        );
      }
});

test("the match tells a serve from a smash", () => {
  const mc = { vx: 0, vy: 340, hand: 1, stat: 5, cnt: 12, stroke_type: 3 };
  const motion = create_motion(
    mc,
    {
      vx: 10,
      vy: 340,
      vh: 90,
      ax: 0,
      ay: 0,
      up: 0,
      down: 0,
      side: 1,
      moving: 1,
      spin: 6,
      kick: 1,
      bound: 0,
    },
    true,
    COURTS.hard,
  );

  const now = (stat, cnt) => {
    Object.assign(mc, { stat, cnt });
    motion.step();

    return mc.motion.serve;
  };

  assert.deepEqual(
    [now(5, 12), now(3, 0), now(3, 1), now(1, 0), now(3, 0)],
    [0, 1, 1, 0, 0],
  );
});

test("only a smash, as the match calls it, and a serve are hit overhead, and a high bounce or a ball that has dropped is not", () => {
  const make = (ball, stat, stroke_type) => {
    const mc = { vx: 0, vy: 340, hand: 1, stat, cnt: 0, stroke_type };

    return [
      mc,
      create_motion(
        mc,
        {
          vx: 10,
          vy: 340,
          ax: 0,
          ay: 0,
          up: 0,
          down: 0,
          side: 1,
          moving: 1,
          spin: 6,
          kick: 1,
          bound: 0,
          ...ball,
        },
        true,
        COURTS.clay,
      ),
    ];
  };

  const swing = (ball, stroke_type) => {
    const [mc, motion] = make(ball, 3, stroke_type);

    motion.step();

    return mc.motion.over;
  };

  const high = { vh: 85, up: 10, down: 5, bound: 1, lift: 1.3 };

  assert.deepEqual(
    [swing(high, 1), swing(high, 2), swing(high, 3), swing({ vh: 30 }, 3)],
    [0, 0, 1, 0],
  );
  const [mc, motion] = make({ vh: 90 }, 5, 3); // a serve that is hit early

  motion.step();
  Object.assign(mc, { stat: 3, stroke_type: 1 });
  motion.step();
  assert.equal(mc.motion.over, 1);

  // The racket goes back for what is to come.
  const waits = (ball) => {
    const [mc, motion] = make(
      { vy: 300, ay: 10, up: 5, down: 5, bound: 1, ...ball },
      1,
      1,
    );

    motion.step();

    return mc.motion.over;
  };

  assert.equal(waits({ vh: 85, lift: 1.3 }), 0);
  assert.ok(waits({ vh: 85, lift: 1 }) > 0);
});

test("a player jumps to a ball above the shoulders, meets it, and lands again", () => {
  for (const [label, way] of [
    ["fore", 1],
    ["fore_lasso", 1],
    ["fore_jump", 1],
    ["back", -1],
    ["back2", -1],
  ])
    for (const x of [20, 50, 90])
      for (const h of [115, 135, 165]) {
        const at = (frame) =>
            struck(label, frame, {
              x: way * x,
              h,
              z: 20,
              save: "slide",
            }),
          [across, high] = strings(at(3));

        assert.ok(
          Math.hypot(across - way * x, high - h) < 1,
          `${label} ${x} ${h}: the hit`,
        );
        if (h > 130)
          assert.ok(
            at(3).fr[1] < -15 && at(3).fl[1] < -15,
            `${label} ${h}: off the ground`,
          );
        assert.ok(
          Math.max(at(11).fr[1], at(11).fl[1]) > -8,
          `${label} ${x} ${h}: back on it ${at(11).fr[1]} ${at(11).fl[1]}`,
        );

        for (let f = 1, was = at(1); f < 18; f += 0.1) {
          const next = at(f + 0.1);

          for (const joint of ["hip", "chest", "r", "l", "fr", "fl"])
            assert.ok(
              Math.hypot(...was[joint].map((v, i) => v - next[joint][i])) < 8,
              `${label} ${x} ${h} ${joint} jumps at ${f}`,
            );
          was = next;
        }
      }
});

test("a save swings on after the hit without a jump, with the back half turned on a backhand", () => {
  for (const save of ["slide", "dive"])
    for (const [label, way] of [
      ["fore", 1],
      ["back2", -1],
    ]) {
      const at = (frame) =>
        struck(label, frame, {
          x: way * 98,
          h: 30,
          z: 15,
          save,
        });
      const [hit, after] = [at(3), at(8)];

      assert.ok(
        Math.hypot(
          ...[0, 1, 2].map(
            (i) => after.r[i] - after.chest[i] - hit.r[i] + hit.chest[i],
          ),
        ) > 5,
        `${save} ${label}: the arm moves on`,
      );
      const ahead = (pose) =>
        (pose.r[2] ?? 0) + (39.6 * pose.tip) / Math.hypot(1, pose.tip); // the strings, seen from the side

      assert.ok(
        ahead(at(1)) < -30 &&
          ahead(at(2)) < ahead(hit) - 15 &&
          ahead(at(4)) > ahead(hit) + 15,
        `${save} ${label}: from behind and on through the ball`,
      );
      if (way < 0) assert.ok(at(1).twist < -1.2, `${save}: turned away`);

      for (let f = 1; f < 28; f += 0.1)
        for (const joint of ["hip", "chest", "r", "l", "fr", "fl"]) {
          assert.ok(
            Math.hypot(
              ...at(f)[joint].map((v, i) => v - at(f + 0.1)[joint][i]),
            ) < 5,
            `${save} ${label} ${joint} jumps at ${f}`,
          );
        }
    }
});

test("a volley is a short punch, and a slice goes on low instead of round the body", () => {
  const at = (label, frame) =>
    struck(label, frame, {
      x: label.startsWith("fore") ? 54 : -54,
      h: 55,
      z: 15,
    });

  const path = (label) => {
    let long = 0;

    for (let f = 1; f < 10; f += 0.1)
      long += Math.hypot(
        ...strings(at(label, f)).map(
          (v, i) => v - strings(at(label, f + 0.1))[i],
        ),
      );

    return long;
  };

  for (const label of ["fore", "back"])
    assert.ok(
      path(`${label}_volley`) < 0.6 * path(label),
      `${label}: ${path(`${label}_volley`)} ${path(label)}`,
    );

  for (const label of ["fore", "back"]) {
    const [cut, drive] = [`${label}_cut`, label].map(
      (name) => (frame) => strings(at(name, frame))[1],
    );

    assert.ok(
      cut(1) > cut(3) + 25 && drive(1) < drive(3),
      `${label}: a cut comes down to the ball, and a drive up`,
    );
    for (let f = 4; f < 9; f += 0.5)
      assert.ok(cut(f) < cut(3) + 25, `${label}: it stays low at ${f}`);
  }

  for (const label of ["fore_volley", "back_volley", "fore_cut", "back_cut"])
    for (let f = 1; f < 21; f += 0.1) {
      for (const joint of ["hip", "chest", "r", "l", "fr", "fl"])
        assert.ok(
          Math.hypot(
            ...at(label, f)[joint].map(
              (v, i) => v - at(label, f + 0.1)[joint][i],
            ),
          ) < 5,
          `${label} ${joint} jumps at ${f}`,
        );
    }
});

test("a drive down the line goes on after its ball, and one across the court round the body", () => {
  for (const [label, way] of [
    ["fore", 1],
    ["fore_jump", 1],
    ["fore_wide", 1],
    ["back", -1],
    ["back2", -1],
  ]) {
    const x = 50 * way,
      at = (frame, aim) => struck(label, frame, { x, h: 45, z: 12 }, aim);
    const off = (aim) => (x - strings(at(7, aim))[0]) * way; // how far the racket has left the ball's line

    assert.ok(
      off(0) < off(-0.6 * way) - 30,
      `${label}: ${off(0)} and ${off(-0.6 * way)}`,
    );
  }
});

test("a forehand has its arm out to the side at the hit, clear of the body, also for a ball that comes at it", () => {
  for (const x of [10, 30, 50]) {
    const { r, chest } = struck("fore", 3, {
      x,
      h: 48,
      z: 12,
    });

    assert.ok(r[0] - chest[0] > 17, `${x}: ${r[0] - chest[0]}`);
  }
});

test("the match tells a volley at the net from a ball that has bounced, and a slice or a drop shot from a drive", () => {
  const swing = (vy, vh, shot) => {
    const mc = { vx: 0, vy, hand: 1, stat: 3, cnt: 0, stroke_type: 1 };
    const ball = {
      vx: 30,
      vy: vy - 40,
      vh,
      ax: 0,
      ay: 15,
      up: 0,
      down: 0,
      side: 1,
      moving: 1,
      spin: 6,
      kick: 1,
      bound: 0,
    };
    const motion = create_motion(mc, ball, true, COURTS.hard);

    motion.step();
    const { volley } = mc.motion;

    Object.assign(mc, { cnt: 3 });
    Object.assign(ball, { side: 0, ay: -22, up: 4, ...shot });
    motion.step();

    return [volley, mc.motion.cut];
  };

  assert.deepEqual(swing(120, 40), [1, 0]);
  assert.deepEqual(swing(340, 40), [0, 0]);
  assert.deepEqual(swing(120, 0.5), [0, 0]);
  assert.deepEqual(swing(340, 40, { kick: 0.62 }), [0, 1]);
  assert.deepEqual(swing(340, 40, { ay: -12, up: 14 }), [0, 1]);
});

test("a drop shot shows from the start of its swing", () => {
  const cut = (shot, soft) => {
    const mc = {
      vx: 0,
      vy: 340,
      hand: 1,
      stat: 3,
      cnt: 0,
      stroke_type: 1,
      plan: { x: 0, y: -100, shot, soft },
    };
    const ball = {
      vx: 30,
      vy: 300,
      vh: 40,
      ax: 0,
      ay: 15,
      up: 0,
      down: 0,
      side: 1,
      moving: 1,
      spin: 6,
      kick: 1,
      bound: 1,
    };

    create_motion(mc, ball, true, COURTS.hard).step();

    return mc.motion.cut;
  };

  const shot = {
    vx: 30,
    vy: 340,
    vh: 40,
    ax: 0,
    up: 14,
    down: 0,
    bound: 0,
    spin: 6,
    kick: 1,
  };

  assert.deepEqual(
    [
      cut({ ...shot, ay: -12 }),
      cut({ ...shot, ay: -22, up: 4 }),
      cut({ ...shot, ay: -22, up: 4 }, true),
      cut(null),
    ],
    [1, 0, 1, 0],
  );
});

test("a runner swings the arm against the leg of the same side", () => {
  for (const to of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const [a, b] = [1, 7.5].map((frame) => pose_at("right", frame, 0, to)),
      along = ([x, , z = 0]) => x * Math.sin(to) + z * Math.cos(to);

    assert.ok(
      (along(a.fr) - along(b.fr)) * (along(a.r) - along(b.r)) < 0,
      `racket arm ${to}`,
    );
    assert.ok(
      (along(a.fl) - along(b.fl)) * (along(a.l) - along(b.l)) < 0,
      `free arm ${to}`,
    );
  }
});

test("the knees bend for a low ball", () => {
  const hip = (h) => struck("fore", 3, { x: 54, h, z: 15 }).hip[1];

  assert.ok(hip(14) - hip(52) > 10, `${hip(14) - hip(52)}`);
});

test("every stroke shows where its shot goes, from the swing to the finish, and still meets the ball", () => {
  const ways = [
    ["fore", 98],
    ["back2", -98],
    ["back", -98],
  ].flatMap(([label, x]) =>
    ["slide", "dive"].map((save) => [label, x, 30, save]),
  );

  for (const label of [
    "fore",
    "fore_jump",
    "back",
    "back2",
    "fore_volley",
    "back_volley",
    "fore_cut",
    "back_cut",
    "smash",
  ])
    ways.push([
      label,
      label.startsWith("back") ? -54 : 54,
      label === "smash" ? 160 : 50,
    ]);

  for (const [label, x, h, save] of ways) {
    const at = (frame, aim) =>
      struck(
        label,
        frame,
        {
          x,
          h,
          z: 15,
          save,
        },
        aim,
      );
    const name = `${label} ${save ?? ""}`,
      hand = ({ r, chest }) => Math.atan2(r[0] - chest[0], r[2] - chest[2]);
    const apart = (a, b) =>
      Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    assert.ok(
      at(1.5, 0.6).twist - at(1.5, -0.6).twist > 0.35 &&
        apart(hand(at(1.2, 0.6)), hand(at(1.2, -0.6))) > 0.4,
      `${name}: the swing`,
    );
    assert.ok(
      at(6, 0.6).twist - at(6, -0.6).twist > 0.6 &&
        apart(hand(at(6, 0.6)), hand(at(6, -0.6))) > 0.3,
      `${name}: the finish`,
    );
    assert.ok(
      Math.hypot(...at(3, 0.6).r.map((v, i) => v - at(3, 0).r[i])) < 7,
      `${name}: the hit`,
    );

    for (let f = 1; f < 21; f += 0.1)
      for (const joint of ["chest", "r", "l"]) {
        const [a, b] = [at(f, -0.6)[joint], at(f + 0.1, -0.6)[joint]];

        assert.ok(
          Math.hypot(...a.map((v, i) => v - b[i])) < 8,
          `${name} ${joint} jumps at ${f}`,
        );
      }
  }
});

test("the body faces the way the ball comes from until the hit, on both ends of the court, also for a left-hander", () => {
  for (const label of ["fore", "back2", "fore_volley", "smash"]) {
    const at = (frame, from) =>
      swing(label, frame, { from: from }, { aim: 0.4 });

    assert.ok(at(1, 0.6).twist - at(1, -0.6).twist > 0.6, label);
    assert.deepEqual([at(3, 0.6).r, at(5, 0.6)], [at(3, 0).r, at(5, 0)], label);
  }

  for (const near of [true, false])
    for (const hand of [1, -1])
      for (const ax of [5, -5]) {
        const mc = { vx: 0, vy: near ? 340 : -340, hand, stat: 1, cnt: 0 };
        const ball = {
          vx: -ax * 6,
          vy: near ? 230 : -230,
          vh: 30,
          ax,
          ay: near ? 18 : -18,
          up: 3,
          down: 0,
          side: near ? 1 : 0,
          moving: 1,
          spin: 6,
          kick: 1,
          bound: 1,
        };
        const motion = create_motion(mc, ball, near, COURTS.hard);

        for (let i = 0; i < 4; i++) motion.step();
        assert.equal(
          Math.sign(mc.motion.from),
          Math.sign(-ax) * hand * (near ? 1 : -1),
        );
      }
});

test("every player has a celebration, which ends with both feet on the ground", () => {
  for (const { name, look } of ROSTER) {
    assert.ok(CHEERS[look.cheer], `${name}: ${look.cheer}`);

    for (let frame = 1; frame < 100; frame += 0.5) {
      const pose = pose_at(look.cheer, frame, frame);

      for (const joint of ["hip", "chest", "fr", "fl", "r", "l"])
        assert.ok(
          pose[joint].every(Number.isFinite),
          `${look.cheer} ${joint} at ${frame}`,
        );
      assert.ok(
        pose.fr[1] < -5 && pose.fl[1] < -5,
        `${look.cheer} at ${frame}`,
      );
      if (frame > 60)
        assert.deepEqual([pose.fr[1], pose.fl[1]], [-6.2, -6.2], look.cheer);
    }
  }
});

test("no two players have the same face or the same kit", () => {
  const faces = ROSTER.map(({ look }) => JSON.stringify(look.face)),
    kits = ROSTER.map(({ outfit, shorts, skirt, look }) =>
      [outfit, shorts, skirt, look.top, look.print].join(),
    );

  assert.ok(ROSTER.every(({ look }) => look.face));
  for (const list of [faces, kits])
    assert.equal(new Set(list).size, ROSTER.length);
});

test("a runner carries the racket hand by the side, where the forearm can point the racket the way of the run", () => {
  for (const to of [0, Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI])
    for (let frame = 1; frame < 14; frame += 1) {
      const { r, chest, twist, grip, tuck } = pose_at("right", frame, 0, to);
      const out = [
        r[0] - chest[0] - 12 * Math.cos(twist),
        r[2] - chest[2] + 12 * Math.sin(twist),
      ]; // from the shoulder

      assert.ok(
        out[0] * Math.sin(to) + out[1] * Math.abs(Math.cos(to)) > 6,
        `${to} ${frame}`,
      );
      assert.deepEqual([grip, tuck], [1, 1]);
    }
});

test("a forehand drive is hit with the legs, and moves smoothly", () => {
  for (const label of ["fore", "fore_lasso", "fore_jump", "fore_wide"]) {
    const at = (frame) => struck(label, frame, { x: 54, h: 50, z: 14 });

    // The lasso gets its force from the arm, which whips over the head.
    if (label !== "fore_lasso")
      assert.ok(
        at(1).hip[1] - at(7).hip[1] > 10 && at(7).fr[1] < -12,
        `${label}: the legs drive up`,
      );

    for (let f = 1; f < 21; f += 0.1)
      for (const joint of ["hip", "chest", "r", "l", "fr", "fl"]) {
        assert.ok(
          Math.hypot(...at(f)[joint].map((v, i) => v - at(f + 0.1)[joint][i])) <
            5,
          `${label} ${joint} jumps at ${f}`,
        );
      }
  }
});

test("a player who is tired, or whose toss clip has ended, goes on without a jump", (t) => {
  let now = 0;

  t.mock.method(performance, "now", () => now);
  const drawing = { _sprite: {}, _currentframe: 1, _playing: true };
  const clip = {
    hand: 1,
    act: { weary: 1 },
    _currentframe: 1,
    _sprite: { labels: { wait: 1, left: 2, toss: 3 } },
    _children: new Map([[1, drawing]]),
  };
  const figure = create_figure(clip, ROSTER[0], { back: true });
  let last = null;

  const show = (way, joint, most) => {
    now += 1000 / 120;
    const { pose } = figure.plan([1, 0, 0, 1, 0, 0], way).how[4];

    if (last)
      assert.ok(
        Math.hypot(...pose[joint].map((v, i) => v - last[joint][i])) < most,
        `${joint} jumps at ${now}: ${Math.hypot(...pose[joint].map((v, i) => v - last[joint][i]))}`,
      );
    last = pose;
  };

  for (let i = 0; i < 80; i++) show(1, "chest", 2.5);
  assert.ok(last.nod > 0.3); // tired by now
  clip._currentframe = 2;
  for (let i = 0; i < 40; i++) show(1, "chest", 2.5);
  clip._currentframe = 3;
  clip.act = null;

  // Four pictures a step, and the clip stops as it comes to its last frame.
  for (let step = 1; step < 12; step++)
    for (let part = 1; part <= 4; part++) {
      Object.assign(drawing, {
        _currentframe: Math.min(8, step),
        _playing: step < 8,
      });
      show(part / 4, "r", 5);
    }
});

test("a racket goes back round the front of a runner, not through the chest", () => {
  for (const [label, way] of [
    ["left", 1],
    ["right", -1],
  ])
    for (let frame = 1; frame < 13; frame++)
      for (let k = 0; k <= 1; k += 0.05) {
        const { r, chest } = prepare(
          pose_at(label, frame),
          { ready: way * k },
          "back2",
        );

        assert.ok(
          Math.hypot((r[0] - chest[0]) / 13, (r[2] - chest[2]) / 10) > 0.7,
          `${label} ${frame} ${k}`,
        );
      }
});

test("a forehand drive is as strong on a low ball hit straight ahead, the most usual one", () => {
  for (const label of ["fore", "fore_jump", "fore_wide"]) {
    const at = (frame, aim = 0) =>
      struck(
        label,
        frame,
        {
          x: 50,
          h: 18,
          z: 14,
        },
        aim,
      );

    assert.ok(at(3).hip[1] - at(7).hip[1] > 15, `${label}: the legs drive up`);
    assert.ok(
      strings(at(10))[0] < at(10).chest[0] - 25,
      `${label}: the racket ends over the other shoulder`,
    );

    for (const aim of [-0.7, 0, 0.7])
      for (let f = 3; f < 14; f += 0.25) {
        const { r, chest } = at(f, aim);

        assert.ok(
          Math.hypot(r[0] - chest[0], r[1] - chest[1] + 20, r[2] - chest[2]) >
            10,
          `${label}: the hand is in the face at ${f}, ${aim}`,
        );
      }

    for (const aim of [-0.4, 0, 0.5])
      for (let f = 1; f < 21; f += 0.1)
        for (const joint of ["hip", "chest", "r", "l", "fr", "fl"]) {
          assert.ok(
            Math.hypot(
              ...at(f, aim)[joint].map(
                (v, i) => v - at(f + 0.1, aim)[joint][i],
              ),
            ) < (joint === "r" ? 6 : 5),
            `${label} ${joint} jumps at ${f}`,
          ); // the hand is fastest just after the hit
        }
  }
});

test("the arm does not fold up in front of the chest after a forehand", () => {
  for (const label of [
    "fore",
    "fore_jump",
    "fore_wide",
    "fore_cut",
    "fore_volley",
  ])
    for (const aim of [-0.4, 0, 0.5])
      for (const h of [18, 50])
        for (const f of [5, 6, 7]) {
          const { r, chest, twist } = struck(
            label,
            f,
            {
              x: 60,
              h,
              z: 14,
            },
            aim,
          );
          const arm = Math.hypot(
            r[0] - chest[0] - 11.4 * Math.cos(twist),
            r[1] - chest[1] - 1.6,
            r[2] - chest[2] + 11.4 * Math.sin(twist),
          );

          assert.ok(arm > 14, `${label} ${aim} ${h}: ${arm} at ${f}`);
        }
});

test("after a forehand dive the racket lies out past the head, not over the face", () => {
  for (const f of [5, 6, 9]) {
    const { r, chest } = struck("fore", f, {
      x: 98,
      h: 30,
      z: 15,
      save: "dive",
      dive: 1,
    });

    assert.ok(r[0] - chest[0] > 28, `${f}: ${r[0] - chest[0]}`);
  }
});

test("after a lasso forehand the hand comes down beside the face, not over it", () => {
  for (const aim of [0, 0.4])
    for (let f = 7; f <= 12; f += 0.5) {
      const { r, chest } = struck(
        "fore_lasso",
        f,
        { x: 60, h: 45, z: 14 },
        aim,
      );

      assert.ok(
        r[0] - chest[0] > 9 || r[1] - chest[1] > -10,
        `${aim}: ${r[0] - chest[0]} at ${f}`,
      );
    }
});

test("a smash reaches a ball that is high or far out, with a jump that a person can make", () => {
  for (const x of [20, 40, 62])
    for (const h of [190, 230])
      assert.ok(struck("smash", 3, { x, h, z: 0 }).fr[1] > -45, `${x}, ${h}`);

  for (const x of [20, 40, 62])
    for (const h of [135, 150, 170]) {
      const { r, turn, tip } = struck("smash", 3, {
          x,
          h,
          z: 0,
        }),
        long = 39.6 / Math.hypot(1, tip);
      const off = Math.hypot(
        r[0] + long * Math.sin(turn) - x,
        long * Math.cos(turn) - r[1] - h,
      );

      assert.ok(off < 14, `${x}, ${h}: ${off}`);
    }
});

test("the four forehands can be told apart, straight ahead and across the court", () => {
  for (const aim of [0, -0.5]) {
    const at = (label, frame) =>
      struck(
        label,
        frame,
        {
          x: 50,
          h: 18,
          z: 14,
        },
        aim,
      );
    const ends = (label) => at(label, 10).chest[1] + strings(at(label, 10))[1]; // how far above the chest the racket ends
    const off = (label) =>
      -6.2 - Math.max(at(label, 7).fr[1], at(label, 7).fl[1]); // how high the lower foot is

    assert.ok(
      ends("fore_wide") < 0 && ends("fore") > 20,
      `${aim}: a wide one ends low, ${ends("fore_wide")}, and the usual one high, ${ends("fore")}`,
    );
    assert.ok(
      off("fore_jump") > 15 &&
        off("fore_jump") > off("fore") + 10 &&
        off("fore_jump") > off("fore_wide") + 10,
      `${aim}: a jump is high, ${off("fore_jump")}`,
    );
    assert.ok(
      at("fore_lasso", 7).r[1] < at("fore_lasso", 7).chest[1] - 24,
      `${aim}: a lasso goes over the head`,
    );
  }
});

test("the hand comes into a forehand round the front of the chest, also when the racket was ready for a backhand", (t) => {
  let clock = 0,
    swings = 0;

  t.mock.method(performance, "now", () => clock);

  for (const n of [0, 1, 2, 3]) {
    const court = Object.values(COURTS)[n],
      random = seeded(n + 1),
      who = [ROSTER[2 * n], ROSTER[2 * n + 1]].map((player) => ({
        ...player,
        skills: player.sets[court.surface],
      }));
    const { movie, step } = bot_match(
        structuredClone(game),
        { players: who, court, opponent: "hard" },
        { random, slowness: 4, app: { random } },
      ),
      clips = [movie.root.mcPlayer0, movie.root.mcPlayer1];
    const figures = clips.map((clip, i) =>
      create_figure(clip, who[i], {
        back: i === 0,
        ground: "#888888",
        ball: movie.root.mcBall,
      }),
    );

    for (let i = 0; i < 700; i++) {
      step();

      for (const part of [0.25, 0.5, 0.75, 1]) {
        clock += 1000 / 120;
        figures.forEach((figure, k) => {
          const { pose } = figure.plan([1, 0, 0, 1, 0, 0], part).how[4],
            [x, , z = 0] = pose.r.map((v, axis) => v - (pose.chest[axis] ?? 0));

          if (animation(clips[k]) !== "fore" || !pose.effort) return;
          swings++;
          assert.ok(
            Math.hypot(x, z) > 6,
            `${who[k].name} ${n} ${i} ${part}: ${x}, ${z}`,
          );
        });
      }
    }
  }

  assert.ok(swings > 100, "there were forehands");
});

test("the free hand catches the racket at the end of a forehand, and the racket goes on from the arm as a server takes it back", () => {
  for (const label of ["fore", "fore_jump", "fore_wide"])
    for (const aim of [-0.5, 0, 0.5])
      assert.equal(swing(label, 10, { aim, from: 0 }).both, 1, label);
  const { r, chest, twist, turn, tip } = pose_at("toss", 4),
    long = Math.hypot(1, tip);
  const arm = [
      r[0] - chest[0] - 12 * Math.cos(twist),
      r[1] - chest[1],
      r[2] - (chest[2] ?? 0) + 12 * Math.sin(twist),
    ],
    racket = [Math.sin(turn) / long, -Math.cos(turn) / long, tip / long];

  assert.ok(
    arm.reduce((sum, v, i) => sum + v * racket[i], 0) / Math.hypot(...arm) >
      0.9,
  );
});

test("the arm holds the racket as a real wrist could, all through every stroke", () => {
  fake_canvas();
  let bad = 0,
    all = 0;

  for (const label of [
    "fore",
    "fore_jump",
    "fore_wide",
    "fore_lasso",
    "fore_cut",
    "back",
    "back_cut",
    "back2",
    "back2_jump",
    "smash",
    "toss",
    "strike",
    "wait",
  ])
    for (let f = 1; f < 18; f += 0.5) {
      const m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
        [
          {
            grip: { shoulder, elbow, along, shaft, palm, side },
          },
        ] = render_sheet([
          { m, how: [0, 0, 100, ROSTER[0], { pose: pose_at(label, f) }] },
        ]).figures;

      all++;
      if (strain(unit(sub(elbow, shoulder)), along, shaft, palm, side) > 0.1)
        bad++; // some 18 degrees too far
    }

  assert.ok(bad / all < 0.05, `${bad} of ${all} moments`);
});

test("the legs are long enough for every step of a run", () => {
  for (const label of ["left", "right"])
    for (let f = 1; f < 14; f += 0.25) {
      const pose = pose_at(label, f);

      for (const foot of [pose.fr, pose.fl])
        assert.ok(
          Math.hypot(...[0, 1, 2].map((i) => foot[i] - (pose.hip[i] ?? 0))) <
            38.4,
          `${label} ${f}`,
        );
    }
});
