import assert from 'node:assert/strict';
import { test } from 'node:test';
import { create_clock } from '../src/clock.js';

function steps_in(ticks, interval) {
  const clock = create_clock();
  let steps = clock(0);
  for (let i = 1; i <= ticks; i++) steps += clock(i * interval);
  return steps;
}

test('one second is 30 steps at any refresh rate', () => {
  for (const hz of [60, 75, 120, 144, 240]) assert.equal(steps_in(hz, 1000 / hz), 30, `${hz} Hz`);
});

test('at 60 Hz there is a step on every second tick, even when ticks jitter', () => {
  const clock = create_clock();
  clock(0);
  const steps = Array.from({ length: 20 }, (_, i) => clock((i + 1) * (1000 / 60) + (i % 3) - 1));
  assert.deepEqual(steps, Array.from({ length: 20 }, (_, i) => i % 2));
});

test('a ten-second pause is dropped, not replayed', () => {
  const clock = create_clock();
  clock(0);
  assert.ok(clock(10_000) <= 1);
  assert.equal(clock(10_034), 1);
});

test('part() runs from 0 to 1 between two steps and never leaves that range', () => {
  const clock = create_clock();
  clock(0);
  const parts = [];
  for (let now = 8; now < 400; now += 8) {
    clock(now);
    parts.push(clock.part());
  }
  assert.ok(parts.every((part) => part >= 0 && part <= 1));
  assert.ok(Math.min(...parts) < 0.1 && Math.max(...parts) > 0.7);
});
