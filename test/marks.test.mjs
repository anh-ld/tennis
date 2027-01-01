import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS } from "../src/courts.js";
import { create_marks } from "../src/match/marks.js";

const match = () => ({
  mcBall: { bound: 1, _x: 1, _y: 2, ax: 3, ay: 4 },
  ...Object.fromEntries(
    [0, 1].flatMap((i) => [
      [`mcPlayer${i}`, { vx: 0, vy: 0, _x: 0, _y: 0 }],
      [`mcStep${i}`, { gotoAndPlay() {} }],
    ]),
  ),
});

// What marks paints: how often each thing is drawn on its picture.
const painted = (marks) => {
  const drawn = { ellipse: 0, lineTo: 0 };
  const ctx = new Proxy(
    {},
    { get: (_, name) => () => name in drawn && drawn[name]++, set: () => true },
  );
  const before = globalThis.document;

  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  marks.paint(ctx, [1, 0, 0, 1, 0, 0]);
  globalThis.document = before;

  return drawn;
};

test("clay keeps ball marks and slides, grass wears, and hard keeps nothing", () => {
  const left = (court, { bounces, runs }) => {
    const t = match(),
      marks = create_marks(t, court);

    if (bounces) marks.bounced();

    for (let i = 0; i < 10; i++) {
      if (runs && i < 8) t.mcPlayer0.vx += 5; // and stops
      marks.moved();
    }

    const { ellipse, lineTo } = painted(marks);

    return [ellipse > 0, lineTo > 0];
  };

  const both = (court) => [
    left(court, { bounces: true }),
    left(court, { runs: true }),
  ];
  const nothing = [false, false];

  assert.deepEqual(both(COURTS.hard), [nothing, nothing]);
  assert.deepEqual(both(COURTS.clay), [
    [true, false],
    [false, true],
  ]);
  assert.deepEqual(both(COURTS.grass), [nothing, [true, false]]);
});

test("marks do not pile up while nothing is drawn", () => {
  const marks = create_marks(match(), COURTS.clay);

  for (let i = 0; i < 5000; i++) marks.bounced();
  const { ellipse } = painted(marks);

  assert.ok(ellipse > 0 && ellipse <= 1200, `${ellipse}`);
});
