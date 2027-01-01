import assert from "node:assert/strict";
import { test } from "node:test";
import {
  create_adaptive_watch,
  create_clock,
  create_thinner,
} from "../src/clock.js";

function steps_in(ticks, interval) {
  const clock = create_clock();
  let steps = clock(0);

  for (let i = 1; i <= ticks; i++) steps += clock(i * interval);

  return steps;
}

test("one second is 30 steps at any refresh rate", () => {
  for (const hz of [60, 75, 120, 144, 240])
    assert.equal(steps_in(hz, 1000 / hz), 30, `${hz} Hz`);
});

test("at 60 Hz there is a step on every second tick, even when ticks jitter", () => {
  const clock = create_clock();

  clock(0);
  const steps = Array.from({ length: 20 }, (_, i) =>
    clock((i + 1) * (1000 / 60) + (i % 3) - 1),
  );

  assert.deepEqual(
    steps,
    Array.from({ length: 20 }, (_, i) => i % 2),
  );
});

test("a ten-second pause is dropped, not replayed", () => {
  const clock = create_clock();

  clock(0);
  assert.ok(clock(10_000) <= 1);
  assert.equal(clock(10_034), 1);
});

test("part() runs from 0 to 1 between two steps and never leaves that range", () => {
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

// What happens to a device whose pictures take this many ms at [ms, time since the last one].
const watched = (...parts) => {
  const events = [];
  const watch = create_adaptive_watch({
    on_antialias_off: () => events.push("aa_off"),
    on_cap_60: () => events.push("cap_60"),
  });

  for (const [ms, gap, pictures = 60] of parts)
    for (let i = 0; i < pictures; i++)
      watch(typeof ms === "function" ? ms(i) : ms, gap);

  return events;
};

test("a slow device gets rough edges first, and then 60 pictures a second on a fast screen", () => {
  assert.deepEqual(watched([3, 8.33, 300]), []);
  assert.deepEqual(watched([3, 8.33], [7.2, 8.33]), ["aa_off"]);
  assert.deepEqual(watched([3, 8.33], [7.2, 8.33, 300]), ["aa_off", "cap_60"]);
  assert.deepEqual(
    watched([(i) => (i % 3 ? 4 : 30), 16.67, 300]),
    [],
    "some long ones are fine",
  );
  assert.deepEqual(
    watched([14, 16.67, 300]),
    ["aa_off"],
    "a normal screen has nothing to cap",
  );
});

test("a fast screen that misses pictures is not taken for a slow one", () => {
  for (const ms of [9, 13])
    assert.deepEqual(
      watched([3, 8.33], [ms, 16.67, 300]),
      ["aa_off", "cap_60"],
      `${ms} ms`,
    );
});

test("a fast screen gets about 60 pictures a second, and a normal one all of them", () => {
  const drawn = (hz) => {
    const wanted = create_thinner();

    return Array.from({ length: hz }, (_, i) => wanted((i * 1000) / hz)).filter(
      Boolean,
    ).length;
  };

  assert.deepEqual(
    [30, 60, 75, 90, 120, 144].map(drawn),
    [30, 60, 75, 90, 60, 72],
  );
});
