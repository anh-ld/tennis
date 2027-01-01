import assert from "node:assert/strict";
import { test } from "node:test";
import {
  after_match,
  check_season,
  enter,
  event_of,
  is_over,
  new_cup,
  opponent_of,
  still_in,
} from "../src/cup.js";
import { ROSTER } from "../src/players.js";
import { winner_games } from "../src/score.js";
import { path_of } from "../src/screens/bracket.js";
import { seeded } from "../src/util.js";

const names = ROSTER.map(({ name }) => name);
const half = () => 0.5;
const won = { won: true, low: 1 },
  lost = { won: false, low: 2 };
const play = (cup, ...results) =>
  results.reduce((at, result) => after_match(at, result, half).cup, cup);

test("the draw keeps all 16 players once each, with the chosen one first", () => {
  for (const [i, you] of names.entries()) {
    const { draw } = enter(new_cup(), you, seeded(i + 1));

    assert.equal(draw[0], you);
    assert.deepEqual(new Set(draw), new Set(names));
    assert.equal(draw.length, 16);
  }
});

test("your own result is kept, and half of the players go on", () => {
  const cup = play(new_cup("hard"), won);

  assert.deepEqual(cup.rounds[0][0], { win: 0, lose: 1, low: 1 });
  assert.equal(still_in(cup).length, 8);
  assert.equal(cup.rival, names[1]);
});

test("the one whose set for this court is stronger goes on", () => {
  const total = ({ sets }, surface) =>
    sets[surface].reduce((sum, skill) => sum + skill);
  const [on_hard, on_clay] = ROSTER.flatMap((a) =>
    ROSTER.map((b) => [a, b]),
  ).find(
    ([a, b]) =>
      total(a, "hard") > total(b, "hard") &&
      total(a, "clay") < total(b, "clay"),
  );
  const rest = ROSTER.filter(
    (player) => player !== on_hard && player !== on_clay,
  );
  const draw = [...rest.slice(0, 2), on_hard, on_clay, ...rest.slice(2)].map(
    ({ name }) => name,
  );

  const next = (surface) => {
    const cup = play({ ...new_cup(surface), draw }, won);

    return cup.draw[opponent_of(cup)];
  };

  assert.deepEqual([next("hard"), next("clay")], [on_hard.name, on_clay.name]);
});

test("a loss ends the event, which gets its champion, and the next event has a new draw", () => {
  const { cup, champion } = after_match(play(new_cup(), won), lost, half);

  assert.ok(names.includes(champion) && champion !== names[0]);
  assert.deepEqual(
    [cup.event, cup.titles, cup.rounds, event_of(cup).name, cup.draw[0]],
    [1, [], [], "PARIS", names[0]],
  );
});

test("four wins are a title, and a tournament ends with it", () => {
  const four = [won, won, won, won];

  assert.deepEqual(play(new_cup(), ...four).titles, [0]);
  const tournament = play(new_cup("clay"), ...four);

  assert.deepEqual(
    [is_over(tournament), tournament.titles, tournament.rounds.length],
    [true, [0], 4],
  );
  assert.ok(is_over(play(new_cup("clay"), lost)));
});

test("the lines of two who meet end in one place", () => {
  for (const [a, b, wins] of [
    [0, 1, 1],
    [2, 0, 2],
    [7, 1, 3],
    [8, 13, 3],
  ])
    assert.deepEqual(path_of(a, wins).at(-2)[1], path_of(b, wins).at(-2)[1]);
});

test("a saved season is taken only if it is whole", () => {
  const good = {
    ...play(new_cup(), won, won, won, won, won, won),
    rival: names[3],
  };

  assert.deepEqual([good.event, good.rounds.length], [1, 2]);
  assert.deepEqual(check_season(good), good);
  assert.deepEqual(
    check_season({ ...good, kaisen: 2, surface: undefined }),
    good,
  ); // as saved by an older version
  const { rounds } = good;
  const long = {
    ...good,
    rounds: [rounds[0].with(0, { ...rounds[0][0], low: 3 }), rounds[1]],
  }; // won 5-3

  assert.deepEqual(check_season(long), long);
  const odd = [
    null,
    5,
    {},
    { ...good, event: 4 },
    { ...good, titles: [1] },
    { ...good, titles: "x" },
    { ...good, draw: names.with(2, "NOBODY") },
    { ...good, draw: names.with(2, names[3]) },
    { ...good, rounds: [rounds[0], null] },
    { ...good, rounds: [rounds[0], rounds[0]] },
    { ...good, rounds: [rounds[0].with(1, null), rounds[1]] },
  ];

  for (const saved of odd) assert.equal(check_season(saved), null);
  assert.equal(check_season({ ...good, rival: "NOBODY" }).rival, null);
});

test("a match goes on until someone leads by two games", () => {
  for (const [low, high] of [
    [0, 3],
    [1, 3],
    [2, 4],
    [3, 5],
  ])
    assert.equal(winner_games(low), high);
});
