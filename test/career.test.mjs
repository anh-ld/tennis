import assert from "node:assert/strict";
import { test } from "node:test";
import { today } from "../src/app.js";
import {
  challenge_of,
  dressed,
  load_career,
  new_career,
  record_match,
  record_title,
  remember,
  rivalry,
  save_career,
} from "../src/career.js";
import { match_words } from "../src/screens/words.js";
import { create_brain } from "../src/match/brain.js";
import { COURTS } from "../src/courts.js";
import { ROSTER } from "../src/players.js";

const side = (change) => ({
  aces: 0,
  faults: 0,
  winners: 5,
  fastest: 180,
  ...change,
});
const match = (change) => ({
  names: ["NADAL", "FEDERER"],
  won: true,
  score: [3, 1],
  you: side(),
  them: side(),
  longest: 6,
  points: 22,
  was_behind: false,
  surface: "clay",
  night: false,
  opponent: "FEDERER",
  their_form: "Normal",
  ...change,
});

test("matches count towards runs, rivals and records, and only a beaten record is news", () => {
  const career = new_career();

  record_match(career, match(), "a");
  assert.deepEqual(
    record_match(career, match({ longest: 9 }), "a").filter((text) =>
      text.startsWith("Record"),
    ),
    ["Record! Longest rally: 9 shots"],
  );
  record_match(career, match({ won: false, score: [0, 3] }), "a");
  assert.deepEqual(
    [
      career.played,
      career.won,
      career.streak,
      career.best_streak,
      career.longest,
    ],
    [3, 2, 0, 2, 9],
  );
  assert.deepEqual(rivalry(career, "FEDERER"), { won: 2, lost: 1 });
  assert.deepEqual(rivalry(career, "OSAKA"), { won: 0, lost: 0 });
});

test("the challenge is the same all day, and is done once a day", () => {
  const days = Array.from({ length: 60 }, (_, i) =>
    today(new Date(2026, 0, i + 1)),
  );

  assert.ok(new Set(days.map((day) => challenge_of(day).text)).size > 5);
  const day = days.find(
    (it) => challenge_of(it).text === "Win a match on clay",
  );
  const career = new_career();

  assert.ok(
    record_match(career, match(), day).includes("Challenge of the day done!"),
  );
  assert.ok(
    !record_match(career, match(), day).includes("Challenge of the day done!"),
  );
  assert.equal(career.challenges, 1);
});

test("outfits open once earned, and that is told once", () => {
  const career = new_career();
  const told = [1, 2, 3, 4].map(() =>
    record_match(career, match(), "a").filter((text) =>
      text.startsWith("New outfit"),
    ),
  );

  assert.deepEqual(told, [[], [], ["New outfit: NIGHT"], []]);
  assert.deepEqual(record_title(career, null, false), ["New outfit: ROYAL"]);
  assert.deepEqual(record_title(career, 3, true), ["New outfit: GOLD"]);
  assert.deepEqual(
    [career.cups, career.titles, career.slams],
    [1, [0, 0, 0, 1], 1],
  );
});

test("an outfit changes colors only, and does not add shorts to a player who has none", () => {
  const [federer, serena] = [
    ROSTER[0],
    ROSTER.find(({ name }) => name === "SERENA"),
  ];
  const career = { ...new_career(), outfit: "gold" };
  const { outfit, racket, shorts, ...rest } = dressed(federer, career);

  assert.deepEqual([outfit, racket, shorts], ["#ffcf33", "#ffffff", "#b8860b"]);
  for (const [key, value] of Object.entries(rest))
    assert.equal(value, federer[key]);
  assert.equal(dressed(serena, career).shorts, undefined);
  assert.equal(dressed(serena, career).skirt, undefined);
  assert.equal(
    dressed(
      ROSTER.find(({ name }) => name === "HENIN"),
      career,
    ).skirt,
    "#b8860b",
  );
  assert.equal(dressed(federer, new_career()), federer);
});

test("a career comes back as saved, and odd or missing values start from nothing", () => {
  const box = {};
  const storage = () => ({
    getItem: (key) => box[key] ?? null,
    setItem: (key, value) => {
      box[key] = value;
    },
  });
  const career = new_career();

  for (let i = 0; i < 3; i++) record_match(career, match(), "a");
  career.outfit = "night";
  save_career(storage, career);
  assert.deepEqual(load_career(storage), career);

  for (const text of [
    "",
    "null",
    "7",
    "[]",
    '{"played":-1,"won":"x","titles":5,"rivals":{"A":null},"outfit":"gold"}',
  ]) {
    box["tennis-career"] = text;
    const { rivals, ...rest } = load_career(storage);
    const { rivals: none, ...empty } = new_career();

    assert.deepEqual(rest, empty);
    assert.ok(
      Object.values(rivals).every(({ won, lost }) => won === 0 && lost === 0),
    );
  }

  assert.deepEqual(
    load_career(() => {
      throw new Error("blocked");
    }),
    new_career(),
  );
});

test("the words of the report fit the match, whoever won", () => {
  const page = (change) => match_words(match(change));

  assert.match(page({ longest: 18 }).headline, /18.SHOT|18 SHOTS/);
  assert.match(page({ score: [3, 0] }).headline, /SWEEPS|STILL LOOKING/);
  assert.match(
    page({ won: false, score: [2, 3] }).headline,
    /FEDERER WINS A THRILLER|NADAL SO CLOSE/,
  );

  for (let points = 12; points < 20; points++)
    for (const surface of ["hard", "clay", "grass"])
      for (const won of [true, false]) {
        const { headline, quip } = page({ points, surface, won });

        assert.ok(headline && quip && !/undefined|NaN/.test(headline + quip));
      }
});

test("a new outfit and the challenge are told before records, which the report may cut", () => {
  const career = { ...new_career(), played: 9, won: 2 };
  const day = Array.from({ length: 60 }, (_, i) =>
    today(new Date(2026, 0, i + 1)),
  ).find((it) => challenge_of(it).text === "Win a match on clay");
  const news = record_match(career, match({ you: side({ aces: 3 }) }), day);

  assert.deepEqual(news.slice(0, 2), [
    "Challenge of the day done!",
    "New outfit: NIGHT",
  ]);
  assert.equal(news.length, 5);
});

// NADAL as a rival with this memory, after the career was saved and loaded.
const reloaded = (memory) => {
  const career = new_career();

  remember(career, { won: true, opponent: "NADAL", memory });
  let text;

  save_career(
    () => ({
      setItem: (_, value) => {
        text = value;
      },
    }),
    career,
  );

  return load_career(() => ({ getItem: () => text })).rivals.NADAL;
};

test("a rival keeps your habits, and odd ones are not loaded", () => {
  const memory = Array.from({ length: 5 }, () => [1, 4.5, 1]);

  assert.deepEqual(reloaded(memory), {
    won: 1,
    lost: 0,
    memory,
  });

  for (const odd of [
    [],
    "x",
    memory.slice(1),
    [...memory.slice(1), [1, null, 1]],
    [...memory.slice(1), [1, 1e9, 1]],
  ]) {
    assert.deepEqual(
      load_career(() => ({
        getItem: () => JSON.stringify({ rivals: { NADAL: { memory: odd } } }),
      })).rivals.NADAL,
      { won: 0, lost: 0 },
    );
  }
});

test("habits from very long matches load again", () => {
  let memory;

  for (let match = 0; match < 5; match++) {
    const brain = create_brain({
      opponent: "hard",
      court: COURTS.hard,
      random: () => 0.5,
      memory,
    });

    for (let shot = 0; shot < 500; shot++)
      for (const x of [-150, 0, 150]) brain.watch({ vx: x, vy: 380 }, -150);
    for (let serve = 0; serve < 500; serve++)
      for (const side of [1, -1]) brain.watch({ vx: 0, vy: 380 }, -150, side);
    memory = brain.memory();
  }

  assert.ok(Math.max(...memory.flat()) > 10, "the habits are strong");
  assert.deepEqual(reloaded(memory).memory, memory);
});

test("saved habits outside their limits are refused", () => {
  for (const [count, kept] of [
    [0.99, false],
    [1, true],
    [1.01, true],
    [19.99, true],
    [20, false],
    [20.01, false],
  ]) {
    const memory = Array.from({ length: 5 }, () => [1, count, 1]);

    assert.deepEqual(
      reloaded(memory).memory,
      kept ? memory : undefined,
      `a count of ${count}`,
    );
  }
});
