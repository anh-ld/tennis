import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { child, until } from "./helpers.mjs";
import { load_career } from "../src/career.js";
import { COURTS, EVENTS, SURFACES } from "../src/courts.js";
import { event_of } from "../src/cup.js";
import { create_game } from "../src/game.js";
import { NAVY } from "../src/palette.js";
import { Movie } from "../src/movie.js";
import { draw_form, FORMS } from "../src/form.js";
import { ROSTER } from "../src/players.js";
import { ROOT } from "../src/screens/screens.js";
import { seeded } from "../src/util.js";
import { fake_canvas } from "./canvas.mjs";

const game = JSON.parse(
  readFileSync(new URL("../assets/game.json", import.meta.url)),
);
const SPACE = 32;
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const [HARD, CLAY, GRASS] = [425, 426, 427]; // the court cards
const QUICK = 629; // the title's quick match
const without_form = ({ skills, form, ...player }) => player;

const { page, texts } = fake_canvas();

// What a clip writes when it is painted.
function texts_of(clip) {
  texts.length = 0;
  clip.paint(page, [1, 0, 0, 1, 0, 0], 1);

  return texts.map(String);
}

function start(seed = 1, options) {
  const cues = [];
  const movie = create_game(game, {
    random: seeded(seed),
    on_sound: (id, cue) => cues.push(cue.stop ? `stop ${id}` : id),
    date: () => "2026-12-24",
    ...options,
  });
  const { root } = movie;

  const run = (n) => {
    for (let i = 0; i < n; i++) movie.step();
  };

  run(1);
  const g = {
    movie,
    root,
    cues,
    run,
    app: movie.app,
    get court() {
      return (root.fixture ?? event_of(root.cup)).court;
    },
    get players() {
      return root.fixture.players;
    },
    get weather() {
      return root.fixture.weather;
    },
    screen: () =>
      Object.entries(game.sprites[ROOT].labels).find(
        ([, f]) => f === root._currentframe,
      )?.[0],
    child: (id) => child(root, id),
    press: (clip, x = 70, y = 15) => {
      const [a, , , d, tx, ty] = clip._m;

      movie.mouse_move(tx + a * x, ty + d * y);
      movie.mouse_down();
      movie.mouse_up();
    },
    // Clicks a button through the mouse, like a person would. The court step and the player select first settle.
    click: (screen, id) => {
      if (screen === 420 || screen === 316) run(10);
      const { _m: m } = child(g.child(screen), id);

      movie.mouse_move(m[4] + 8, m[5] + 8);
      movie.mouse_down();
      movie.mouse_up();
    },
    leave: () => movie.leave(),
    enter: (item, court = HARD) => {
      g.click(31, item);
      if (item === 400) return;
      if (item === QUICK) for (const pn of [0, 1]) g.click(316, 283 + pn);
      g.play_on(court);
    },
    play_on: (court) => {
      g.click(420, court);
      g.press_space();
    },
    press_space: () => {
      movie.key_down(SPACE);
      movie.key_up(SPACE);
      run(13);
    },
    space: () => {
      g.press_space();
      if (!["versus", "news"].includes(g.screen())) return;
      run(1);
      g.press_space();
    },
    // Ends the match that is on, and goes on to its report. low is the loser's games.
    to_report: (winner = 0, low = 0) => {
      const match = g.child(282),
        games = low < 2 ? 2 : low + 1; // of the winner, before the last one

      Object.assign(match, {
        gpoint: winner ? [low, games] : [games, low],
        point: winner ? [0, 3] : [3, 0],
        play_winner: winner,
      });
      match.start_score();
      g.run(1);
      g.press_space();
      g.run(winner ? 32 : 1);
      g.press_space();
    },
    finish: (winner) => {
      const match = g.child(282);

      Object.assign(match, {
        gpoint: winner ? [0, 2] : [2, 0],
        point: winner ? [0, 3] : [3, 0],
        play_winner: winner,
      });
      match.start_score();
      run(1);
      g.space();
      run(winner ? 32 : 1); // the losing message fades in first
      g.space();
    },
  };

  return g;
}

test("quick match: you, an opponent, the weather and the court, then the match and the same again", () => {
  const g = start();

  assert.deepEqual(g.cues, [13]);
  g.click(31, QUICK);
  assert.equal(g.screen(), "tournament_init");
  const select = g.child(316);

  assert.equal(select.logo608, "SELECT YOUR PLAYER");
  assert.equal(select.mcTabs._visible, true);
  g.click(316, 283 + 6);
  assert.equal(select.logo608, "SELECT OPPONENT");
  g.click(316, 283 + 6); // nobody plays themselves
  assert.equal(g.screen(), "tournament_init");
  g.click(316, 283 + 1);
  assert.equal(g.screen(), "court");
  g.run(1);
  const { mcSky, heading } = g.child(420);

  assert.equal(heading, "COURT AND WEATHER");
  g.press(mcSky, 5 * 75 + 20);
  g.press(g.child(420).mcOpponent, 280);
  assert.equal(g.app.settings.opponent, "hard");
  for (const court of [GRASS, CLAY]) g.click(420, court);
  assert.equal(g.screen(), "court", "a click only chooses");
  g.press_space();
  assert.equal(g.screen(), "versus");
  assert.deepEqual(g.players.map(without_form), [ROSTER[6], ROSTER[1]]);
  assert.deepEqual([g.court, g.weather.kind], [COURTS.clay, "rain"]);
  g.run(1);
  g.space();
  assert.equal(g.screen(), "play");
  const { players, weather } = g;

  g.finish(0);
  assert.equal(g.screen(), "play");
  assert.equal(g.players, players);
  assert.notEqual(g.weather, weather);
  assert.equal(g.weather.kind, "rain");
  g.leave();
  g.run(1);
  assert.equal(g.screen(), "title");
  assert.deepEqual(
    g.cues.filter((c) => [13, 14, "stop 13", "stop 14"].includes(c)),
    [13, "stop 13", 14, "stop 14", 13],
  );
  g.enter(24); // a tournament after it is a tournament again
  assert.deepEqual(
    [g.screen(), g.child(316).mcTabs._visible],
    ["tournament_init", false],
  );
});

test("without a choice the weather of a quick match is any", () => {
  const kinds = new Set();

  for (let seed = 1; seed < 20; seed++) {
    const g = start(seed * 1e8);

    g.enter(QUICK);
    kinds.add(g.weather.kind);
  }

  assert.ok(kinds.size > 2, [...kinds].join());
});

test("tournament: four wins lead to the ending with four results", () => {
  const g = start();

  g.enter(24);
  assert.equal(g.screen(), "tournament_init");
  g.run(1);
  g.click(316, 283 + 6);
  const met = [];

  for (const [i, round] of [
    "1st MATCH",
    "2nd MATCH",
    "SEMI FINAL",
    "FINAL MATCH",
  ].entries()) {
    assert.equal(g.screen(), "tournament");
    assert.equal(g.child(337).match_txt, round);
    const { draw } = g.root.cup,
      opponent = draw.findIndex(
        (name) => g.child(337).vs_txt === `ALCARAZ vs ${name}`,
      );

    met.push(draw[opponent]);
    assert.ok(
      opponent >= 2 ** i && opponent < 2 ** (i + 1),
      `${round} against number ${opponent}`,
    );
    g.run(1);
    g.space();
    assert.equal(g.child(282).pname[0], "ALCARAZ");
    assert.deepEqual(g.players.map(without_form), [
      ROSTER[6],
      ROSTER.find(({ name }) => name === draw[opponent]),
    ]);
    g.finish(0);
  }

  assert.equal(g.screen(), "ending");
  assert.equal(g.app.career.cups, 1);

  // The fades are uneven because Flash rounds alpha down.
  const ending = g.child(351);

  const stay = (frame) => {
    let n = 0;

    until(
      () => ending._currentframe !== frame,
      () => {
        g.run(1);
        n++;
      },
    );

    return n;
  };

  stay(1);
  assert.deepEqual([2, 3, 4].map(stay), [86, 201, 52]);
  assert.deepEqual([5, 6, 7].map(stay), [1, 31, 31]);
  const lines = new Set();

  until(
    () => ending._currentframe !== 8,
    () => {
      g.run(1);
      if (ending.rows.length) lines.add(ending.rows.at(-1).join(": "));
    },
  );
  assert.deepEqual(
    [...lines],
    [
      ...["1st MATCH", "2nd MATCH", "SEMI FINAL", "FINAL MATCH"].map(
        (round, i) => `${round}: ALCARAZ 3 - 0 ${met[i]}`,
      ),
      "Thank you for playing!",
    ],
  );
  g.space();
  assert.equal(g.screen(), "title");
  assert.deepEqual(g.cues.slice(-2), ["stop 345", 13]);
});

test("losing a semi-final returns to the title, and the next quick match takes net play and control from its players", () => {
  const g = start(3);

  g.enter(24);
  g.run(1);
  g.click(316, 283);

  for (const winner of [0, 0, 1]) {
    g.run(1);
    g.space();
    g.finish(winner);
  }

  assert.equal(g.screen(), "title");
  g.run(1);
  g.enter(QUICK);
  g.run(1);
  g.space();
  const { mcPlayer0, mcPlayer1, pname } = g.child(282);
  const wanted = g.players.flatMap(({ skills }) => [
    skills[4] - 1,
    skills[5] - 1,
  ]);

  assert.deepEqual(
    [mcPlayer0.netplay, mcPlayer0.tech, mcPlayer1.netplay, mcPlayer1.tech],
    wanted,
  );
  assert.deepEqual(pname, ["FEDERER", "NADAL"]);
});

test("the roster has 16 players with three sets of eight skills, stability, ratings, a trait and colors", () => {
  assert.equal(ROSTER.length, 16);
  assert.equal(new Set(ROSTER.map((p) => p.name)).size, 16);
  assert.equal(new Set(ROSTER.map((p) => p.outfit)).size, 16);

  for (const p of ROSTER) {
    assert.deepEqual(
      [
        SURFACES.map((surface) => p.sets[surface].length),
        Object.keys(p.ratings),
      ],
      [[8, 8, 8], SURFACES],
      p.name,
    );
    assert.ok(
      [
        ...Object.values(p.sets).flat(),
        ...Object.values(p.ratings),
        p.stability,
      ].every((n) => Number.isInteger(n) && n >= 1 && n <= 10),
      p.name,
    );
    const total = (surface) =>
      p.sets[surface].reduce((sum, skill) => sum + skill);

    for (const a of SURFACES)
      for (const b of SURFACES)
        if (p.ratings[a] > p.ratings[b])
          assert.ok(
            total(a) - total(b) >= 2 * (p.ratings[a] - p.ratings[b]),
            `${p.name}: ${a} against ${b}`,
          );
    assert.ok(p.trait.text, p.name);
    assert.match(p.outfit + p.racket, /^(#[0-9a-f]{6}){2}$/, p.name);
  }

  // The ratings the user approved.
  const ratings = Object.fromEntries(
    ROSTER.map((p) => [p.name, SURFACES.map((surface) => p.ratings[surface])]),
  );

  assert.deepEqual(
    ["NADAL", "FEDERER", "DJOKOVIC", "SWIATEK"].map((n) => ratings[n]),
    [
      [8, 10, 8],
      [9, 7, 10],
      [10, 9, 9],
      [8, 10, 7],
    ],
  );
});

test("each title item leads to its screens, and the court step of a Tournament has no weather", () => {
  {
    const g = start();

    g.click(31, 24);
    assert.equal(g.screen(), "court");
    g.run(1);
    const court = g.child(420);

    assert.deepEqual(
      [court.mcSky._visible, court.mcOpponent._visible],
      [false, false],
    );
    assert.deepEqual(
      [0, 1, 2].map((i) => [court[`court${i}`], court[`note${i}`]]),
      [
        ["Hard", "Medium, even bounce"],
        ["Clay", "Slow, high bounce"],
        ["Grass", "Fast, low bounce"],
      ],
    );
    const grounds = [0, 1, 2].map((i) => {
      const { mcGround, mcNet } = court[`mcPic${i}`];

      assert.deepEqual([mcGround._id, mcNet._id], [52, 19]);

      return mcGround.tint?.("#5f9700") ?? "#5f9700";
    });

    assert.deepEqual(grounds, [
      COURTS.hard.ground["#5f9700"],
      COURTS.clay.ground["#5f9700"],
      "#5f9700",
    ]);
    g.play_on(GRASS);
    assert.equal(g.screen(), "tournament_init");
    assert.equal(g.court, COURTS.grass);
  }

  const g = start();

  g.click(31, 400);
  assert.equal(g.screen(), "tournament_init");
});

// The match that the title draws, or null.
function match_behind(g) {
  let match = null;
  const { draw } = Movie.prototype;

  Movie.prototype.draw = function () {
    match = this.root;
  };

  texts_of(g.child(31).mcDemo);
  Movie.prototype.draw = draw;

  return match;
}

test("the match behind the title is there from the first picture, also after coming back", () => {
  const g = start();
  const drawn = () => !!match_behind(g);

  assert.equal(g.screen(), "title");
  assert.ok(drawn());
  g.enter(QUICK);
  g.run(1);
  g.space();
  g.leave();
  assert.ok(drawn());
});

test("rain is heard from the start of the match until you leave it, and starts again with the next", () => {
  const g = start();

  const play_in_rain = () => {
    g.enter(QUICK);
    g.root.fixture = {
      ...g.root.fixture,
      weather: { kind: "rain", kmh: 5, angle: 0 },
    };
    g.run(1);
    g.press_space();
  };

  const rain = () => g.cues.filter((cue) => String(cue).includes("632"));

  play_in_rain();
  assert.deepEqual(rain(), [632]);
  g.leave();
  assert.deepEqual(rain(), [632, "stop 632"]);
  play_in_rain();
  assert.deepEqual(rain(), [632, "stop 632", 632]);
});

test("the computer plays at the strength of the settings and knows you from the last match", () => {
  const g = start();

  g.app.settings.opponent = "hard";
  g.enter(QUICK);
  assert.equal(g.root.fixture.opponent, "hard");
  assert.equal(g.root.fixture.memory, undefined);
  g.run(1);
  g.space();
  g.finish(0);
  g.leave();
  g.enter(QUICK);
  assert.ok(g.root.fixture.memory.length > 0);
});

const chosen = ({ mcBoard }) => {
  const lit = [0, 1, 2].filter((i) => !mcBoard[`mcRating${i}`].tint);

  assert.deepEqual([lit.length, mcBoard.mcMark._x], [1, 17 + 74 * lit[0]]);

  return lit[0];
};

test("the tournament court is marked on player select and reaches the bracket and match", () => {
  const g = start();

  g.enter(24, GRASS);
  g.run(1);
  assert.equal(chosen(g.child(316)), 2);
  assert.equal(g.child(316).mcTabs._visible, false);
  g.click(316, 283);
  assert.equal(g.screen(), "tournament");
  assert.equal(g.child(337).event_txt, "GRASS COURT");
  g.run(1);
  g.space();
  assert.equal(g.court, COURTS.grass);
});

function season(seed) {
  const g = start(seed);

  g.enter(400);
  g.run(1);
  g.click(316, 283 + 6);

  return g;
}

const play = (g, winner) => {
  assert.equal(g.screen(), "tournament");
  g.run(1);
  g.space();
  g.finish(winner);
};

function watch_ending(g) {
  assert.equal(g.screen(), "ending");
  const ending = g.child(351);
  const lines = new Set();
  let title;

  const watch = () => {
    g.run(1);
    if (ending._currentframe === 2)
      title ??= texts_of(ending.mcPage).find((text) =>
        /title|championship/i.test(text),
      );
    if (ending._currentframe === 8)
      if (ending.rows.length) lines.add(ending.rows.at(-1).join(": "));
  };

  until(() => ending._currentframe >= 9, watch);

  return [title, [...lines]];
}

test("a season visits the four events in order, and winning all 16 matches is a Grand Slam", () => {
  const g = season();
  const headers = [];

  for (const [i, { court }] of EVENTS.entries()) {
    for (let round = 0; round < 4; round++) {
      assert.equal(g.court, court);
      assert.equal(g.root.cup.draw[0], "ALCARAZ");
      assert.equal(new Set(g.root.cup.draw).size, 16);
      assert.equal(
        g.child(337).match_txt,
        ["1st MATCH", "2nd MATCH", "SEMI FINAL", "FINAL MATCH"][round],
      );
      if (!round) headers.push(g.child(337).event_txt);
      play(g, 0);
    }

    assert.equal(g.root.cup.titles.length, i + 1);
  }

  const { titles, slams, cups } = g.app.career;

  assert.deepEqual([titles, slams, cups], [[1, 1, 1, 1], 1, 0]);
  assert.deepEqual(headers, [
    "MELBOURNE - HARD  1/4     TITLES 0",
    "PARIS - CLAY  2/4     TITLES 1",
    "LONDON - GRASS  3/4     TITLES 2",
    "NEW YORK - HARD NIGHT  4/4     TITLES 3",
  ]);
  assert.deepEqual(watch_ending(g), [
    "GRAND SLAM! ALL FOUR TITLES",
    [
      "MELBOURNE: WON",
      "PARIS: WON",
      "LONDON: WON",
      "NEW YORK: WON",
      "Thank you for playing!",
    ],
  ]);
  g.space();
  assert.equal(g.screen(), "title");
});

test("a season goes on after a loss, keeps its titles and does not claim a lost final", () => {
  const g = season(5);

  for (let round = 0; round < 4; round++) play(g, 0); // Melbourne
  play(g, 1); // Paris
  play(g, 0);
  play(g, 1); // London, second round
  assert.equal(
    g.child(337).event_txt,
    "NEW YORK - HARD NIGHT  4/4     TITLES 1",
  );
  assert.equal(g.child(337).match_txt, "1st MATCH");
  for (const winner of [0, 0, 0, 1]) play(g, winner);
  assert.deepEqual(watch_ending(g), [
    "YOU WON 1 OF 4 TITLES",
    [
      "MELBOURNE: WON",
      "PARIS: LOST",
      "LONDON: LOST",
      "NEW YORK: LOST",
      "Thank you for playing!",
    ],
  ]);
});

test("a season without a title returns to the title screen, and does not wait", () => {
  const g = season(2);

  for (let event = 0; event < 4; event++) play(g, 1);
  assert.equal(g.screen(), "title");
  assert.equal(g.app.career.season, null);
});

test("a season you left waits for you, and a new one starts afresh", () => {
  const g = season(4);

  for (let round = 0; round < 5; round++) play(g, 0);
  const at = (match) => [match.event_txt, match.match_txt, match.vs_txt];
  const before = at(g.child(337));
  const saved = load_career(() => ({
    getItem: () => JSON.stringify(g.app.career),
  }));
  // Another visit.
  const next = start(9, { career: saved });

  next.enter(400);
  assert.equal(next.screen(), "resume");
  next.run(1);
  next.press_space();
  assert.deepEqual(at(next.child(337)), before);
  assert.deepEqual(next.root.cup.rounds, g.root.cup.rounds);
  play(next, 0);
  assert.equal(next.child(337).match_txt, "SEMI FINAL");
  next.run(1);
  next.space();
  next.leave();
  next.run(1);
  next.enter(400);
  next.run(1);
  next.press(next.child(627).mcNew, 100, 20);
  assert.equal(next.screen(), "tournament_init");
  next.run(1);
  next.click(316, 283);
  assert.equal(next.child(337).event_txt, "MELBOURNE - HARD  1/4     TITLES 0");
});

test("a tournament after a season ends after its one event", () => {
  for (const winners of [[1], [0, 0, 0, 0]]) {
    const g = season();

    g.run(1);
    g.space();
    g.leave();
    g.run(1);
    g.enter(24);
    g.run(1);
    assert.equal(g.child(316).mcTabs._visible, false);
    g.click(316, 283);
    for (const winner of winners) play(g, winner);
    assert.equal(g.screen(), winners[0] ? "title" : "ending");
    if (!winners[0])
      assert.equal(watch_ending(g)[0], "YOU WIN THE CHAMPIONSHIP");
  }
});

const NADAL_PN = 1;

const hover = (g, clip, id) => {
  const m = child(clip, id)._world();

  g.movie.mouse_move(m[4] + 8, m[5] + 8);
};

const shown = (select) => [...EIGHT, 8].map((i) => select[`mcBar${i}`].num_txt);

test("hovering a player shows their set for the chosen court, stability, ratings and trait", () => {
  const nadal = ROSTER[NADAL_PN];

  for (const [card, surface] of [
    [HARD, "hard"],
    [CLAY, "clay"],
    [GRASS, "grass"],
  ]) {
    const g = start();

    g.enter(24, card);
    g.run(1);
    const select = g.child(316);

    hover(g, select, 283 + NADAL_PN);
    g.run(4);
    assert.ok([...EIGHT, 8].every((i) => select[`mcBar${i}`]._visible));
    assert.deepEqual(shown(select), [...nadal.sets[surface], nadal.stability]);
    assert.deepEqual(
      [0, 1, 2].map((i) => select.mcBoard[`mcRating${i}`].txt),
      [8, 10, 8],
    );
    assert.equal(chosen(select), SURFACES.indexOf(surface));
    assert.equal(select.figure.player, nadal);
    assert.equal(select.trait_txt, "Left-handed");
  }
});

test("a double-click does not pick on the next screen too", () => {
  const g = start();

  const twice = (x, y) => {
    g.movie.mouse_move(x, y);

    for (let i = 0; i < 2; i++) {
      g.movie.mouse_down();
      g.movie.mouse_up();
      g.run(5);
    }
  };

  const [, , , , x, y] = child(g.child(31), 24)._m;

  twice(x + 40, y + 8);
  assert.equal(g.screen(), "court");
  g.run(10);
  twice(100, 200);
  assert.equal(g.screen(), "court", "a click only chooses");
  g.leave();
  g.run(1);
  g.click(31, QUICK);
  g.run(10);
  twice(60, 110);
  assert.deepEqual(g.root.quick.picks, [ROSTER[0]]);
  g.click(316, 284);
  g.run(1);
  g.press_space(); // the second press of a double one
  assert.equal(g.screen(), "court");
  g.press_space();
  assert.equal(g.screen(), "versus");
});

test("the season tabs start at hard and change only what is shown", () => {
  const g = start();

  g.enter(400);
  g.run(1);
  const select = g.child(316);

  const tab = (i) => {
    hover(g, select.mcTabs, 433 + i);
    g.movie.mouse_down();
    g.movie.mouse_up();
  };

  const nadal = ROSTER[NADAL_PN];

  assert.equal(select.mcTabs._visible, true);
  tab(2); // before any player is shown
  assert.equal(select.mcBar0._visible, false);
  tab(0);
  hover(g, select, 283 + NADAL_PN);
  g.run(4);
  assert.deepEqual(shown(select), [...nadal.sets.hard, nadal.stability]);

  for (const pn of [4, 5, 6, 7]) {
    hover(g, select, 283 + pn);
    g.run(2);
  }

  const marks = [1, 2, 0].map((i) => {
    tab(i);
    assert.deepEqual(
      shown(select),
      [...nadal.sets[SURFACES[i]], nadal.stability],
      `tab ${i}`,
    );

    return chosen(select);
  });

  assert.deepEqual(marks, [1, 2, 0]);
  tab(1);
  assert.equal(g.screen(), "tournament_init");
  assert.equal(g.court, COURTS.hard);
  g.click(316, 283);
  assert.equal(g.court, COURTS.hard); // Melbourne, whatever tab was open
});

test("steady players are nearly always Normal and unstable ones often swing", () => {
  const tally = (stability) => {
    const random = seeded(11);
    const counts = {};

    for (let i = 0; i < 2000; i++) {
      const { form } = draw_form(
        { ...ROSTER[0], stability },
        COURTS.hard,
        random,
      );

      counts[form] = (counts[form] ?? 0) + 1;
    }

    return counts;
  };

  const [steady, wild] = [tally(9), tally(4)];

  assert.ok(steady.Normal > 2000 * 0.83, JSON.stringify(steady));
  assert.ok(wild.Normal < 2000 * 0.55, JSON.stringify(wild));

  for (const [name, share] of [
    ["On fire", 0.3],
    ["Good", 0.35],
    ["Off day", 0.35],
  ]) {
    assert.ok(
      Math.abs(wild[name] / (2000 - wild.Normal) - share) < 0.05,
      `${name}: ${wild[name]}`,
    );
  }
});

test("a form moves the right number of skills the right way, within 1 to 10", () => {
  const random = seeded(3);
  const moves = {
    "On fire": [6, 2, 3],
    Good: [3, 1, 1],
    Normal: [0, 0, 0],
    "Off day": [4, -3, -1],
  };
  const steps = new Set();

  for (const flat of [1, 2, 5, 9, 10]) {
    // 2 and 9 are where a change can pass the limit
    const player = { stability: 1, sets: { hard: EIGHT.map(() => flat) } };

    for (let i = 0; i < 300; i++) {
      const { form, skills } = draw_form(player, COURTS.hard, random);

      assert.ok(
        skills.every((n) => n >= 1 && n <= 10),
        `${form}: ${skills}`,
      );
      const changes = skills.map((n) => n - flat).filter(Boolean);
      const [count, low, high] = moves[form];
      const room = high > 0 ? flat < 10 : flat > 1;

      assert.equal(changes.length, room ? count : 0, `${form} from ${flat}`);

      if (flat === 5) {
        assert.ok(
          changes.every((n) => n >= low && n <= high),
          `${form}: ${changes}`,
        );
        for (const n of changes) steps.add(n);
      }
    }
  }

  assert.deepEqual(
    [...steps].sort((a, b) => a - b),
    [-3, -2, -1, 1, 2, 3],
  );
});

function form_row(g, i) {
  const board = g.child(337).mcBoard;
  const read = (clip) => ({ txt: clip.txt, tint: clip.tint?.("#ffff00") });

  return {
    name: board[`name${i}`],
    form: read(board[`mcForm${i}`]),
    cells: EIGHT.map((j) => read(board[`mcCell${i}${j}`])),
  };
}

test("each tournament match draws a fresh form for both players, shows it, and gives the match copies", () => {
  const roster = JSON.stringify(ROSTER);
  const seen = [new Set(), new Set()];

  for (let seed = 1; seed <= 12; seed++) {
    const g = season(seed);

    for (let round = 0; round < 6; round++) {
      const { surface } = g.court;
      const rows = [0, 1].map((i) => form_row(g, i));

      g.run(1);
      g.space();
      g.players.forEach((player, i) => {
        const base = player.sets[surface];
        const changes = player.skills.map((n, j) => n - base[j]);
        const { name, form: shown_form, cells } = rows[i];

        assert.equal(name, player.name);
        const form = Object.values(FORMS).find(
          (f) => f.name.toUpperCase() === shown_form.txt,
        );
        // A skill already at 10 cannot rise.
        const room = base.filter((n) =>
          form.by[0] > 0 ? n < 10 : n > 1,
        ).length;

        assert.equal(
          changes.filter(Boolean).length,
          Math.min(form.count, room),
          form.name,
        );
        assert.deepEqual(
          cells.map(({ txt }) => txt),
          changes.map((n) => (n > 0 ? `+${n}` : n || "")),
        );
        assert.deepEqual(
          cells.map(({ tint }) => tint),
          changes.map((n) => (n < 0 ? "#ff6600" : undefined)),
        );
        assert.equal(
          shown_form.tint,
          changes.some((n) => n < 0) ? "#ff6600" : undefined,
        );
        seen[i].add(form.name);
        assert.notEqual(
          player,
          ROSTER.find((p) => p.name === player.name),
        );
      });
      g.finish(0);
    }
  }

  assert.equal(JSON.stringify(ROSTER), roster);
  for (const forms of seen) assert.equal(forms.size, 4, [...forms].join());
});

test("the match plays with the formed set of the court being played", () => {
  const g = start();

  g.enter(24, CLAY);
  g.run(1);
  g.app.random = () => 0.001; // both are on fire
  g.click(316, 283);
  g.run(1);
  g.space();
  const [you, com] = g.players;
  const { mcPlayer0, mcPlayer1 } = g.child(282);

  assert.deepEqual(
    [mcPlayer0.spin, mcPlayer1.spin],
    [you.skills[6], com.skills[6]],
  );
  assert.deepEqual(
    [mcPlayer0.stamina, mcPlayer1.stamina],
    [you.skills[7], com.skills[7]],
  );
  assert.notDeepEqual(you.skills, you.sets.clay);
  assert.ok(you.skills.every((n, j) => n >= you.sets.clay[j]));
});

test("the settings screen changes and shows each setting, keeps the music on, and goes back with Space", () => {
  const g = start();
  let saves = 0;

  g.app.on_settings = () => {
    saves++;
  };

  g.click(31, 576);
  g.run(1);
  assert.equal(g.screen(), "settings");
  const screen = g.child(570);
  const { settings } = g.app;

  assert.deepEqual([screen.mcMusic.num_txt, screen.mcSound.num_txt], [10, 10]);
  g.press(screen.mcMusic, 100);
  g.press(screen.mcSound, 2);
  g.press(screen.mcEffects);
  g.press(screen.mcServe);
  g.press(screen.mcUmpire);
  g.app.lesson.hit = 7;
  g.press(screen.mcTips);
  assert.equal(g.app.lesson.hit, 0); // switched on again, the tips start from the beginning
  assert.equal(settings.opponent, "normal");
  const levels = [8, 100, 125, 215, 230, 320].map((x) => {
    g.press(screen.mcOpponent, x);

    return settings.opponent;
  });

  assert.deepEqual(levels, [
    "easy",
    "easy",
    "normal",
    "normal",
    "hard",
    "hard",
  ]);
  assert.deepEqual(
    [0, 1, 2].map((i) => !!screen.mcOpponent[`mcLevel${i}`].tint),
    [true, true, false],
  );
  assert.deepEqual(settings, {
    music: 5,
    sound: 0,
    umpire: false,
    effects: false,
    serve_board: false,
    opponent: "hard",
    smooth: true,
    tips: false,
  });
  assert.deepEqual(
    [screen.mcMusic.num_txt, screen.mcSound.num_txt, saves],
    [5, 0, 12],
  );
  g.press(screen.mcEffects);
  assert.equal(settings.effects, true);
  assert.ok(!g.cues.includes("stop 13"));
  assert.equal(g.cues.filter((id) => id === 13).length, 1); // the title music never restarts
  g.space();
  assert.equal(g.screen(), "title");
  g.enter(QUICK, CLAY);
  g.run(1);
  g.space();
  const texts = texts_of(g.child(282).mcScore);

  assert.ok(
    !texts.includes("KM/H") &&
      texts.some((text) => String(text).startsWith("FEDERER")),
    texts.join(),
  );
});

test("scoreboards stand out on every court: none has the colors of a court or its stadium", () => {
  for (const id of [32, 257, 511, 521, 563, 581, 592])
    assert.ok(
      game.shapes[id].paths.some(({ fill }) => fill === "navy"),
      `${id}`,
    );

  for (const { ground = {}, walls } of Object.values(COURTS)) {
    for (const color of [...Object.values(ground), ...walls])
      assert.notEqual(color, NAVY);
  }
});

function versus(options) {
  const g = start(1, options);

  g.enter(24, CLAY);
  g.run(1);
  g.click(316, 283 + 6);
  g.run(1);
  g.press_space();
  g.run(1);

  return g;
}

test("the VS card comes between the bracket and the match, and the report after it, which counts the match", () => {
  let saves = 0;
  const g = versus({
    on_career: () => {
      saves++;
    },
  });
  const { career } = g.app;

  assert.equal(g.screen(), "versus");
  g.press_space();
  assert.equal(g.screen(), "play");
  saves = 0;
  const rival = g.child(282).pname[1];

  g.to_report();
  assert.equal(g.screen(), "news");
  assert.ok(g.root.report.headline.length > 5);
  const { memory, ...result } = career.rivals[rival];

  assert.deepEqual(
    [career.played, career.won, result, memory.length, saves],
    [1, 1, { won: 1, lost: 0 }, 5, 1],
  );
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), "tournament");
  assert.equal(g.root.cup.rounds.length, 1);
});

test("the umpire calls the score, and the music follows the match", () => {
  const said = [],
    moods = [];
  const g = versus({
    on_say: (text) => said.push(text),
    on_mood: (name) => moods.push(name),
    on_fanfare: () => moods.push("fanfare"),
  });

  g.press_space();
  const match = g.child(282);

  Object.assign(match, { gpoint: [2, 0], point: [3, 0] });
  g.run(1);
  assert.deepEqual(moods.slice(-3), ["groove", "", "heart"]);
  match.play_winner = 0;
  match.start_score();
  assert.equal(said.at(-1), "Game, set and match, Alcaraz");
  g.run(1);
  g.press_space();
  assert.equal(moods.at(-1), "fanfare");
  g.run(1);
  g.press_space();
  assert.equal(moods.at(-1), "groove");
});

test("a quick match gets a report, and does not count", () => {
  const g = start();

  g.enter(QUICK);
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), "play");
  g.to_report();
  assert.equal(g.screen(), "news");
  assert.equal(g.app.career.played, 0);
});

test("the trophy room dresses you in an outfit you have opened, and not in one you have not", () => {
  const g = versus();
  const { career } = g.app;

  career.won = 3;
  g.press_space();
  g.leave();
  g.run(1);
  g.click(31, 599);
  g.run(1);
  assert.equal(g.screen(), "trophies");
  const { mcOutfits } = g.child(603);

  g.press(mcOutfits, 73 * 6 + 20);
  assert.equal(career.outfit, "own");
  g.press(mcOutfits, 73 + 20);
  assert.equal(career.outfit, "night");
  g.press_space();
  assert.equal(g.screen(), "title");
  g.enter(24, CLAY);
  g.run(1);
  g.click(316, 283 + 6);
  g.run(1);
  g.press_space();
  assert.equal(g.players[0].outfit, "#23243a");
  assert.equal(ROSTER[6].outfit, "#e3172a");
  assert.notEqual(g.players[1].outfit, "#23243a");
});

test("a match plays behind the title, except with effects off", () => {
  const g = start();

  const now = () => {
    const { mcPlayer0, mcPlayer1, mcBall } = match_behind(g);

    return [mcPlayer0.stat, mcPlayer1.stat, mcBall.vy];
  };

  const before = now();
  // At any one moment the players can stand as they did at first, so look at all of them.
  const moments = Array.from({ length: 60 }, () => (g.run(1), String(now())));

  assert.ok(moments.some((moment) => moment !== String(before)));
  assert.equal(child(g.child(31), 16)._visible, false);
  g.app.settings.effects = false;
  g.enter(QUICK);
  g.run(1);
  g.press_space();
  g.leave();
  g.run(1);
  assert.equal(match_behind(g), null);
  assert.equal(child(g.child(31), 16)._visible, true);
});

test("the secret turns all the fans behind the title into fans of Vietnam", () => {
  const g = start();
  let told = 0;

  match_behind(g).all_for_vietnam = () => told++;
  g.movie.secret();
  assert.equal(told, 1);
});

test("every screen before and after a match has a way back", () => {
  const BACK = 620;

  const back = (g, id) => {
    g.run(1);
    g.click(id, BACK);
    g.run(1);

    return g.screen();
  };

  const g = start();

  g.click(31, 576);
  assert.equal(back(g, 570), "title");
  g.click(31, 599);
  assert.equal(back(g, 603), "title");
  g.enter(QUICK, CLAY);
  assert.equal(back(g, 601), "court");
  g.run(10);
  g.press(g.child(420).mcSpace, 60); // the same court again, with a click on the picture of Space
  g.run(14);
  assert.deepEqual([g.screen(), g.court], ["versus", COURTS.clay]);
  g.leave();
  g.run(1);
  g.click(31, QUICK);
  for (const pn of [4, 5]) g.click(316, 283 + pn);
  assert.equal(back(g, 420), "tournament_init");
  assert.deepEqual(
    [g.child(316).logo608, g.root.quick.picks],
    ["SELECT OPPONENT", [ROSTER[4]]],
  );
  assert.equal(back(g, 316), "tournament_init");
  assert.deepEqual(
    [g.child(316).logo608, g.root.quick.picks],
    ["SELECT YOUR PLAYER", []],
  );
  assert.equal(back(g, 316), "title");
  g.enter(24, CLAY);
  assert.equal(back(g, 316), "court");
  g.play_on(GRASS);
  assert.equal(g.screen(), "tournament_init");
  assert.equal(g.court, COURTS.grass);
  g.run(1);
  g.click(316, 283 + 6);
  assert.equal(back(g, 337), "title");
  g.enter(400);
  assert.equal(back(g, 316), "title");
  assert.equal(back(versus(), 601), "title");
  g.enter(QUICK);
  g.run(1);
  g.press_space();
  g.to_report();
  assert.equal(g.screen(), "news");
  assert.equal(back(g, 602), "title");
});

// Plays the match on the bracket as far as its report, and leaves there.
function leave_at_report(g, winner, low = 0) {
  g.run(1);
  g.space();
  g.to_report(winner, low);
  assert.equal(g.screen(), "news");
  g.run(1);
  g.click(602, 620);
  g.run(1);
  assert.equal(g.screen(), "title");
}

// Another visit, which goes on with the saved season.
function come_back(g) {
  const next = start(9, {
    career: load_career(() => ({
      getItem: () => JSON.stringify(g.app.career),
    })),
  });

  next.enter(400);
  if (next.screen() !== "resume") return next;
  next.run(1);
  next.press_space();
  next.run(1);

  return next;
}

test("a season match left at its report has been played, however long it was", () => {
  const at = (g) => [g.child(337).event_txt, g.child(337).match_txt];
  const g = season();
  const [, first] = g.child(337).vs_txt.split(" vs ");

  leave_at_report(g, 0, 3); // 5-3
  const next = come_back(g);

  assert.deepEqual(at(next), [
    "MELBOURNE - HARD  1/4     TITLES 0",
    "2nd MATCH",
  ]);
  assert.equal(next.root.cup.rival, first);
  assert.equal(next.root.cup.rounds[0][0].low, 3);

  leave_at_report(next, 1);
  const paris = come_back(next);

  assert.deepEqual(at(paris), ["PARIS - CLAY  2/4     TITLES 0", "1st MATCH"]);
  for (let round = 0; round < 3; round++) play(paris, 0);
  leave_at_report(paris, 0);
  const london = come_back(paris);

  assert.deepEqual(at(london), [
    "LONDON - GRASS  3/4     TITLES 1",
    "1st MATCH",
  ]);
  assert.deepEqual(
    [london.app.career.titles, london.app.career.played],
    [[0, 1, 0, 0], 6],
  );
  play(london, 1);
  leave_at_report(london, 1); // the season's last match
  assert.equal(come_back(london).screen(), "tournament_init");
});

test("music stops when its screen is left", () => {
  const playing = new Set(),
    stopped = [];
  let mood = "";
  const g = start(1, {
    on_sound: (id, { loops, stop }) =>
      stop ? playing.delete(id) : loops > 1 && playing.add(id),
    on_mood: (name) => {
      mood = name;
    },
  });

  g.click(31, QUICK);
  assert.deepEqual([...playing], []);
  for (const pn of [0, 1]) g.click(316, 283 + pn);
  assert.deepEqual([...playing], [14]);
  for (const id of [420, 316, 316]) g.click(id, 620);
  assert.deepEqual([g.screen(), ...playing], ["title", 13]);
  g.enter(24);
  g.run(1);
  g.click(316, 283);
  for (let round = 0; round < 4; round++) play(g, 0);
  assert.deepEqual([g.screen(), mood], ["ending", ""]);
  const season = start(1, {
    on_sound: (id, { stop }) => stop && stopped.push(id),
  });

  season.enter(400);
  assert.ok(stopped.includes(13), "a season stops the title music");
});

test("only Space goes on from a screen", () => {
  const g = start();

  g.click(31, 576);
  g.movie.key_down(39);
  g.run(20);
  assert.equal(g.screen(), "settings");
  g.press_space();
  assert.equal(g.screen(), "title");
});
