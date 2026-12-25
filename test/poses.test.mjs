import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURTS } from '../src/courts.js';
import { animation } from '../src/match/figures.js';
import { create_motion } from '../src/match/motion.js';
import { meet, pose_at, prepare } from '../src/figure/poses.js';
import game from '../assets/game.json';

const { labels } = game.sprites[253];

test('every animation of the match has a pose, at any moment between its frames', () => {
  for (const sprite of [153, 253]) for (const label of Object.keys(game.sprites[sprite].labels)) {
    for (let frame = 0; frame < 22; frame += 0.25) {
      const pose = pose_at(label, frame, 7);
      for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l']) assert.ok(pose[joint].length >= 2 && pose[joint].every(Number.isFinite), `${label} ${frame} ${joint}`);
      assert.ok([pose.turn, pose.head, pose.tip, pose.twist].every(Number.isFinite));
    }
  }
});

test('a figure moves without jumps within a stroke, and over the end of a stride', () => {
  const far = (a, b) => Math.max(...['hip', 'chest', 'fr', 'fl', 'r', 'l'].map((joint) => Math.hypot(...[0, 1, 2].map((i) => (a[joint][i] ?? 0) - (b[joint][i] ?? 0)))));
  for (const label of ['fore', 'back', 'back2', 'smash', 'toss']) for (let f = 1; f < 21; f += 0.1) assert.ok(far(pose_at(label, f), pose_at(label, f + 0.1)) < 3, `${label} ${f}`);
  for (const label of ['left', 'right']) assert.ok(far(pose_at(label, 0), pose_at(label, 13)) < 1e-9, label);
});

test('the ball is met with the racket out to its side, or up high', () => {
  assert.ok(pose_at('fore', 3).r[0] > 20);
  assert.ok(pose_at('back', 3).r[0] < -15);
  assert.ok(pose_at('smash', 3).r[1] < -95);
});

test('the animation is read off the clip as the match left it', () => {
  for (const [label, frame] of Object.entries(labels)) {
    assert.equal(animation({ _currentframe: frame, _sprite: { labels } }), label);
    assert.equal(animation({ _currentframe: frame + 1, _sprite: { labels } }), label);
  }
});

const strings = ({ r, turn, tip }) => {
  const long = Math.hypot(1, tip);
  return [r[0] + (39.6 * Math.sin(turn)) / long, -r[1] + (39.6 * Math.cos(turn)) / long];
};

test('a stroke reaches the ball, near or wide, low or high, with both feet on legs of their own length', () => {
  for (const [label, way] of [['fore', 1], ['back', -1], ['back2', -1]]) for (let far = 45; far <= 105; far += 10) for (let h = 25; h <= 120; h += 15) {
    const ball = { x: way * far, h, z: 15 };
    const pose = meet(pose_at(label, 3), label, 3, ball);
    const [x, y] = strings(pose);
    assert.ok(Math.hypot(x - ball.x, y - h) < 8, `${label} ${far} ${h}: ${x} ${y}`);
    for (let frame = 1; frame <= 21; frame += 0.5) {
      const { hip, fr, fl, chest } = meet(pose_at(label, frame), label, frame, ball);
      for (const [foot, side] of [[fr, 5], [fl, -5]]) assert.ok(Math.hypot(foot[0] - hip[0] - side, foot[1] - hip[1], (foot[2] ?? 0) - (hip[2] ?? 0)) < 42, `${label} ${far} ${h} ${frame}`);
      assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
    }
  }
  assert.ok(meet(pose_at('fore', 3), 'fore', 3, { x: 100, h: 50, z: 15 }).fr[0] > 35); // a long step
});

test('a player at full stretch dives or slides to the ball, and is back on their feet at the end', () => {
  for (const save of ['slide', 'dive']) for (const [label, way] of [['fore', 1], ['fore_jump', 1], ['back', -1], ['back2', -1]]) {
    const at = (frame, far = 98) => meet(pose_at(label, frame), label, frame, { x: way * far, h: 30, z: 15, save });
    assert.deepEqual(at(3, 60), meet(pose_at(label, 3), label, 3, { x: way * 60, h: 30, z: 15 }));
    const [x, y] = strings(at(3));
    assert.ok(Math.hypot(x - way * 98, y - 30) < 8, `${save} ${label}: ${x} ${y}`);
    assert.ok(at(8).hip[1] > -25 && at(20).hip[1] < -36);
    for (let frame = 1; frame <= 21; frame += 0.5) {
      const { hip, fr, fl, chest } = at(frame);
      for (const [foot, side] of [[fr, 5], [fl, -5]]) assert.ok(Math.hypot(foot[0] - hip[0] - side, foot[1] - hip[1], (foot[2] ?? 0) - (hip[2] ?? 0)) < 46, `${save} ${label} ${frame}`);
      assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
    }
  }
});

test('a player runs the way they go, turns to the side the ball comes on, and knows where it will be met', () => {
  const mc = { vx: 0, vy: 340, hand: 1, stat: 1, cnt: 0 };
  const ball = { vx: 50, vy: 40, vh: 40, ax: 0, ay: 20, up: 0, down: 0, side: 1, moving: 1 };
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
  assert.ok(prepare(pose_at('wait', 1), mc.motion.ready, 'back2').twist > 0.6);
  ball.vx = -50;
  for (let i = 0; i < 8; i++) motion.step();
  assert.ok(mc.motion.ready < -0.8);
  Object.assign(mc, { stat: 3, cnt: 0 });
  Object.assign(ball, { spin: 6, kick: 1, bound: 1 });
  motion.step();
  assert.ok(mc.motion.met && mc.motion.x < -90);
  assert.ok(Math.abs(mc.motion.z - 30) < 1); // no further ahead than an arm
});
