import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS } from "../src/courts.js";
import { flight } from "../src/match/physics.js";
import { seeded } from "../src/util.js";
import {
  draw_weather,
  in_weather,
  WEATHER,
  weather_text,
} from "../src/match/weather.js";

const ball = {
  vx: 0,
  vy: 360,
  vh: 40,
  ax: 0,
  ay: -22,
  up: 11,
  down: 0,
  spin: 6,
  kick: 1,
};
const lands = (weather) =>
  flight(ball, in_weather(COURTS.hard, weather)).find((p) => p.bounce);

test("the wind carries the ball its own way, further the harder it blows", () => {
  const still = lands(null);
  const [soft, hard] = [15, 40].map((kmh) =>
    lands({ kind: "windy", kmh, angle: 0 }),
  );

  assert.ok(
    still.vx === 0 && soft.vx > 5 && hard.vx > 2 * soft.vx,
    [soft.vx, hard.vx].join(),
  );
  assert.ok(hard.vx < 90, `${hard.vx}`); // never half the court
  assert.ok(
    lands({ kind: "windy", kmh: 40, angle: -Math.PI / 2 }).vy < still.vy,
  );
});

test("every weather can be drawn, names itself, and keeps its wind within its limits", () => {
  const random = seeded(3);
  const seen = new Set();

  for (let i = 0; i < 300; i++) {
    const weather = draw_weather(random);
    const [least, most] = WEATHER[weather.kind].wind;

    assert.ok(weather.kmh >= least && weather.kmh <= most);
    assert.ok(weather_text(weather).startsWith(WEATHER[weather.kind].name));
    seen.add(weather.kind);
  }

  assert.equal(seen.size, Object.keys(WEATHER).length);
});
