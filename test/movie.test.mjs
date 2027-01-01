import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ENTER, Movie } from "../src/movie.js";
import { fake_canvas } from "./canvas.mjs";
import { child } from "./helpers.mjs";

fake_canvas();

const game = JSON.parse(
  readFileSync(new URL("../assets/game.json", import.meta.url)),
);
const stop_at = (...frames) =>
  Object.fromEntries(frames.map((f) => [f, (clip) => clip.stop()]));
const movie_of = (file, id, given) =>
  new Movie(file, id, { app: { settings: {}, on_sound() {} }, ...given });

const steps = (movie, n) => {
  for (let i = 0; i < n; i++) movie.step();
};

const nested = (clip) => [...clip._children.values()].find((c) => c._sprite);

test("going to the current frame keeps the nested animation, going away and back restarts it", () => {
  const movie = movie_of(game, 153, { scripts: { 153: stop_at(1) } });
  const { root } = movie;

  root.gotoAndStop("right");
  steps(movie, 5);
  assert.equal(nested(root)._currentframe, 6);
  root.gotoAndStop("right");
  assert.equal(nested(root)._currentframe, 6);
  root.gotoAndStop("left");
  root.gotoAndStop("right");
  assert.equal(nested(root)._currentframe, 1);
});

test("the computer forehand calls back once, 20 steps after it starts", () => {
  const calls = [];
  const movie = movie_of(game, 153, {
    scripts: { 153: stop_at(1), 104: { 21: () => calls.push(step) } },
  });
  let step = 0;

  movie.root.gotoAndStop("fore");
  for (step = 1; step <= 30; step++) movie.step();
  assert.deepEqual(calls, [20]);
});

test("a frame runs newest clips first, handler before frame script, and parents before the children they create", () => {
  const log = [];

  const say = (name) => (clip) => {
    log.push(`${name} script`);
    clip.onEnterFrame = () => log.push(`${name} handler`);
  };

  const movie = movie_of(game, 153, {
    scripts: {
      153: { 1: (c) => c.stop(), 16: say("player") },
      104: { 1: say("swing"), 2: () => log.push("swing frame 2") },
    },
  });

  movie.act(() => movie.root.gotoAndStop("fore"));
  assert.deepEqual(log.splice(0), ["player script", "swing script"]);
  movie.step();
  assert.deepEqual(log, ["swing handler", "swing frame 2", "player handler"]);
});

test("alpha is stored in 1/256 steps rounded toward zero", () => {
  const { root } = movie_of(game, 155, { scripts: { 155: stop_at(1) } });

  root._alpha = 99;
  assert.equal(root._alpha, (253 * 100) / 256);
});

test("a title button bounces on hover, hits on press, and only reacts inside its area", () => {
  const sounds = [];
  let released = 0;
  const movie = movie_of(game, 31, {
    scripts: { 31: stop_at(1) },
    buttons: { 24: { release: () => released++ } },
    app: { settings: {}, on_sound: (id) => sounds.push(id) },
  });
  const place = child(movie.root, 24)._m;
  // The hit area is as large as the menu cell: 260 x 38.
  const [left, top] = [place[4], place[5]];

  movie.mouse_move(left + 259 * place[0], top + 37 * place[3]);
  movie.mouse_down();
  assert.deepEqual(sounds, [4, 3]);
  movie.mouse_up();
  assert.equal(released, 1);
  movie.mouse_move(left + 261 * place[0], top + 37 * place[3]);
  movie.mouse_down();
  movie.mouse_up();
  assert.equal(released, 1);
});

test("letting go outside a pressed button does not click it", () => {
  let released = 0;
  const movie = movie_of(game, 31, {
    scripts: { 31: stop_at(1) },
    buttons: { 24: { release: () => released++ } },
  });
  const button = child(movie.root, 24);

  movie.mouse_move(button._m[4] + 5, button._m[5] + 5);
  movie.mouse_down();
  movie.mouse_move(1, 1);
  movie.mouse_up();
  assert.equal(released, 0);
  assert.equal(button.state, "up");
});

// Stands in for the canvas, which the tests do not have, and records what gets filled.
function painted(movie) {
  const fills = [];
  const gradient = () => ({
    stops: [],
    addColorStop(_, color) {
      this.stops.push(color);
    },
  });
  const ctx = {
    canvas: { width: 600, height: 600 },
    setTransform() {},
    fillRect() {},
    createRadialGradient: gradient,
    fill() {
      fills.push(this.fillStyle.stops?.join(" ") ?? this.fillStyle);
    },
  };

  movie.draw(ctx, 1);

  return fills;
}

test("two copies of a shape take their own colors, and the rest stays as it is", () => {
  const m = [1, 0, 0, 1, 0, 0];
  const fills = ["#f6f6ec", "#5e6acf", "#eeb183", "#cd875a", "#1b1d3a"];
  const paths = [
    ...fills.map((fill) => ({ d: "", fill })),
    { d: "", grad: { type: "radial", m, stops: [[0, "#f6f6ec", 1]] } },
  ];
  const game = {
    sprites: {
      1: {
        labels: {},
        frames: [
          [
            { depth: 1, id: 3, m, name: "red" },
            { depth: 2, id: 3, m, name: "green" },
          ],
        ],
      },
      3: { labels: {}, frames: [[{ depth: 1, id: 2, m }]] },
    },
    shapes: { 2: { paths } },
    buttons: {},
    fields: {},
    texts: {},
  };
  const map = (changes) => (color) => changes[color] ?? color;
  const movie = movie_of(game, 1);

  movie.root.red.tint = map({ "#f6f6ec": "#f80000", "#5e6acf": "#00be00" });
  movie.root.green.tint = map({ "#f6f6ec": "#00f800", "#5e6acf": "#be0000" });
  const kept = ["#eeb183", "#cd875a", "#1b1d3a"];
  const drawn = [
    "#f80000",
    "#00be00",
    ...kept,
    "#f80000ff",
    "#00f800",
    "#be0000",
    ...kept,
    "#00f800ff",
  ];

  assert.deepEqual(painted(movie), drawn);
  assert.deepEqual(painted(movie), drawn);
});

test("smooth motion draws a clip on its way, unless it jumped or this is switched off", () => {
  const at = (smooth, move, part) => {
    const movie = movie_of(game, 8, { app: { settings: { smooth } } }); // the ball

    movie.step();
    const [child] = movie.root._children.values();
    const from = child._m[4];

    child._m = [...child._m];
    child._m[4] += move;
    const xs = [];
    const ctx = new Proxy(
      {
        canvas: { width: 1, height: 1 },
        setTransform: (...m) => xs.push(m[4]),
      },
      { get: (o, k) => o[k] ?? (() => {}), set: () => true },
    );

    movie.draw(ctx, 1, 0, 0, part);

    return Math.round(xs[1] - from);
  };

  assert.deepEqual(
    [
      at(true, 20, 0),
      at(true, 20, 0.5),
      at(true, 20, 1),
      at(true, 200, 0.5),
      at(false, 20, 0.5),
    ],
    [0, 10, 20, 200, 20],
  );
});

test("a screen comes up from below, and what stands still is in its place from the start", () => {
  const m = [1, 0, 0, 1, 0, 0],
    frames = [
      [
        { depth: 1, id: 3, m, name: "scenery" },
        { depth: 2, id: 3, m, name: "board" },
      ],
    ];
  const movie = movie_of(
    {
      sprites: { 1: { labels: {}, frames }, 3: { labels: {}, frames: [[]] } },
      shapes: {},
      buttons: {},
      fields: {},
      texts: {},
    },
    1,
  );
  const { root } = movie,
    { scenery, board } = root,
    seen = {};

  scenery.still = true;

  for (const [name, clip] of Object.entries({ scenery, board }))
    clip.paint = (_, world) => {
      seen[name] = world[5];
    };

  const ctx = new Proxy(
    { canvas: { width: 1, height: 1 } },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
  );

  root.entering = ENTER;
  movie.draw(ctx, 1);
  assert.ok(seen.board >= 600 && seen.scenery === 0, JSON.stringify(seen));
  steps(movie, ENTER);
  movie.draw(ctx, 1);
  assert.equal(seen.board, 0);
});
