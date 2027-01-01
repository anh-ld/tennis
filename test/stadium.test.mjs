import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS } from "../src/courts.js";
import { create_stadium } from "../src/match/stadium.js";
import { on_match_point } from "../src/match/states.js";

const match = (change) => ({
  play_result: 0,
  play_winner: -1,
  rally_cnt: 0,
  gpoint: [0, 0],
  point: [0, 0],
  ...change,
});
const stadium = (t, effects = true, day = "2026-09-03") =>
  create_stadium({
    t,
    effects,
    court: COURTS.clay,
    kits: ["#ffffff", "#e8543f"],
    signs: ["PARIS", "A", "B", "C"],
    day,
  });

const run = (place, steps) => {
  for (let i = 0; i < steps; i++) place.step();
};

const up = (place, fan_of) =>
  Math.max(
    ...place.fans.filter((fan) => fan.fan_of === fan_of).map(place.rise),
  );

test("fans of the player who won the point jump, and the other fans stay down", () => {
  const t = match();
  const place = stadium(t);

  run(place, 5);
  assert.equal(up(place, 0), 0);
  Object.assign(t, { play_winner: 0, rally_cnt: 6 });
  place.result();
  run(place, 5);
  assert.ok(up(place, 0) > 0.9);
  assert.equal(up(place, 1), 0);
  run(place, 100);
  assert.equal(up(place, 0), 0);
});

test("nobody in the stands moves during a point, however long or important", () => {
  const place = stadium(
    match({ rally_cnt: 30, gpoint: [2, 0], point: [3, 0] }),
  );

  run(place, 50);
  assert.ok(place.fans.every((fan) => place.rise(fan) === 0 && !fan.flash));
});

test("a won game starts a wave that passes and ends", () => {
  const t = match();
  const place = stadium(t);

  run(place, 1);
  place.game();
  run(place, 30);
  const standing = place.fans.filter((fan) => place.rise(fan) > 0.4).length;

  assert.ok(standing > 0 && standing < place.fans.length / 3, `${standing}`);
  run(place, 80);
  assert.ok(place.fans.every((fan) => place.rise(fan) === 0));
});

test("match point is one point from the last game, and not at deuce", () => {
  const at = (gpoint, point) => on_match_point(match({ gpoint, point }));

  assert.deepEqual(
    [
      at([2, 0], [3, 1]),
      at([0, 2], [2, 3]),
      at([2, 0], [3, 3]),
      at([1, 0], [3, 0]),
      at([2, 0], [1, 3]),
    ],
    [true, true, false, false, false],
  );
});

test("with effects off nobody moves", () => {
  const t = match();
  const place = stadium(t, false);

  Object.assign(t, { play_winner: 0, rally_cnt: 9 });
  place.result();
  run(place, 5);
  assert.ok(place.fans.every((fan) => place.rise(fan) === 0 && !fan.flash));
});

test("one fan is for Vietnam, many are on its National Day, and all are after the secret word", () => {
  const place = (day) => stadium(match(), true, day);
  const count = ({ fans }) =>
    fans.filter(({ shirt }) => shirt === "#da251d").length;
  const share = (it) => count(it) / it.fans.length;
  const usual = place("2026-09-03"),
    feast = place("2026-09-02");

  assert.equal(count(usual), 1);
  assert.ok(share(feast) > 0.3 && share(feast) < 0.4);
  usual.all_for_vietnam();
  assert.equal(share(usual), 1);
});
