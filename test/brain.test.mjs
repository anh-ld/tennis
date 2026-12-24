import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBrain, flight, next_level, strength } from '../src/brain.js';
import { COURTS } from '../src/players.js';

const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const brain = (level = 6, style) => createBrain({ level, style, court: COURTS.hard, random: seeded(5) });

// A hit from the middle of its baseline, a little simpler than the match's own.
const try_shot = (x, y, pace) => {
  const [vx, vy, vh] = [0, -360, 40];
  const steps = Math.hypot(x - vx, y - vy) / (23 * pace);
  return { vx, vy, vh, down: 0, spin: 6, kick: 1, ax: (x - vx) / steps, ay: (y - vy) / steps, up: ((steps * (steps - 1) * 0.8) / 2 - vh) / steps };
};
const you = (change) => ({ vx: 0, vy: 380, moving: 0, foot: 7.5, weak: 0, ...change });
const shots = (mind, setup, n = 200) => Array.from({ length: n }, () => mind.aim({ spread: 0.8, try_shot, ...setup }));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('it hits into the open court, and the stronger it is the more often', () => {
  const open = (level) => shots(brain(level), { you: you({ vx: -140 }) }).filter(({ x }) => x > 20).length;
  assert.ok(open(6) > 120, `${open(6)}`);
  assert.ok(open(6) >= open(4), [open(6), open(4)].join());
});

test('it goes for your weaker side, most of all with a style for it', () => {
  const x = (style, weak) => mean(shots(brain(6, style), { you: you({ weak }) }).map((shot) => shot.x));
  assert.ok(x({}, -1) < x({}, 1));
  assert.ok(x({ backhand: 1 }, -1) < x({}, -1));
});

test('it plays drop shots when you stand far back, and lobs when you are at the net', () => {
  const kinds = (setup, style) => shots(brain(6, style), { you: you(setup) }).map(({ kind }) => kind);
  assert.ok(kinds({ vy: 420 }, { drop: 1 }).includes('drop'));
  assert.ok(kinds({ vy: 100 }).includes('lob'));
  assert.ok(!kinds({ vy: 380 }).includes('lob'));
});

test('it learns where you like to hit and to serve, and leans that way', () => {
  const moves = (times) => {
    const mind = brain();
    for (let i = 0; i < times; i++) {
      mind.watch(you(), -150);
      mind.watch(you(), -20, 1); // the right part of the left service box
    }
    return { x: mind.stand({ you: you(), foot: 3, speed: 30, at_net: 0 }).x, lean: mind.lean(1), saw: mind.watch(you(), -150) };
  };
  const [learned, fresh] = [moves(8), moves(0)];
  assert.ok(learned.x < fresh.x, `${learned.x} ${fresh.x}`);
  assert.ok(learned.lean > 15 && learned.saw);
  assert.deepEqual([fresh.lean, fresh.saw], [0, false]);
});

test('being stretched, rushed or tired costs it its aim', () => {
  const calm = { stretch: 0, late: 0, tired: 0 };
  for (const level of [4, 6, 8, 10]) {
    const { strain } = brain(level);
    assert.equal(strain(calm), 1);
    for (const key of Object.keys(calm)) assert.ok(strain({ ...calm, [key]: 1 }) > 1.15, `${level} ${key}`);
  }
});

test('its serves stay mixed: no third of the box gets nearly all or nearly none', () => {
  for (const level of [4, 6, 8, 10]) {
    const counts = [0, 0, 0];
    for (const { x } of shots(brain(level), { you: you({ vx: 120 }), serve_pos: 1 }, 600)) counts[Math.min(2, Math.max(0, Math.floor(x / 60)))]++;
    assert.ok(counts.every((n) => n > 60 && n < 420), `${level}: ${counts}`);
  }
});

test('it runs to where the ball can be hit, and sees a ball that lands out', () => {
  const mind = brain();
  const me = { vx: 0, vy: -370 };
  const from_you = (x, y) => {
    const steps = Math.hypot(x, y - 360) / 23;
    return { vx: 0, vy: 360, vh: 40, down: 0, spin: 6, kick: 1, ax: x / steps, ay: (y - 360) / steps, up: ((steps * (steps - 1) * 0.8) / 2 - 40) / steps };
  };
  const wide = mind.chase({ ball: from_you(120, -300), me, foot: 7, reach: 50, fore: -1 });
  assert.ok(wide.x > 60 && wide.y < -300, JSON.stringify(wide));
  const out = mind.chase({ ball: from_you(0, -400), me, foot: 7, reach: 50, fore: -1 });
  assert.ok(out.landing.vy < -380);
  assert.ok(flight(from_you(0, -300), COURTS.clay).some((p) => p.bounce));
});

test('every level is at least as sharp as the one below, and Auto follows the results from 1 to 10', () => {
  for (let level = 2; level <= 10; level++) {
    const [below, now] = [strength(level - 1), strength(level)];
    for (const key of ['react', 'blur', 'serve_blur', 'edge', 'errors']) assert.ok(now[key] <= below[key], `${key} at ${level}`);
  }
  assert.deepEqual([[3, 0], [3, 2], [1, 3], [0, 3]].map((score) => next_level(5, score)), [7, 6, 4, 3]);
  assert.deepEqual([next_level(10, [3, 0]), next_level(1, [0, 3])], [10, 1]);
});
