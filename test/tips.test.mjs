import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { create_app } from "../src/app.js";
import { COURTS } from "../src/courts.js";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../src/keys.js";
import { bot_match } from "../src/match/bot.js";
import { knows, knows_all } from "../src/match/lesson.js";
import { MATCH, match_scripts } from "../src/match/match.js";
import { PS_STROKE, PS_WAIT } from "../src/match/states.js";
import { Movie } from "../src/movie.js";
import { ROSTER } from "../src/players.js";
import { seeded } from "../src/util.js";
import { fake_canvas } from "./canvas.mjs";

const game = JSON.parse(
  readFileSync(new URL("../assets/game.json", import.meta.url)),
);
const pair = (seed, surface) =>
  [ROSTER[seed % 16], ROSTER[(seed * 5 + 3) % 16]].map((player) => ({
    ...player,
    skills: player.sets[surface],
  }));

// A beginner who knows nothing but what the tips show and have taught, and sees each of them `slow` steps late.
function beginner({ seed, surface = "hard", slow = 8, weather = null }) {
  const app = create_app({ random: seeded(seed) });
  const fixture = {
    players: pair(seed, surface),
    court: COURTS[surface],
    weather,
    opponent: "normal",
    on_end() {},
  };
  const movie = new Movie(game, MATCH, {
      scripts: match_scripts(() => fixture),
      app,
    }),
    t = movie.root;
  const seen = [],
    found = { reachable: 0, back: 0 };
  let was = 0,
    told_to_aim = false;

  const step = () => {
    const tip = t.tips.now(),
      { mcPlayer0: me } = t;

    seen.push({ ...tip, rally: t.rally_cnt });
    const { ready, words, spot, rally } = seen.at(-1 - slow) ?? {};

    movie.key_up(SPACE);
    const serves =
      t.server === 0 &&
      !t.rally_cnt &&
      (words?.text === "Throw the ball up" || knows(app.lesson, "serve"));

    if (ready || serves || t.between_games) movie.key_down(SPACE);
    const to = rally === t.rally_cnt && me.stat === PS_WAIT ? spot : null,
      near = me.footwork / 2 + 1;

    for (const [code, on] of [
      [LEFT, to?.x < me.vx - near],
      [RIGHT, to?.x > me.vx + near],
      [UP, to?.y < me.vy - near],
      [DOWN, to?.y > me.vy + near],
    ]) {
      movie[on ? "key_down" : "key_up"](code);
    }

    told_to_aim ||= words?.keys === "sides";
    if (told_to_aim && me.stat === PS_STROKE) movie.key_down(LEFT);
    movie.step();

    if (t.rally_cnt !== was) {
      if (t.rally_cnt > 1 && t.mcBall.side === 0) found.back++;
      if (
        t.rally_cnt > 0 &&
        t.mcBall.side === 1 &&
        t.tips.now().spot?.left >= 3
      )
        found.reachable++; // steps left to press in, once there
      was = t.rally_cnt;
    }
  };

  return { t, app, movie, step, found };
}

for (const surface of ["hard", "clay", "grass"]) {
  test(`a beginner who only follows the tips gets most balls back on ${surface}, and then the tips stop`, () => {
    let reachable = 0,
      back = 0,
      learned = 0;

    for (let seed = 1; seed <= 4; seed++) {
      const { t, app, step, found } = beginner({ seed, surface });

      for (
        let i = 0;
        i < 20000 && t.match_winner === undefined && !knows_all(app.lesson);
        i++
      )
        step();
      reachable += found.reachable;
      back += found.back;
      if (knows_all(app.lesson)) learned++;
      assert.equal(app.settings.tips, !knows_all(app.lesson)); // who still misses keeps them for the next match
    }

    assert.ok(back / reachable > 0.8, `${back} of ${reachable} balls`);
    assert.ok(learned >= 2, `${learned} of 4 learned it all in one match`);
  });
}

test("Space pressed while the ring is green always meets the ball, with any arrow held and in any wind", () => {
  for (const weather of [null, { kind: "windy", kmh: 40, angle: 0.7 }]) {
    let pressed = 0;

    for (let seed = 1; seed <= 4; seed++) {
      const { t, movie, step } = beginner({
        seed,
        surface: ["hard", "clay", "grass"][seed % 3],
        weather,
      });

      for (let n = 0; n < 700; n++) {
        step();
        if (!t.tips.now().ready) continue;
        const shots = t.rally_cnt,
          arrow = [LEFT, RIGHT, UP, DOWN][n % 4];

        for (const code of [LEFT, RIGHT, UP, DOWN]) movie.key_up(code);
        movie.key_down(arrow);
        movie.key_down(SPACE);
        for (let k = 0; k < 4; k++) movie.step();
        movie.key_up(SPACE);
        movie.key_up(arrow);
        assert.equal(t.rally_cnt, shots + 1, `seed ${seed}, step ${n}`);
        pressed++;
      }
    }

    assert.ok(pressed > 20, `${pressed} pressed`);
  }
});

test("the tip for aiming comes after a few good hits, and counts only shots with an arrow held", () => {
  const { app, step, t } = beginner({ seed: 1, surface: "clay" });
  let shown = 0;

  for (let i = 0; i < 2500 && !knows_all(app.lesson); i++) {
    step();
    if (t.tips.now().words?.keys !== "sides") continue;
    shown++;
    assert.ok(app.lesson.hit >= 3);
  }

  assert.ok(shown > 30, `${shown} steps`);
  const { t: other, app: untold } = beginner({ seed: 1 });

  Object.assign(untold.lesson, { hit: 5 });
  other.tips.struck({ side: 0, aimed: false });
  assert.ok(untold.lesson.aim < 1);
  other.tips.struck({ side: 0, aimed: true });
  assert.ok(untold.lesson.aim >= 1);
});

test("a ball that is going out is to be let go", () => {
  const { t } = beginner({ seed: 1 });

  Object.assign(t, { rally_cnt: 4, play_result: 0 });
  t.mcPlayer0.stat = PS_WAIT;

  const fly = (vy) => {
    Object.assign(t.mcBall, {
      moving: 1,
      side: 1,
      bound: 0,
      vx: 0,
      vy,
      vh: 60,
      ax: 0,
      ay: 20,
      up: 0,
      down: 5,
    });
    t.tips.struck({ side: 1 });
    t.tips.moved();

    return t.tips.now();
  };

  const long = fly(300),
    good = fly(0);

  assert.deepEqual(
    [long.out, long.spot, long.words?.text],
    [true, null, "Going out: let it go!"],
  );
  assert.equal(good.out, false);
  assert.ok(good.spot);
});

test("the match waits the first time for the key of a tip, goes slower at first, and at full speed once it can be played", () => {
  const { t, app, movie, step } = beginner({ seed: 2 });
  const stops = [],
    paces = [];

  for (let i = 0; i < 6000 && !knows_all(app.lesson); i++) {
    step();

    if (t.tips.pace()) {
      if (t.rally_cnt && !t.play_result) paces.push(t.tips.pace());
      continue;
    }

    const { keys, text } = t.tips.now().words;

    stops.push(text);
    t.tips.pressed(keys === "space" ? LEFT : SPACE);
    assert.equal(t.tips.pace(), 0, "another key");
    t.tips.pressed(keys === "space" ? SPACE : LEFT);
    assert.ok(t.tips.pace() > 0);
  }

  assert.deepEqual([...stops].sort(), [
    "Hold one while you hit, to aim",
    "Now hit it!",
    "Now!",
    "Run to the yellow spot",
  ]);
  assert.equal(Math.min(...paces), 0.5);
  assert.equal(t.tips.pace(), 1);
  movie.root._remove();
});

test("skipping ends the tips at once, for later matches too", () => {
  const { t, app, step } = beginner({ seed: 2 });
  let saves = 0;

  app.on_settings = () => saves++;
  for (let i = 0; i < 3000 && t.tips.pace(); i++) step();
  assert.equal(t.tips.pace(), 0);
  t.tips.skip();
  assert.deepEqual(
    [t.tips.pace(), t.tips.running(), app.settings.tips, saves],
    [1, false, false, 1],
  );
  for (let i = 0; i < 300; i++) step();
  assert.equal(t.tips.now().words, null);
  assert.equal(saves, 1);
});

test("the match is the same with the tips as without them", () => {
  const played = (tips) => {
    const { movie, step } = bot_match(
      game,
      { players: pair(3, "clay"), court: COURTS.clay, opponent: "normal" },
      {
        random: seeded(5),
        slowness: 9,
        app: {
          random: seeded(6),
          settings: { ...create_app().settings, tips },
        },
      },
    );
    const { root: t } = movie,
      seen = [];

    for (let i = 0; i < 1500; i++) {
      step();
      seen.push([
        t.mcBall.vx,
        t.mcBall.vy,
        t.mcBall.vh,
        t.mcPlayer0.vx,
        t.mcPlayer1.vx,
        ...t.gpoint,
      ]);
    }

    return seen;
  };

  assert.deepEqual(played(true), played(false));
});

test(
  "the tips are written on the court, and not when they are switched off",
  { timeout: 20000 },
  () => {
    const { page, texts } = fake_canvas();
    const { movie, step, app } = beginner({ seed: 2 });

    step();
    movie.draw(page, 1.5);
    assert.ok(texts.includes("THROW THE BALL UP"));

    for (let i = 0; i < 120; i++) {
      step();
      if (i % 6 === 0) movie.draw(page, 1.5, 0, 0, 0.5);
    }

    for (const text of ["NOW HIT IT!", "SPACE!"])
      assert.ok(texts.includes(text), text);
    app.settings.tips = false;
    const quiet = new Movie(game, MATCH, {
      scripts: match_scripts(() => ({
        players: pair(2, "hard"),
        court: COURTS.hard,
        on_end() {},
      })),
      app,
    });

    texts.length = 0;
    quiet.step();
    quiet.draw(page, 1.5);
    assert.ok(!texts.includes("THROW THE BALL UP"));
  },
);
