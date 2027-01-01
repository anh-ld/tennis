import assert from "node:assert/strict";
import { test } from "node:test";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../src/keys.js";
import { create_game } from "../src/game.js";
import { load_picks, NO_PICKS, save_picks } from "../src/picks.js";
import { ROSTER } from "../src/players.js";
import { OPPONENTS } from "../src/settings.js";
import { seeded } from "../src/util.js";
import game from "../assets/game.json";

function start(services) {
  const sounds = [],
    movie = create_game(game, {
      random: seeded(1),
      on_sound: (id) => sounds.push(id),
      ...services,
    }),
    { root } = movie;

  const run = (n = 12) => {
    for (let i = 0; i < n; i++) movie.step();
  };

  const press = (...codes) => {
    for (const code of codes) {
      movie.key_down(code);
      movie.key_up(code);
      run();
    }
  };

  const screen = () =>
    Object.entries(game.sprites[352].labels).find(
      ([, frame]) => frame === root._currentframe,
    )?.[0];

  run();

  return {
    movie,
    root,
    run,
    press,
    screen,
    sounds,
    over: () => movie.hovered?._id,
  };
}

test("Space alone goes from the title to a quick match, and the next time with the same picks", () => {
  const picks = { ...NO_PICKS },
    first = start({ picks });

  assert.deepEqual(
    first.sounds.filter((id) => id === 4),
    [],
    "no sound before a key",
  );
  first.press(SPACE, DOWN, SPACE);
  assert.equal(first.over(), 283, "your own player cannot be the opponent");
  first.press(RIGHT, SPACE);
  assert.equal(first.screen(), "court");
  first.press(RIGHT, UP, RIGHT, DOWN); // clay, the next weather, and back to the courts
  assert.equal(first.over(), 426, "the court stays chosen");
  first.press(DOWN, RIGHT, SPACE); // from the strength of the opponent Space goes on too
  assert.equal(first.screen(), "versus");
  assert.equal(picks.court, "clay");
  assert.deepEqual([picks.you, picks.them], [ROSTER[1].name, ROSTER[8].name]);
  assert.ok(picks.sky && picks.court, JSON.stringify(picks));
  first.press(SPACE);
  assert.equal(first.screen(), "play");

  const again = start({ picks: { ...picks } });

  again.press(SPACE, SPACE, SPACE, SPACE);
  again.run();
  again.press(SPACE);
  assert.equal(again.screen(), "play");
  const { players, court, weather } = again.root.fixture;

  assert.deepEqual(
    [...players.map(({ name }) => name), court.surface, weather.kind],
    [picks.you, picks.them, picks.court, picks.sky],
  );
});

test("the arrows change the settings, and reach the way back", () => {
  const g = start(),
    { settings } = g.movie.app;

  g.press(DOWN, DOWN, DOWN, SPACE);
  assert.equal(g.screen(), "settings");
  g.press(UP);
  for (let i = 0; i < 12 && g.over() !== 578; i++) g.press(UP);
  assert.equal(g.over(), 578);
  g.press(LEFT, LEFT);
  assert.equal(settings.opponent, OPPONENTS[0]);
  g.press(RIGHT, RIGHT);
  assert.equal(settings.opponent, OPPONENTS[2]);
  g.press(DOWN, LEFT);
  assert.equal(settings.music, 9);
  g.press(LEFT, LEFT);
  assert.equal(settings.music, 7);
  for (let i = 0; i < 12 && g.over() !== 620; i++) g.press(UP, LEFT);
  assert.equal(g.over(), 620);
  g.press(SPACE);
  assert.equal(g.screen(), "title");
});

test("the mouse takes over from the keys, and the keys from the mouse", () => {
  const g = start();

  assert.equal(g.over(), 629);
  g.movie.mouse_move(5, 5);
  g.run();
  assert.equal(g.over(), undefined);
  g.press(SPACE);
  assert.deepEqual(
    [g.screen(), g.over()],
    ["title", 629],
    "first it shows what Space would pick",
  );
});

test("odd picks in the storage are left out", () => {
  let saved = null;
  const storage = () => ({
    getItem: () => saved,
    setItem: (key, value) => {
      saved = value;
    },
  });

  assert.deepEqual(load_picks(storage), NO_PICKS);
  save_picks(storage, {
    you: ROSTER[3].name,
    them: "NOBODY",
    court: "clay",
    sky: 7,
  });
  assert.deepEqual(load_picks(storage), {
    you: ROSTER[3].name,
    them: null,
    court: "clay",
    sky: null,
  });
});
