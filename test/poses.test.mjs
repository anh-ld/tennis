import assert from 'node:assert/strict';
import { test } from 'node:test';
import { animation } from '../src/figures.js';
import { pose_at } from '../src/poses.js';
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
  for (const label of ['fore', 'back', 'smash', 'toss']) for (let f = 1; f < 21; f += 0.1) assert.ok(far(pose_at(label, f), pose_at(label, f + 0.1)) < 3, `${label} ${f}`);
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
