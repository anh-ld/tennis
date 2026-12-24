import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClock } from '../src/clock.js';

function stepsIn(ticks, interval) {
  const clock = createClock();
  let steps = clock(0);
  for (let i = 1; i <= ticks; i++) steps += clock(i * interval);
  return steps;
}

test('one second is 30 steps at any refresh rate', () => {
  for (const hz of [60, 75, 120, 144, 240]) assert.equal(stepsIn(hz, 1000 / hz), 30, `${hz} Hz`);
});

test('at 60 Hz there is a step on every second tick, even when ticks jitter', () => {
  const clock = createClock();
  clock(0);
  const steps = Array.from({ length: 20 }, (_, i) => clock((i + 1) * (1000 / 60) + (i % 3) - 1));
  assert.deepEqual(steps, Array.from({ length: 20 }, (_, i) => i % 2));
});

test('a ten-second pause is dropped, not replayed', () => {
  const clock = createClock();
  clock(0);
  assert.ok(clock(10_000) <= 1);
  assert.equal(clock(10_034), 1);
});
