import assert from 'node:assert/strict';
import { load_career } from '../src/career.js';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Movie } from '../src/player.js';
import { COURTS, draw_form, EVENTS, FORMS, ROSTER } from '../src/players.js';
import { ROOT, buttons, scripts } from '../src/screens.js';
import { NAVY } from '../src/boards.js';
import { weather_text } from '../src/weather.js';
import { seeded } from '../src/util.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const SPACE = 32;
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const [HARD, CLAY, GRASS] = [425, 426, 427]; // the court cards
const without_form = ({ skills, ...player }) => player;

function start(seed = 1, options) {
  const cues = [];
  const movie = new Movie(game, ROOT, {
    scripts, buttons, random: seeded(seed), onSound: (id, cue) => cues.push(cue.stop ? `stop ${id}` : id), date: () => '2026-12-24', ...options,
  });
  const { root } = movie;
  const run = (n) => { for (let i = 0; i < n; i++) movie.step(); };
  run(1);
  const g = {
    movie, root, cues, run,
    screen: () => Object.entries(game.sprites[ROOT].labels).find(([, f]) => f === root._currentframe)?.[0],
    child: (id) => [...root._children.values()].find((c) => c._id === id),
    press: (clip, x = 70, y = 15) => {
      const [a, , , d, tx, ty] = clip._m;
      movie.mouseMove(tx + a * x, ty + d * y);
      movie.mouseDown();
      movie.mouseUp();
    },
    // Clicks a button through the mouse, like a person would. The court step and the player select first settle.
    click: (screen, id) => {
      if (screen === 420 || screen === 316) run(10);
      const { _m: m } = [...g.child(screen)._children.values()].find((c) => c._id === id);
      movie.mouseMove(m[4] + 8, m[5] + 8);
      movie.mouseDown();
      movie.mouseUp();
    },
    leave: () => movie.act(() => g.child(282).end_match_quit()),
    enter: (item, court = HARD) => {
      g.click(31, item);
      if (item === 400) return;
      g.click(420, court);
    },
    press_space: () => { movie.keyDown(SPACE); movie.keyUp(SPACE); run(13); },
    space: () => {
      g.press_space();
      if (!['versus', 'news'].includes(g.screen())) return;
      run(1);
      g.press_space();
    },
    finish: (winner) => {
      const match = g.child(282);
      Object.assign(match, { gpoint: winner ? [0, 2] : [2, 0], point: winner ? [0, 3] : [3, 0], play_winner: winner });
      match.start_score();
      run(1);
      g.space();
      run(winner ? 32 : 1); // the losing message fades in first
      g.space();
    },
  };
  return g;
}

test('exhibition: title, setup, match, title again', () => {
  const g = start();
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues, [13]);
  g.enter(23);
  assert.equal(g.screen(), 'edit');
  g.run(1);
  const setup = g.child(51);
  const chosen = [0, 1].map((i) => EIGHT.map((j) => setup[`mcNum${i}${j}`].num));
  g.space();
  assert.equal(g.screen(), 'play');
  assert.equal(g.root.match_mode, 0);
  assert.deepEqual(g.root.players.map((p) => p.skills), chosen.map((nums) => nums.map((num) => num + 1)));
  assert.deepEqual(g.root.players.map(without_form), [{ name: 'YOU' }, { name: 'COM' }]);
  assert.equal(g.root.court, COURTS.hard);
  assert.equal(g.root.modern, true);
  const { players, weather } = g.root;
  g.finish(0);
  assert.equal(g.screen(), 'play');
  assert.equal(g.root.players, players);
  assert.notEqual(g.root.weather, weather);
  g.leave();
  g.run(1);
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues.filter((c) => ![3, 4, 49].includes(c)), [13, 'stop 13', 14, 'stop 14', 13]);
});

test('tournament: four wins lead to the ending with four results', () => {
  const g = start();
  g.enter(24);
  assert.equal(g.screen(), 'tournament_init');
  g.run(1);
  g.click(316, 283 + 6);
  for (const [i, round] of ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'].entries()) {
    assert.equal(g.screen(), 'tournament');
    assert.equal(g.child(337).match_txt, round);
    const opponent = g.root.tdat.findIndex((p) => g.child(337).vs_txt === `ALCARAZ vs ${p.name}`);
    assert.ok(opponent >= 2 ** i && opponent < 2 ** (i + 1), `${round} against number ${opponent}`);
    g.run(1);
    g.space();
    assert.equal(g.child(282).pname[0], 'ALCARAZ');
    assert.deepEqual(g.root.players.map(without_form), [ROSTER[6], g.root.tdat[opponent]]);
    g.finish(0);
  }
  assert.equal(g.screen(), 'ending');
  assert.equal(g.movie.career.cups, 1);
  assert.equal(g.root.result_txt.length, 4);
  assert.match(g.root.result_txt[3], /^ALCARAZ 3 - 0 [A-Z]+$/);

  // The fades are uneven because Flash rounds alpha down.
  const ending = g.child(351);
  const stay = (frame) => {
    let n = 0;
    while (ending._currentframe === frame) { g.run(1); n++; }
    return n;
  };
  stay(1);
  assert.deepEqual([2, 3, 4].map(stay), [86, 201, 52]);
  assert.deepEqual([5, 6, 7].map(stay), [1, 31, 31]);
  const lines = new Set();
  while (ending._currentframe === 8) {
    g.run(1);
    lines.add(`${ending.mcMes.mes0}: ${ending.mcMes.mes1}`);
  }
  assert.deepEqual([...lines], [
    `1st MATCH: ${g.root.result_txt[0]}`, `2nd MATCH: ${g.root.result_txt[1]}`,
    `SEMI FINAL: ${g.root.result_txt[2]}`, `FINAL MATCH: ${g.root.result_txt[3]}`,
    'Thank you: for playing!',
  ]);
  g.space();
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues.slice(-2), ['stop 345', 13]);
});

test('losing a semi-final returns to the title, and the next exhibition takes net play and control from its bars', () => {
  const g = start(3);
  g.enter(24);
  g.run(1);
  g.click(316, 283);
  for (const winner of [0, 0, 1]) {
    g.run(1);
    g.space();
    g.finish(winner);
  }
  assert.equal(g.screen(), 'title');
  g.run(1);
  g.enter(23);
  g.run(1);
  const setup = g.child(51);
  const chosen = [setup.mcNum04.num, setup.mcNum05.num, setup.mcNum14.num, setup.mcNum15.num];
  g.space();
  const { mcPlayer0, mcPlayer1, pname } = g.child(282);
  assert.deepEqual([mcPlayer0.netplay, mcPlayer0.tech, mcPlayer1.netplay, mcPlayer1.tech], chosen);
  assert.deepEqual(pname, ['YOU', 'COM']);
});

test('the draw keeps all 16 players once each, with the chosen one first', () => {
  for (let pn = 0; pn < 16; pn++) {
    const { root } = start(pn + 1);
    const before = [...root.tdat];
    root.tdat_shuffle(pn);
    assert.equal(root.tdat[0], before[pn]);
    assert.deepEqual(new Set(root.tdat), new Set(before));
    assert.equal(root.tdat.length, 16);
  }
});

test('the roster has 16 players with three sets of eight skills, stability, ratings, a trait and colours', () => {
  assert.equal(ROSTER.length, 16);
  assert.equal(new Set(ROSTER.map((p) => p.name)).size, 16);
  assert.equal(new Set(ROSTER.map((p) => p.outfit)).size, 16);
  for (const p of ROSTER) {
    assert.deepEqual([p.sets.map((set) => set.length), p.ratings.length], [[8, 8, 8], 3], p.name);
    assert.ok([...p.sets.flat(), ...p.ratings, p.stability].every((n) => Number.isInteger(n) && n >= 1 && n <= 10), p.name);
    const totals = p.sets.map((set) => set.reduce((sum, skill) => sum + skill));
    p.ratings.forEach((a, i) => p.ratings.forEach((b, j) => {
      if (a > b) assert.ok(totals[i] - totals[j] >= 2 * (a - b), `${p.name}: ${totals} against ${p.ratings}`);
    }));
    assert.ok(p.trait.text, p.name);
    assert.match(p.outfit + p.racket, /^(#[0-9a-f]{6}){2}$/, p.name);
  }
  // The ratings the user approved.
  const ratings = Object.fromEntries(ROSTER.map((p) => [p.name, p.ratings]));
  assert.deepEqual(['NADAL', 'FEDERER', 'DJOKOVIC', 'SWIATEK'].map((n) => ratings[n]), [[8, 10, 8], [9, 7, 10], [10, 9, 9], [8, 10, 7]]);
});

test('clicking a bar on setup changes that skill in the match, for all eight skills on both sides', () => {
  const g = start();
  g.enter(23);
  g.run(1);
  const setup = g.child(51);
  const wanted = [[1, 2, 3, 4, 5, 6, 7, 8], [10, 9, 8, 7, 6, 5, 4, 3]];
  wanted.forEach((skills, i) => skills.forEach((skill, j) => g.press(setup[`mcNum${i}${j}`], (skill - 1) * 20 + 10, 10)));
  g.space();
  assert.deepEqual(g.root.players.map((p) => p.skills), wanted);
});

test('each title item leads to its screens: the court step comes before Exhibition and Tournament only', () => {
  for (const [item, next] of [[23, 'edit'], [24, 'tournament_init']]) {
    const g = start();
    g.click(31, item);
    assert.equal(g.screen(), 'court');
    g.run(1);
    const court = g.child(420);
    assert.deepEqual([0, 1, 2].map((i) => [court[`court${i}`], court[`note${i}`]]), [
      ['Hard', 'Medium, even bounce'], ['Clay', 'Slow, high bounce'], ['Grass', 'Fast, low bounce'],
    ]);
    const grounds = [0, 1, 2].map((i) => {
      const { mcGround, mcNet } = court[`mcPic${i}`];
      assert.deepEqual([mcGround._id, mcNet._id], [52, 19]);
      return mcGround.colour?.('#5f9700') ?? '#5f9700';
    });
    assert.deepEqual(grounds, [COURTS.hard.ground['#5f9700'], COURTS.clay.ground['#5f9700'], '#5f9700']);
    g.click(420, GRASS);
    assert.equal(g.screen(), next);
    assert.equal(g.root.court, COURTS.grass);
  }
  const g = start();
  g.click(31, 400);
  assert.equal(g.screen(), 'tournament_init');
});

test('the match behind the title is there from the first picture, also after coming back', () => {
  const g = start();
  const drawn = () => {
    let match = false;
    const { draw } = Movie.prototype;
    Movie.prototype.draw = () => { match = true; };
    try { g.child(31).mcDemo.paint(new Proxy({}, { get: () => () => ({ width: 0, addColorStop() {} }), set: () => true }), [1, 0, 0, 1, 0, 0]); } catch { /* the menu needs a real canvas */ }
    Movie.prototype.draw = draw;
    return match;
  };
  assert.equal(g.screen(), 'title');
  assert.ok(drawn());
  g.enter(23);
  g.run(1);
  g.space();
  g.leave();
  assert.ok(drawn());
});

test('Auto makes the next opponent harder after a win, says so and remembers it', () => {
  const g = start();
  let saves = 0;
  Object.assign(g.movie.settings, { opponent: 'auto', level: 4 });
  g.movie.onSettings = () => { saves++; };
  g.click(31, 629);
  g.run(1);
  g.press_space();
  const match = g.child(282);
  Object.assign(match, { gpoint: [2, 1], point: [3, 0], play_winner: 0 });
  match.start_score();
  g.run(1);
  g.press_space();
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'news');
  assert.deepEqual([g.movie.settings.level, g.root.report.level, saves], [5, 5, 1]);
});

test('a quick match is two presses away, against someone else, in some weather', () => {
  for (let seed = 1; seed < 20; seed++) {
    const g = start(seed);
    g.click(31, 629);
    assert.equal(g.screen(), 'versus');
    const [you, them] = g.root.pname;
    assert.notEqual(you, them);
    g.run(1);
    g.press_space();
    assert.equal(g.screen(), 'play');
    assert.ok(g.root.weather.kind);
    assert.equal(g.root.match_mode, 0);
  }
});

test('rain is heard from the start of the match until you leave it, and starts again with the next', () => {
  const g = start();
  g.click(31, 629);
  g.root.weather = { kind: 'rain', kmh: 5, angle: 0 };
  g.run(1);
  g.press_space();
  const rain = () => g.cues.filter((cue) => String(cue).includes('632'));
  assert.deepEqual(rain(), [632]);
  g.leave();
  assert.deepEqual(rain(), [632, 'stop 632']);
});

test('every court card sets its court, and the court reaches the setup screen and the match', () => {
  for (const [card, court] of [[HARD, COURTS.hard], [CLAY, COURTS.clay], [GRASS, COURTS.grass]]) {
    const g = start();
    g.enter(23, card);
    g.run(1);
    assert.equal(g.child(51).court_txt, `${court.name.toUpperCase()} COURT - ${weather_text(g.root.weather)}`);
    g.space();
    assert.equal(g.screen(), 'play');
    assert.equal(g.root.court, court);
  }
});

const chosen = ({ mcBoard }) => {
  const lit = [0, 1, 2].filter((i) => !mcBoard[`mcRating${i}`].colour);
  assert.deepEqual([lit.length, mcBoard.mcMark._x], [1, 17 + 74 * lit[0]]);
  return lit[0];
};

test('the tournament court is marked on player select and reaches the bracket and match', () => {
  const g = start();
  g.enter(24, GRASS);
  g.run(1);
  assert.equal(chosen(g.child(316)), 2);
  assert.equal(g.child(316).mcTabs._visible, false);
  g.click(316, 283);
  assert.equal(g.screen(), 'tournament');
  assert.equal(g.child(337).event_txt, 'GRASS COURT');
  g.run(1);
  g.space();
  assert.equal(g.root.court, COURTS.grass);
});

function season(seed) {
  const g = start(seed);
  g.enter(400);
  g.run(1);
  g.click(316, 283 + 6);
  return g;
}
const play = (g, winner) => {
  assert.equal(g.screen(), 'tournament');
  g.run(1);
  g.space();
  g.finish(winner);
};
function watchEnding(g) {
  assert.equal(g.screen(), 'ending');
  const ending = g.child(351);
  const lines = new Set();
  while (ending._currentframe < 9) {
    g.run(1);
    if (ending._currentframe === 8) lines.add(`${ending.mcMes.mes0}: ${ending.mcMes.mes1}`);
  }
  return [ending.end_txt, [...lines]];
}

test('a season visits the four events in order, and winning all 16 matches is a Grand Slam', () => {
  const g = season();
  const headers = [];
  for (const [i, { court }] of EVENTS.entries()) {
    for (let round = 0; round < 4; round++) {
      assert.equal(g.root.court, COURTS[court]);
      assert.equal(g.root.tdat[0], ROSTER[6]);
      assert.equal(new Set(g.root.tdat).size, 16);
      assert.equal(g.child(337).match_txt, ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'][round]);
      if (!round) headers.push(g.child(337).event_txt);
      play(g, 0);
    }
    assert.equal(g.root.season.titles.length, i + 1);
  }
  const { titles, slams, cups } = g.movie.career;
  assert.deepEqual([titles, slams, cups], [[1, 1, 1, 1], 1, 0]);
  assert.deepEqual(headers, [
    'MELBOURNE - HARD  1/4     TITLES 0', 'PARIS - CLAY  2/4     TITLES 1',
    'LONDON - GRASS  3/4     TITLES 2', 'NEW YORK - HARD NIGHT  4/4     TITLES 3',
  ]);
  assert.deepEqual(watchEnding(g), ['GRAND SLAM! All four titles', [
    'MELBOURNE: WON', 'PARIS: WON', 'LONDON: WON', 'NEW YORK: WON', 'Thank you: for playing!',
  ]]);
  g.space();
  assert.equal(g.screen(), 'title');
});

test('a season goes on after a loss, keeps its titles and does not claim a lost final', () => {
  const g = season(5);
  for (let round = 0; round < 4; round++) play(g, 0); // Melbourne
  play(g, 1); // Paris
  play(g, 0);
  play(g, 1); // London, second round
  assert.equal(g.child(337).event_txt, 'NEW YORK - HARD NIGHT  4/4     TITLES 1');
  assert.equal(g.child(337).match_txt, '1st MATCH');
  for (const winner of [0, 0, 0, 1]) play(g, winner);
  assert.deepEqual(watchEnding(g), ['You won 1 of 4 titles', [
    'MELBOURNE: WON', 'PARIS: LOST', 'LONDON: LOST', 'NEW YORK: LOST', 'Thank you: for playing!',
  ]]);
});

test('a season without a title returns to the title screen, and does not wait', () => {
  const g = season(2);
  for (let event = 0; event < 4; event++) play(g, 1);
  assert.equal(g.screen(), 'title');
  assert.equal(g.movie.career.season, null);
});

test('a season you left waits for you, and a new one starts afresh', () => {
  const g = season(4);
  for (let round = 0; round < 5; round++) play(g, 0);
  const at = (match) => [match.event_txt, match.match_txt, match.vs_txt];
  const before = at(g.child(337));
  const saved = load_career(() => ({ getItem: () => JSON.stringify(g.movie.career) }));
  // Another visit.
  const next = start(9, { career: saved });
  next.enter(400);
  assert.equal(next.screen(), 'resume');
  next.run(1);
  next.press_space();
  assert.deepEqual(at(next.child(337)), before);
  assert.deepEqual(next.root.rounds, g.root.rounds);
  play(next, 0);
  assert.equal(next.child(337).match_txt, 'SEMI FINAL');
  next.run(1);
  next.space();
  next.leave();
  next.run(1);
  next.enter(400);
  next.run(1);
  next.press(next.child(627).mcNew, 100, 20);
  assert.equal(next.screen(), 'tournament_init');
  next.run(1);
  next.click(316, 283);
  assert.equal(next.child(337).event_txt, 'MELBOURNE - HARD  1/4     TITLES 0');
});

test('a tournament after a season ends after its one event', () => {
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
    assert.equal(g.screen(), winners[0] ? 'title' : 'ending');
    if (!winners[0]) assert.equal(watchEnding(g)[0], 'You win the championship');
  }
});

const NADAL_PN = 1;
const hover = (g, clip, id) => {
  const m = [...clip._children.values()].find((c) => c._id === id)._world();
  g.movie.mouseMove(m[4] + 8, m[5] + 8);
};
const shown = (select) => [...EIGHT, 8].map((i) => select[`mcBar${i}`].num_txt);

test('hovering a player shows their set for the chosen court, stability, ratings and trait', () => {
  const nadal = ROSTER[NADAL_PN];
  for (const [card, surface] of [[HARD, 0], [CLAY, 1], [GRASS, 2]]) {
    const g = start();
    g.enter(24, card);
    g.run(1);
    const select = g.child(316);
    hover(g, select, 283 + NADAL_PN);
    g.run(4);
    assert.ok([...EIGHT, 8].every((i) => select[`mcBar${i}`]._visible));
    assert.deepEqual(shown(select), [...nadal.sets[surface], nadal.stability]);
    assert.deepEqual([0, 1, 2].map((i) => select.mcBoard[`mcRating${i}`].txt), [8, 10, 8]);
    assert.equal(chosen(select), surface);
    assert.equal(select.figure.player, nadal);
    assert.equal(select.trait_txt, 'Left-handed');
  }
});

test('a double-click does not pick on the next screen too', () => {
  const g = start();
  const twice = (x, y) => {
    g.movie.mouseMove(x, y);
    for (let i = 0; i < 2; i++) {
      g.movie.mouseDown();
      g.movie.mouseUp();
      g.run(5);
    }
  };
  const [, , , , x, y] = [...g.child(31)._children.values()].find((c) => c._id === 24)._m;
  twice(x + 40, y + 8);
  assert.equal(g.screen(), 'court');
  g.run(10);
  twice(100, 200);
  assert.equal(g.screen(), 'tournament_init');
});

test('a season stops the title music', () => {
  const g = start();
  g.enter(400);
  assert.ok(g.cues.includes('stop 13'), g.cues.join());
});

test('the season tabs start at hard and change only what is shown', () => {
  const g = start();
  g.enter(400);
  g.run(1);
  const select = g.child(316);
  const tab = (i) => {
    hover(g, select.mcTabs, 433 + i);
    g.movie.mouseDown();
    g.movie.mouseUp();
  };
  const nadal = ROSTER[NADAL_PN];
  assert.equal(select.mcTabs._visible, true);
  tab(2); // before any player is shown
  assert.equal(select.mcBar0._visible, false);
  tab(0);
  hover(g, select, 283 + NADAL_PN);
  g.run(4);
  assert.deepEqual(shown(select), [...nadal.sets[0], nadal.stability]);
  for (const pn of [4, 5, 6, 7]) {
    hover(g, select, 283 + pn);
    g.run(2);
  }
  const marks = [1, 2, 0].map((i) => {
    tab(i);
    assert.deepEqual(shown(select), [...nadal.sets[i], nadal.stability], `tab ${i}`);
    return chosen(select);
  });
  assert.deepEqual(marks, [1, 2, 0]);
  tab(1);
  assert.equal(g.screen(), 'tournament_init');
  assert.equal(g.root.court, COURTS.hard);
  g.click(316, 283);
  assert.equal(g.root.court, COURTS.hard); // Melbourne, whatever tab was open
});

test('the opponent in the bracket is the one whose set for this court is strongest', () => {
  const drawn = (card) => {
    const g = start();
    g.enter(24, card);
    g.run(1);
    const even = (name, sets) => ({ name, stability: 10, ratings: [1, 1, 1], trait: { text: '' }, sets: sets.map((n) => EIGHT.map(() => n)) });
    g.root.tdat.splice(2, 2, even('HARD ONE', [9, 2, 2]), even('CLAY ONE', [2, 9, 2]));
    g.root.tdat_shuffle = () => {};
    g.root.kaisen = 1; // the second round draws from numbers 2 and 3
    g.movie.random = () => 0; // no luck
    g.click(316, 283);
    return g.child(337).vs_txt.split(' vs ')[1];
  };
  assert.deepEqual([drawn(HARD), drawn(CLAY)], ['HARD ONE', 'CLAY ONE']);
});

test('steady players are nearly always Normal and unstable ones often swing', () => {
  const tally = (stability) => {
    const random = seeded(11);
    const counts = {};
    for (let i = 0; i < 2000; i++) {
      const { form } = draw_form({ ...ROSTER[0], stability }, COURTS.hard, random);
      counts[form] = (counts[form] ?? 0) + 1;
    }
    return counts;
  };
  const [steady, wild] = [tally(9), tally(4)];
  assert.ok(steady.Normal > 2000 * 0.83, JSON.stringify(steady));
  assert.ok(wild.Normal < 2000 * 0.55, JSON.stringify(wild));
  for (const [name, share] of [['On fire', 0.3], ['Good', 0.35], ['Off day', 0.35]]) {
    assert.ok(Math.abs(wild[name] / (2000 - wild.Normal) - share) < 0.05, `${name}: ${wild[name]}`);
  }
});

test('a form moves the right number of skills the right way, within 1 to 10', () => {
  const random = seeded(3);
  const moves = { 'On fire': [6, 2, 3], Good: [3, 1, 1], Normal: [0, 0, 0], 'Off day': [4, -3, -1] };
  const steps = new Set();
  for (const flat of [1, 2, 5, 9, 10]) { // 2 and 9 are where a change can pass the limit
    const player = { stability: 1, sets: [EIGHT.map(() => flat)] };
    for (let i = 0; i < 300; i++) {
      const { form, skills } = draw_form(player, COURTS.hard, random);
      assert.ok(skills.every((n) => n >= 1 && n <= 10), `${form}: ${skills}`);
      const changes = skills.map((n) => n - flat).filter(Boolean);
      const [count, low, high] = moves[form];
      const room = high > 0 ? flat < 10 : flat > 1;
      assert.equal(changes.length, room ? count : 0, `${form} from ${flat}`);
      if (flat === 5) {
        assert.ok(changes.every((n) => n >= low && n <= high), `${form}: ${changes}`);
        for (const n of changes) steps.add(n);
      }
    }
  }
  assert.deepEqual([...steps].sort((a, b) => a - b), [-3, -2, -1, 1, 2, 3]);
});

function form_row(g, i) {
  const board = g.child(337).mcBoard;
  const read = (clip) => ({ txt: clip.txt, colour: clip.colour?.('#ffff00ff') });
  return { name: board[`name${i}`], form: read(board[`mcForm${i}`]), cells: EIGHT.map((j) => read(board[`mcCell${i}${j}`])) };
}

test('each tournament match draws a fresh form for both players, shows it, and gives the match copies', () => {
  const roster = JSON.stringify(ROSTER);
  const seen = [new Set(), new Set()];
  for (let seed = 1; seed <= 12; seed++) {
    const g = season(seed);
    for (let round = 0; round < 6; round++) {
      const surface = g.root.court.surface;
      const rows = [0, 1].map((i) => form_row(g, i));
      g.run(1);
      g.space();
      g.root.players.forEach((player, i) => {
        const base = player.sets[surface];
        const changes = player.skills.map((n, j) => n - base[j]);
        const { name, form: shown_form, cells } = rows[i];
        assert.equal(name, player.name);
        const form = Object.values(FORMS).find((f) => f.name.toUpperCase() === shown_form.txt);
        // A skill already at 10 cannot rise.
        const room = base.filter((n) => (form.by[0] > 0 ? n < 10 : n > 1)).length;
        assert.equal(changes.filter(Boolean).length, Math.min(form.count, room), form.name);
        assert.deepEqual(cells.map(({ txt }) => txt), changes.map((n) => (n > 0 ? `+${n}` : n || '')));
        assert.deepEqual(cells.map(({ colour }) => colour), changes.map((n) => (n < 0 ? '#ff6600' : undefined)));
        assert.equal(shown_form.colour, changes.some((n) => n < 0) ? '#ff6600' : undefined);
        seen[i].add(form.name);
        assert.notEqual(player, ROSTER.find((p) => p.name === player.name));
      });
      g.finish(0);
    }
  }
  assert.equal(JSON.stringify(ROSTER), roster);
  for (const forms of seen) assert.equal(forms.size, 4, [...forms].join());
});

test('the match plays with the formed set of the court being played', () => {
  const g = start();
  g.enter(24, CLAY);
  g.run(1);
  g.movie.random = () => 0.001; // both are on fire
  g.click(316, 283);
  g.run(1);
  g.space();
  const [you, com] = g.root.players;
  const { mcPlayer0, mcPlayer1 } = g.child(282);
  assert.deepEqual([mcPlayer0.spin, mcPlayer1.spin], [you.skills[6], com.skills[6]]);
  assert.deepEqual([mcPlayer0.stamina, mcPlayer1.stamina], [you.skills[7], com.skills[7]]);
  assert.notDeepEqual(you.skills, you.sets[1]);
  assert.ok(you.skills.every((n, j) => n >= you.sets[1][j]));
});

test('a skill bar goes from 1 at its left end to 10 at its right end', () => {
  const g = start();
  g.enter(23);
  g.run(1);
  const bar = g.child(51).mcNum00;
  const press = (x) => {
    g.movie.mouseMove(bar._x + x * 0.8, bar._y + 5); // drawn at 80%
    g.movie.mouseDown();
    g.movie.mouseUp();
    return bar.num_txt;
  };
  assert.deepEqual([press(-3), press(1), press(99), press(199), press(205)], [1, 1, 5, 10, 10]);
});

test('the settings screen changes and shows each setting, keeps the music on, and goes back with Space', () => {
  const g = start();
  let saves = 0;
  g.movie.onSettings = () => { saves++; };
  g.click(31, 576);
  g.run(1);
  assert.equal(g.screen(), 'settings');
  const screen = g.child(570);
  const { settings } = g.movie;
  assert.deepEqual([screen.mcMusic.num_txt, screen.mcSound.num_txt], [10, 10]);
  g.press(screen.mcMusic, 100);
  g.press(screen.mcSound, 2);
  g.press(screen.mcEffects);
  g.press(screen.mcServe);
  g.press(screen.mcUmpire);
  assert.equal(settings.opponent, 'normal');
  const levels = [16, 90, 150, 220, 280, 150].map((x) => {
    g.press(screen.mcOpponent, x);
    return settings.opponent;
  });
  assert.deepEqual(levels, ['easy', 'normal', 'hard', 'legend', 'auto', 'hard']);
  assert.deepEqual([0, 1, 2].map((i) => !!screen.mcOpponent[`mcLevel${i}`].colour), [true, true, false]);
  assert.deepEqual(settings, { music: 5, sound: 0, umpire: false, effects: false, serve_board: false, opponent: 'hard', level: 4, smooth: false });
  assert.deepEqual([screen.mcMusic.num_txt, screen.mcSound.num_txt, saves], [5, 0, 11]);
  g.press(screen.mcEffects);
  assert.equal(settings.effects, true);
  assert.ok(!g.cues.includes('stop 13'));
  assert.equal(g.cues.filter((id) => id === 13).length, 1); // the title music never restarts
  g.space();
  assert.equal(g.screen(), 'title');
  g.enter(23, CLAY);
  g.run(1);
  g.space();
  const texts = [];
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { if (name === 'fillText') texts.push(args[0]); return { width: 0, addColorStop() {} }; }, set: () => true });
  g.child(282).mcScore.paint(ctx, [1, 0, 0, 1, 0, 0], 1);
  assert.ok(!texts.includes('KM/H') && texts.some((text) => String(text).startsWith('YOU')), texts.join());
});

test('scoreboards stand out on every court: none has the colours of a court or its stadium', () => {
  const boards = JSON.stringify([NAVY, ...[257, 511, 521, 563, 581, 592].map((id) => game.shapes[id])]);
  for (const { ground = {}, walls } of Object.values(COURTS)) {
    for (const colour of [...Object.values(ground), ...walls]) assert.ok(!boards.includes(colour), colour);
  }
  assert.ok(boards.includes(NAVY[0]));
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

test('the VS card comes between the bracket and the match, and the report after it, which counts the match', () => {
  let saves = 0;
  const g = versus({ onCareer: () => { saves++; } });
  const { career } = g.movie;
  assert.equal(g.screen(), 'versus');
  g.press_space();
  assert.equal(g.screen(), 'play');
  const rival = g.child(282).pname[1];
  Object.assign(g.child(282), { gpoint: [2, 0], point: [3, 0], play_winner: 0 });
  g.child(282).start_score();
  g.run(1);
  g.press_space();
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'news');
  assert.ok(g.root.report.headline.length > 5);
  assert.deepEqual([career.played, career.won, career.rivals[rival], saves], [1, 1, { won: 1, lost: 0 }, 1]);
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'tournament');
  assert.equal(g.root.kaisen, 1);
});

test('the umpire calls the score, and the music follows the match', () => {
  const said = [], moods = [];
  const g = versus({ onSay: (text) => said.push(text), onMood: (name) => moods.push(name) });
  g.press_space();
  const match = g.child(282);
  Object.assign(match, { gpoint: [2, 0], point: [3, 0] });
  g.run(1);
  assert.deepEqual(moods.slice(-3), ['groove', '', 'heart']);
  match.play_winner = 0;
  match.start_score();
  assert.equal(said.at(-1), 'Game, set and match, Alcaraz');
  g.run(1);
  g.press_space();
  assert.equal(moods.at(-1), 'fanfare');
  g.run(1);
  g.press_space();
  assert.equal(moods.at(-1), 'groove');
});

test('an exhibition gets a report but no VS card, and does not count', () => {
  const g = start();
  g.enter(23);
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'play');
  Object.assign(g.child(282), { gpoint: [2, 0], point: [3, 0], play_winner: 0 });
  g.child(282).start_score();
  g.run(1);
  g.press_space();
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'news');
  assert.equal(g.movie.career.played, 0);
});

test('the trophy room dresses you in an outfit you have opened, and not in one you have not', () => {
  const g = versus();
  const { career } = g.movie;
  career.won = 3;
  g.press_space();
  g.leave();
  g.run(1);
  g.click(31, 599);
  g.run(1);
  assert.equal(g.screen(), 'trophies');
  const { mcOutfits } = g.child(603);
  g.press(mcOutfits, 73 * 6 + 20);
  assert.equal(career.outfit, 'own');
  g.press(mcOutfits, 73 + 20);
  assert.equal(career.outfit, 'night');
  g.press_space();
  assert.equal(g.screen(), 'title');
  g.enter(24, CLAY);
  g.run(1);
  g.click(316, 283 + 6);
  g.run(1);
  g.press_space();
  assert.equal(g.root.players[0].outfit, '#23243a');
  assert.equal(ROSTER[6].outfit, '#e3172a');
  assert.notEqual(g.root.players[1].outfit, '#23243a');
});

test('a match plays behind the title, except with effects off', () => {
  const g = start();
  g.run(200);
  assert.equal(g.screen(), 'title');
  assert.equal(g.child(31)._children.get(16)._visible, false);
  assert.equal(typeof g.child(31).onEnterFrame, 'function');
  g.movie.settings.effects = false;
  g.enter(23);
  g.run(1);
  g.press_space();
  g.leave();
  g.run(1);
  assert.equal(g.child(31).onEnterFrame, undefined);
  assert.equal(g.child(31)._children.get(16)._visible, true);
});

test('every screen before and after a match has a way back', () => {
  const BACK = 620;
  const back = (g, id) => {
    g.run(1);
    g.click(id, BACK);
    g.run(1);
    return g.screen();
  };
  const g = start();
  g.click(31, 576);
  assert.equal(back(g, 570), 'title');
  g.click(31, 599);
  assert.equal(back(g, 603), 'title');
  g.enter(23, CLAY);
  assert.equal(back(g, 51), 'court');
  assert.equal(back(g, 420), 'title');
  g.enter(24, CLAY);
  assert.equal(back(g, 316), 'court');
  g.click(420, GRASS);
  assert.equal(g.screen(), 'tournament_init');
  assert.equal(g.root.court, COURTS.grass);
  g.run(1);
  g.click(316, 283 + 6);
  assert.equal(back(g, 337), 'title');
  g.enter(400);
  assert.equal(back(g, 316), 'title');
  assert.equal(back(versus(), 601), 'title');
  g.enter(23);
  g.run(1);
  g.press_space();
  Object.assign(g.child(282), { gpoint: [2, 0], point: [3, 0], play_winner: 0 });
  g.child(282).start_score();
  g.run(1);
  g.press_space();
  g.run(1);
  g.press_space();
  assert.equal(g.screen(), 'news');
  assert.equal(back(g, 602), 'title');
});

// Plays the match on the bracket as far as its report, and leaves there. low is the loser's games.
function leave_at_report(g, winner, low = 0) {
  g.run(1);
  g.space();
  const match = g.child(282), games = low < 2 ? 2 : low + 1; // of the winner, before the last one
  Object.assign(match, { gpoint: winner ? [low, games] : [games, low], point: winner ? [0, 3] : [3, 0], play_winner: winner });
  match.start_score();
  g.run(1);
  g.press_space();
  g.run(winner ? 32 : 1);
  g.press_space();
  assert.equal(g.screen(), 'news');
  g.run(1);
  g.click(602, 620);
  g.run(1);
  assert.equal(g.screen(), 'title');
}
// Another visit, which goes on with the saved season.
function come_back(g) {
  const next = start(9, { career: load_career(() => ({ getItem: () => JSON.stringify(g.movie.career) })) });
  next.enter(400);
  if (next.screen() !== 'resume') return next;
  next.run(1);
  next.press_space();
  next.run(1);
  return next;
}

test('a season match left at its report has been played, however long it was', () => {
  const at = (g) => [g.child(337).event_txt, g.child(337).match_txt];
  const g = season();
  const [, first] = g.child(337).vs_txt.split(' vs ');
  leave_at_report(g, 0, 3); // 5-3
  const next = come_back(g);
  assert.deepEqual(at(next), ['MELBOURNE - HARD  1/4     TITLES 0', '2nd MATCH']);
  assert.equal(next.root.season.rival, first);
  assert.equal(next.root.rounds[0][0].low, 3);

  leave_at_report(next, 1);
  const paris = come_back(next);
  assert.deepEqual(at(paris), ['PARIS - CLAY  2/4     TITLES 0', '1st MATCH']);
  for (let round = 0; round < 3; round++) play(paris, 0);
  leave_at_report(paris, 0);
  const london = come_back(paris);
  assert.deepEqual(at(london), ['LONDON - GRASS  3/4     TITLES 1', '1st MATCH']);
  assert.deepEqual([london.movie.career.titles, london.movie.career.played], [[0, 1, 0, 0], 6]);
  play(london, 1);
  leave_at_report(london, 1); // the season's last match
  assert.equal(come_back(london).screen(), 'tournament_init');
});

test('music stops when its screen is left', () => {
  const playing = new Set();
  let mood = '';
  const g = start(1, { onSound: (id, { loops, stop }) => (stop ? playing.delete(id) : loops > 1 && playing.add(id)), onMood: (name) => { if (name !== 'fanfare') mood = name; } });
  g.enter(23);
  assert.deepEqual([...playing], [14]);
  g.run(1);
  g.click(51, 620);
  assert.deepEqual([...playing], [13]);
  g.click(420, HARD);
  g.run(1);
  g.click(51, 620);
  g.click(420, 620);
  g.enter(24);
  g.run(1);
  g.click(316, 283);
  for (let round = 0; round < 4; round++) play(g, 0);
  assert.deepEqual([g.screen(), mood], ['ending', '']);
});

test('only Space goes on from a screen', () => {
  const g = start();
  g.click(31, 576);
  g.movie.keyDown(39);
  g.run(20);
  assert.equal(g.screen(), 'settings');
  g.press_space();
  assert.equal(g.screen(), 'title');
});
