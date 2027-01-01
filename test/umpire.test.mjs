import assert from "node:assert/strict";
import { test } from "node:test";
import { call_game, call_score, pick_voice } from "../src/sound/umpire.js";

test("the score is called with the server first", () => {
  const call = (...points) => call_score(points, "NADAL", "OSAKA");

  assert.deepEqual(
    [
      call(1, 0),
      call(1, 1),
      call(2, 3),
      call(3, 3),
      call(4, 4),
      call(4, 3),
      call(4, 5),
    ],
    [
      "Fifteen, love",
      "Fifteen all",
      "Thirty, forty",
      "Deuce",
      "Deuce",
      "Advantage, Nadal",
      "Advantage, Osaka",
    ],
  );
  assert.equal(call_game("NADAL", true), "Game, set and match, Nadal");
});

test("only a voice on this computer speaks", () => {
  const voice = (name, lang, localService) => ({ name, lang, localService });
  const daniel = voice("Daniel", "en-GB", true);

  assert.equal(
    pick_voice([voice("Google UK English Male", "en-GB", false)]),
    undefined,
  );
  assert.equal(
    pick_voice([
      voice("Google UK English Male", "en-GB", false),
      voice("Albert", "en-US", true),
      daniel,
    ]),
    daniel,
  );
});
