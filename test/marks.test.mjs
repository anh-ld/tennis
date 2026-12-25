import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURTS } from '../src/courts.js';
import { create_marks } from '../src/match/marks.js';

const match = () => ({ mcBall: { bound: 1, _x: 1, _y: 2, ax: 3, ay: 4 }, ...Object.fromEntries([0, 1].flatMap((i) => [[`mcPlayer${i}`, { vx: 0, vy: 0, _x: 0, _y: 0 }], [`mcStep${i}`, { gotoAndPlay() {} }]])) });

// A ball bounces, and one player runs and stops.
const left = (court) => {
  const t = match(), marks = create_marks(t, court);
  marks.bounced();
  for (let i = 0; i < 10; i++) {
    if (i < 8) t.mcPlayer0.vx += 5;
    marks.moved();
  }
  return new Set(marks.waiting().map(({ kind }) => kind));
};

test('clay keeps ball marks and slides, grass wears, and hard keeps nothing', () => {
  assert.deepEqual([COURTS.hard, COURTS.clay, COURTS.grass].map(left), [new Set(), new Set(['ball', 'slide']), new Set(['wear'])]);
});

test('marks do not pile up while nothing is drawn', () => {
  const marks = create_marks(match(), COURTS.clay);
  for (let i = 0; i < 5000; i++) marks.bounced();
  assert.ok(marks.waiting().length <= 600);
});
