import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { Movie } from "../src/movie.js";

const game = JSON.parse(
  readFileSync(new URL("../assets/game.json", import.meta.url)),
);

// The page, as far as src/main.js needs it. on holds its listeners, and log what reaches the game.
const on = {},
  frames = [],
  log = [],
  said = [],
  saved = [];
const element = (name) => ({
  style: {},
  hidden: true,
  blur() {},
  classList: { add() {}, remove() {}, toggle() {} },
  setAttribute() {},
  getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
  addEventListener: (event, listener) => {
    on[`${name} ${event}`] = listener;
  },
});
const NAMES = {
  canvas: "canvas",
  "[role=alert]": "p",
  "#leave": "leave",
  "#replay": "replay",
  ...Object.fromEntries(
    ["box", "time", "back", "play", "on", "speed", "angle", "close"].map(
      (name) => [`#viewer-${name}`, `viewer-${name}`],
    ),
  ),
  "#skip": "skip",
  "#mute": "mute",
  "#fullscreen": "fullscreen",
  "#info": "info",
  "#about": "about",
  "#start": "start",
  "#pause": "pause",
  "#touch-controls": "touch",
  "#touch-stick": "stick",
  "#touch-knob": "knob",
  "#touch-hit": "hit",
};
const elements = Object.fromEntries(
  Object.entries(NAMES).map(([selector, name]) => [selector, element(name)]),
);
const problem = elements["[role=alert]"],
  leave = elements["#leave"];
let broken = false,
  movie;
const page = {
  document: {
    querySelector: (selector) => elements[selector],
    querySelectorAll: () =>
      ["#leave", "#skip", "#fullscreen", "#info"].map((id) => elements[id]),
    fonts: { add() {} },
  },
  FontFace: class {
    load() {
      return this;
    }
  },
  innerWidth: 600,
  innerHeight: 600,
  devicePixelRatio: 1,
  localStorage: { getItem: () => null, setItem: (name) => saved.push(name) },
  fetch: async () => ({
    ok: true,
    json: async () => game,
    arrayBuffer: async () => new ArrayBuffer(0),
  }),
  addEventListener: (event, listener) => {
    on[event] = listener;
  },
  requestAnimationFrame: (frame) => frames.push(frame),
  setTimeout() {}, // which starts the sound
  speechSynthesis: {
    getVoices: () => [{ localService: true, lang: "en-GB", name: "Daniel" }],
    speak: ({ text }) => said.push(text),
    cancel() {
      said.push("stop");
    },
  },
  SpeechSynthesisUtterance: class {
    constructor(text) {
      this.text = text;
    }
  },
};
const methods = {
  key_down: (code) => log.push(`+${code}`),
  key_up: (code) => log.push(`-${code}`),
  draw() {
    movie = this;
    if (broken) throw new Error("no picture");
    log.push("draw");
  },
};

const swap = (target, parts) => {
  const before = Object.fromEntries(
    Object.keys(parts).map((name) => [name, target[name]]),
  );

  Object.assign(target, parts);
  after(() => Object.assign(target, before));
};

swap(globalThis, page);
swap(Movie.prototype, methods);
await import("../src/main.js");
const first_saved = [...saved];

// The browser's next picture, 40 ms after the last.
let now = 0;

const picture = () => {
  now += 40;
  for (const frame of frames.splice(0)) frame(now);
};

picture();
const { in_match } = movie;

movie.in_match = () => true; // in the menus the keys move a ring instead
after(() => {
  movie.in_match = in_match;
});
const key = (code, more) => ({ code, preventDefault() {}, ...more });

test("a key let go anywhere is let go in the game, and shortcuts are not for it", () => {
  log.length = 0; // the match behind the title presses keys too
  on.keydown(key("ArrowRight"));
  on.keydown(key("Space"));
  on.keyup(key("Space"));
  assert.deepEqual(log.splice(0), ["+39", "+32", "-32"]);
  on.blur();
  assert.deepEqual(log.splice(0), ["-39"]);
  on.keydown(key("ArrowLeft"));
  on.keyup(key("Home"));
  assert.deepEqual(log.splice(0), ["+37", "-37"], "fn was held");
  on.keydown(key("ArrowUp"));
  on.keydown(key("MetaLeft", { metaKey: true }));
  assert.deepEqual(log.splice(0), ["+38", "-38"]);
  on.keydown(key("Space", { ctrlKey: true }));
  on.keydown(key("Space", { target: leave }));
  assert.deepEqual(log, []);
});

test("a match waits when the window loses the focus, and the Space that goes on does not swing", () => {
  const pause = elements["#pause"],
    still = () => {
      log.length = 0;
      picture();

      return !log.includes("draw");
    };

  pause.hidden = true;
  assert.ok(!still());
  on.blur();
  assert.ok(!pause.hidden && still());
  log.length = 0;
  on.keydown(key("Space"));
  on.keydown(key("Space")); // the keyboard repeats it
  assert.deepEqual([pause.hidden, log.includes("+32")], [true, false]);
  on.keyup(key("Space"));
  assert.ok(!still());
  on.blur();
  log.length = 0;
  on.keydown(key("ArrowLeft"));
  on.keyup(key("ArrowLeft"));
  assert.deepEqual([pause.hidden, ...log], [true, "+37", "-37"]); // an arrow runs at once
  on.blur();
  on["pause click"]();
  assert.ok(!still());
  movie.in_match = () => false;
  on.blur();
  assert.ok(pause.hidden, "the menus do not wait");
  movie.in_match = () => true;
});

test("while the window about the game is open, held keys are let go and the game ignores keys", () => {
  log.length = 0;
  on.keydown(key("ArrowRight"));
  on["about toggle"]({ newState: "open" });
  on.keydown(key("Space"));
  assert.deepEqual(log.splice(0), ["+39", "-39"]);
  on["about toggle"]({ newState: "closed" });
  on.keydown(key("Space"));
  on.keyup(key("Space"));
  assert.deepEqual(log, ["+32", "-32"]);
});

test("the game stands still while the window about it is open", () => {
  const drawn = () => {
    log.length = 0;
    picture();

    return log.includes("draw");
  };

  assert.ok(drawn());
  on["about toggle"]({ newState: "open" });
  assert.ok(!drawn());
  on["about toggle"]({ newState: "closed" });
  assert.ok(drawn());
});

test("the tips slow the match, stop it until their key is pressed, and can be skipped", () => {
  const { tips } = movie,
    skip = elements["#skip"];
  let speed = 0.5,
    steps = 0,
    skipped = 0;
  const pressed = [];
  const step = movie.step;

  movie.step = () => {
    steps++;
    log.push("step");
  };

  movie.tips = () =>
    skipped
      ? undefined
      : {
          pace: () => speed,
          pressed: (code) => pressed.push(code),
          skip: () => skipped++,
        };

  const count = () => {
    steps = 0;
    for (let i = 0; i < 50; i++) picture();

    return steps;
  };

  const half = count();

  assert.ok(half >= 29 && half <= 31, `${half} steps in two seconds`);
  assert.equal(skip.hidden, false);
  speed = 0;
  log.length = 0;
  assert.equal(count(), 0);
  assert.deepEqual(log, [], "nothing is drawn again while it waits");
  on.keydown(key("Space"));
  on.keyup(key("Space"));
  assert.deepEqual(
    log.splice(0),
    ["+32", "-32"],
    "a wrong key is let go at once, and does not count when the match goes on",
  );
  pressed.length = 0;
  speed = 0.5;
  log.length = 0;
  on.keydown(key("Space"));
  on.keydown(key("Space")); // the keyboard repeats it
  on.keyup(key("Space"));
  assert.deepEqual(pressed, [32]);
  assert.equal(
    log.filter((it) => it === "+32").length,
    1,
    "a held key counts once",
  );

  const lasts = (what) => {
    for (let i = 0; i < 3; i++) picture();
    const seen = log.splice(0).filter((it) => it !== "draw");

    assert.ok(
      seen.includes("+32") &&
        seen.includes("step") &&
        seen.indexOf("step") < seen.indexOf("-32"),
      `${what} lasts until a step: ${seen}`,
    );
  };

  lasts("a quick tap");
  const finger = { pointerId: 1, preventDefault() {}, stopPropagation() {} };

  on["hit pointerdown"](finger);
  on["hit pointerup"](finger);
  lasts("a quick touch");
  on["skip click"]();
  const full = count();

  assert.ok(full >= 59 && full <= 61, `${full} steps in two seconds`);
  assert.deepEqual([skipped, skip.hidden], [1, true]);
  Object.assign(movie, { tips, step });
});

test("settings and career are saved when they change", () => {
  saved.length = 0;
  movie.app.on_settings();
  movie.app.on_career();
  assert.equal(new Set(saved).size, 2);
});

test("the first visit saves the settings, so that tips stay on after a first match", () => {
  assert.deepEqual(first_saved, ["tennis-settings"]);
});

test("the umpire is silent when switched off", () => {
  said.length = 0;
  movie.app.on_say("Out");
  movie.app.settings.umpire = false;
  movie.app.on_say("Fault");
  movie.app.settings.umpire = true;
  assert.deepEqual(said, ["Out"]);
});

test("M silences the umpire at once and once per press, and a call to stop still gets through", () => {
  said.length = saved.length = 0;
  on.keydown(key("KeyM", { key: "m" }));
  on.keydown(key("KeyM", { key: "m", repeat: true }));
  assert.deepEqual([said.splice(0), saved], [["stop"], ["tennis-muted"]]);
  movie.app.on_say("Out");
  assert.deepEqual(said, []);
  movie.app.on_say("");
  assert.deepEqual(said.splice(0), ["stop"]);
  on.keydown(key("KeyM", { key: "m" }));
  movie.app.on_say("Out");
  assert.deepEqual(said, ["Out"]);
});

test("R and its button show the last point again, but not while the match is paused", () => {
  let asked = 0;

  movie.replay_last = () => asked++;
  on.keydown(key("KeyR", { key: "r" }));
  on.keydown(key("KeyR", { key: "r", metaKey: true })); // reloads the page
  on["replay click"]();
  assert.equal(asked, 2);
  elements["#pause"].hidden = false;
  on.keydown(key("KeyR", { key: "r" }));
  elements["#pause"].hidden = true;
  assert.equal(asked, 2);
});

test("while the replay screen is open the keys are for its controls", () => {
  const { viewer } = movie,
    did = [];
  const it = {
    now: () => ({
      at: 3,
      start: 0,
      end: 9,
      playing: false,
      speed: 0.5,
      angle: "NET",
    }),
    ...Object.fromEntries(
      ["toggle", "nudge", "turn", "change_speed", "close", "seek"].map(
        (name) => [
          name,
          (value) =>
            did.push([name, value].filter((v) => v !== undefined).join(" ")),
        ],
      ),
    ),
  };

  movie.viewer = () => it;
  picture();
  assert.deepEqual(
    [
      elements["#viewer-box"].hidden,
      elements["#viewer-time"].value,
      elements["#viewer-angle"].textContent,
    ],
    [false, 3, "NET"],
  );
  log.length = 0;

  for (const code of [
    "Space",
    "ArrowLeft",
    "ArrowRight",
    "KeyC",
    "KeyS",
    "Escape",
  ]) {
    on.keydown(key(code, { key: code }));
    on.keyup(key(code));
  }

  on.keydown(
    key("Space", {
      key: " ",
      target: { closest: () => elements["#viewer-box"] },
    }),
  ); // the browser clicks that control
  on["viewer-angle click"]();
  assert.deepEqual(did, [
    "toggle",
    "nudge -1",
    "nudge 1",
    "turn",
    "change_speed",
    "close",
    "turn",
  ]);
  assert.ok(!log.some((it) => /^[+]/.test(it)), "none reaches the match");
  on.blur();
  assert.equal(elements["#pause"].hidden, true);
  movie.viewer = viewer;
  picture();
  assert.equal(elements["#viewer-box"].hidden, true);
});

test("pressing a button of the page does not focus it", () => {
  for (const name of ["leave", "skip", "fullscreen", "info"]) {
    let stopped = false;

    on[`${name} mousedown`]({
      preventDefault() {
        stopped = true;
      },
    });
    assert.ok(stopped, name);
  }
});

test("an error while drawing is shown on the page, and the game goes on", () => {
  const { error } = console;

  console.error = () => {};
  broken = true;
  picture();
  assert.deepEqual(
    [problem.hidden, problem.textContent],
    [false, "no picture"],
  );
  broken = false;
  picture();
  assert.equal(problem.hidden, true);
  console.error = error;
});

test("the secret word is recognised, and other words are not", () => {
  let told = 0;

  const { secret } = movie,
    type = (word) => {
      for (const letter of word)
        on.keydown(key(`Key${letter.toUpperCase()}`, { key: letter }));
    };

  movie.secret = () => told++;
  type("anhle");
  assert.equal(told, 0);
  type("xAnhld");
  movie.secret = secret;
  assert.equal(told, 1);
});

test("the click that starts the sound does nothing else, and later ones do", () => {
  const { "#start": start } = elements;
  let kept = 0;
  const click = () =>
    on.click({
      stopPropagation: () => {
        kept++;
      },
    });

  start.hidden = false;
  click();
  assert.deepEqual([start.hidden, kept], [true, 1]);
  click();
  assert.equal(kept, 1);
});
