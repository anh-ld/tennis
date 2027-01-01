import assert from "node:assert/strict";
import { test } from "node:test";
import { line_call } from "../src/match/reasons.js";
import {
  aim,
  ANGLES,
  cheer_at,
  direct,
  place,
  place_review,
} from "../src/match/tv.js";

// A film of a point: who hit at which step, and when it was decided.
const film_of = (hits, over, length) =>
  Array.from({ length }, (_, i) => {
    const so_far = hits.filter(([at]) => at <= i);

    return {
      count: so_far.length,
      side: so_far.at(-1)?.[1] ?? 1,
      result: i >= over ? 2 : 0,
    };
  });

test("the replay shows the winner's last hit and how the point ended, and a match point from more angles", () => {
  const film = film_of(
    [
      [10, 1],
      [40, 0],
      [70, 1],
      [100, 0],
    ],
    125,
    170,
  );
  const mine = direct(film, false, 0);

  assert.equal(mine.last, 100);
  assert.equal(mine.cuts[0].start, 64);
  assert.ok(mine.cuts.at(-1).end >= 125 && mine.cuts.at(-1).end < 140);
  mine.cuts
    .slice(1)
    .forEach(({ start }, i) => assert.equal(start, mine.cuts[i].end));
  assert.equal(direct(film, false, 1).last, 70); // the other one hit out
  assert.ok(direct(film, true, 0).cuts.length > mine.cuts.length);
  assert.equal(direct(film_of([], 5, 60), false, 0), null);
  assert.equal(direct(film_of([[10, 1]], 20, 60), false, 0).last, 10); // the winner never hit
});

test("a replay stops soon after the point is decided, and never runs long", () => {
  for (const [name, decided, end] of [
    ["just inside the limit", 37, 41],
    ["at the limit", 38, 42],
    ["just past the limit", 39, 42],
  ]) {
    assert.equal(
      direct(
        film_of(
          [
            [10, 1],
            [60, 0],
          ],
          60 + decided,
          170,
        ),
        false,
        0,
      ).cuts.at(-1).end - 60,
      end,
      name,
    );
  }
});

test("a replay of an ace starts within the film", () => {
  for (const hit of [1, 5, 12]) {
    const { cuts } = direct(film_of([[hit, 0]], hit + 20, 80), true, 0);

    assert.deepEqual(
      cuts.map(({ angle }) => angle),
      ["behind", "facing", "close"],
      `hit at ${hit}`,
    ); // no shot before it to show
    for (const { angle, start, end } of cuts)
      assert.ok(
        start >= 0 && end > start,
        `hit at ${hit}, ${angle}: ${start} to ${end}`,
      );
  }
});

test("the camera stays inside the stadium and clear of the hitter", () => {
  for (const way of [1, -1])
    for (const x of [-250, 0, 250])
      for (const y of [60, 360, 420])
        for (const ball of [
          { x: -200, y: -300, h: 0 },
          { x: 90, y: 250, h: 120 },
        ]) {
          for (const angle of ["net", "behind", "facing", "close"]) {
            const { from, to } = place(angle, {
              hitter: { x, y: way * y },
              ball,
              way,
              back: 420,
            });

            assert.ok(
              Math.abs(from[0]) < 330 && from[1] > 0 && Math.abs(from[2]) < 620,
              `${angle} ${from}`,
            );
            assert.ok(
              Math.hypot(from[0] - x, from[2] - way * y) > 70,
              `${angle} ${from} ${x} ${way * y}`,
            );
            assert.ok(Math.hypot(from[0] - to[0], from[2] - to[2]) > 20);
          }
        }
});

test("a line call goes by the nearest line, for both sides and for a serve", () => {
  assert.deepEqual(line_call({ vx: 183, vy: -100, side: 0 }, false, 1), {
    by: -3,
    away: [1, 0],
  });
  assert.deepEqual(line_call({ vx: 20, vy: -358, side: 0 }, false, 1), {
    by: 2,
    away: [0, -1],
  });
  assert.deepEqual(line_call({ vx: -20, vy: 364, side: 1 }, false, 1), {
    by: -4,
    away: [0, 1],
  });
  assert.deepEqual(line_call({ vx: 3, vy: -150, side: 0 }, true, 1), {
    by: -3,
    away: [1, 0],
  }); // over the middle line
  assert.equal(line_call({ vx: 0, vy: 50, side: 0 }, false, 1), null); // in the net
});

test("the closer look stays inside the stadium", () => {
  for (const [x, y, away] of [
    [186, 100, [1, 0]],
    [-186, -350, [-1, 0]],
    [170, 366, [0, 1]],
    [0, -366, [0, -1]],
  ])
    for (const near of [0, 1]) {
      const { from } = place_review({ x, y }, away, near);

      assert.ok(
        Math.abs(from[0]) < 330 && from[1] > 20 && Math.abs(from[2]) < 620,
        `${from}`,
      );
    }
});

test("the cameras of the replay screen keep their place, and the winner of the point stays in the picture", () => {
  for (const camera of Object.keys(ANGLES))
    for (const way of [1, -1])
      for (const wide of [0.46, 1.4, 1.8]) {
        const places = new Set();

        for (const x of [-250, 0, 250])
          for (const y of [60, 250, 420])
            for (const ball of [
              { x: -200, y: -300, h: 0 },
              { x: 180, y: 350, h: 60 },
            ]) {
              const star = { x, y: way * y },
                { from, to, zoom } = aim(camera, {
                  star,
                  way,
                  near: way > 0 ? star : { x: 0, y: 380 },
                  ball,
                  wide,
                });

              places.add(from.join());
              const turned = ([a, , b]) =>
                  Math.atan2(a - from[0], (from[2] - b) * way),
                off = Math.abs(turned([star.x, 0, star.y]) - turned(to));

              assert.ok(
                Math.min(off, 2 * Math.PI - off) < Math.atan(wide / 2 / zoom),
                `${camera} ${way} ${wide}: ${x}, ${y}`,
              );
            }

        assert.equal(places.size, 1);
      }
});

test("in a replay the fans of the winner jump when the point is won, and then sit down again", () => {
  const film = Array.from({ length: 100 }, (_, i) => ({
    won: i < 30 ? -1 : 1,
  }));

  assert.equal(cheer_at(film, 29).much, 0);
  assert.equal(cheer_at(film, 40).much, 1);
  assert.equal(cheer_at(film, 40).whom, 1);
  assert.equal(cheer_at(film, 80).much, 0);
});
