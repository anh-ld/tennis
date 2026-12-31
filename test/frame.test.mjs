import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { paint_hero } from '../src/figure/hero.js';
import { bot_match } from '../src/match/bot.js';
import { COURTS } from '../src/courts.js';
import { new_cup } from '../src/cup.js';
import { create_game } from '../src/game.js';
import { DEFAULTS } from '../src/settings.js';
import { ROSTER } from '../src/players.js';
import { this_scene } from '../src/screens/backdrop.js';
import { ROOT } from '../src/screens/screens.js';
import { seeded } from '../src/util.js';
import { WEATHER } from '../src/match/weather.js';
import { fake_canvas } from './canvas.mjs';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));

const { page, texts, made, count } = fake_canvas();

for (const [i, court] of Object.values(COURTS).entries()) test(`a match draws on a ${court.name} court, with its replay, charts and end`, () => {
  const effects = i !== 2;
  const random = seeded(3);
  const players = [ROSTER[2 * i], ROSTER[2 * i + 1]].map((p) => ({ ...p, skills: p.sets[court.surface] }));
  const { movie, step } = bot_match(game, { players, court, opponent: 'normal' }, { random, slowness: 8, app: { random, settings: { ...DEFAULTS, effects } } });
  const watch = (steps, next) => {
    for (let n = 0; n < steps; n++) {
      next();
      if (n % 40) continue;
      count.figures = 0;
      movie.draw(page, 1.5, 250, 0, 0.5);
      assert.ok(count.figures >= (movie.root.mcPlayer0._visible ? 2 : 1), 'both players, or those the TV camera sees');
    }
  };
  watch(300, step);
  Object.assign(movie.root, { gpoint: [2, 0], point: [3, 0], play_winner: 0, play_result: 3 });
  watch(25, () => movie.step());
  movie.root.start_score();
  watch(500, () => movie.step());
});

test('every weather draws on every court, also in a replay', () => {
  for (const kind of Object.keys(WEATHER)) for (const court of [COURTS.hard, COURTS.clay, COURTS.grass, COURTS.night]) {
    const random = seeded(3), players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
    const { movie, step } = bot_match(game, { players, court, weather: { kind, kmh: 20, angle: 1 }, opponent: 'normal' }, { random, slowness: 8, app: { random } });
    for (let i = 0; i < 90; i++) step();
    movie.draw(page, 1.5, 250, 0, 0.5);
    Object.assign(movie.root, { gpoint: [1, 0], point: [3, 0], play_winner: 0, play_result: 3 });
    movie.root.start_score();
    for (let i = 0; i < 40; i++) movie.step();
    movie.draw(page, 1.5, 250, 0, 0.5);
  }
});

test('a replay left to finish shows the charts', () => {
  const court = COURTS.clay, random = seeded(3);
  const players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
  const { movie, step } = bot_match(game, { players, court, opponent: 'normal' }, { random, slowness: 8, app: { random } });
  const { root } = movie;
  for (let i = 0; i < 300; i++) step();
  Object.assign(root, { gpoint: [1, 0], point: [3, 0], play_winner: 0, play_result: 3 });
  root.start_score();
  const charts = () => {
    texts.length = 0;
    movie.draw(page, 1.5, 250, 0);
    return texts.includes('SHOT MAP') && texts.includes('MOMENTUM');
  };
  const wait = (shown) => { for (let i = 0; i < 600 && root.mcPlayer0._visible !== shown; i++) movie.step(); };
  wait(false);
  assert.equal(root.mcPlayer0._visible, false, 'the replay starts');
  assert.ok(!charts(), 'not during the replay');
  wait(true);
  assert.equal(root.mcPlayer0._visible, true, 'the replay ends');
  assert.ok(charts());
});

test('what stands still in a match is painted once, and its picture is given back at the end', () => {
  const random = seeded(3), court = COURTS.hard;
  const players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
  const { movie, step } = bot_match(game, { players, court, opponent: 'normal' }, { random, slowness: 8, app: { random } });
  const grain_laid = () => count.sizes[2520]; // how often the picture of the court's grain was used, by its width
  const window_sized = () => made.filter(({ width, height }) => width === 1400 && height === 900).length;
  const before_it = window_sized();
  texts.length = 0;
  for (let i = 0; i < 20; i++) { step(); movie.draw(page, 1.5, 250, 0); }
  assert.equal(texts.filter((text) => text === 'ANH-LD').length, 1);
  movie.draw(page, 1.6, 250, 0); // another size
  assert.equal(texts.filter((text) => text === 'ANH-LD').length, 2);
  assert.equal(window_sized(), before_it + 1);
  // The boards are painted again when they show something new, as here the length of the rally.
  const boards = () => texts.filter((text) => text === 'RALLY').length;
  const { record } = movie.root;
  movie.draw(page, 1.6, 250, 0);
  const painted = boards();
  movie.draw(page, 1.6, 250, 0);
  assert.equal(boards(), painted);
  record.rally = 99;
  movie.draw(page, 1.6, 250, 0);
  assert.equal(boards(), painted + 1);
  assert.ok(texts.includes('99'));
  // A cheer paints the walls again with the fans, but not the court or the net.
  Object.assign(movie.root, { point: [3, 0], play_winner: 0, play_result: 3 }); // wins the game
  movie.root.start_score();
  movie.step();
  movie.draw(page, 1.6, 250, 0); // the sun sinks after a game, which paints everything
  const { mcNet } = movie.root, net = mcNet.kept.key, laid = grain_laid();
  const signs = () => texts.filter((text) => text === 'ANH-LD').length, before_cheer = signs();
  for (let i = 0; i < 12; i++) { movie.step(); movie.draw(page, 1.6, 250, 0); }
  assert.ok(signs() > before_cheer + 2);
  assert.ok(laid > 0);
  assert.equal(grain_laid(), laid);
  assert.equal(mcNet.kept.key, net);
  movie.root._remove();
  assert.equal(window_sized(), before_it);
});

test('faces do not pile up on the graphics card', () => {
  for (let i = 0; i < 100; i++) paint_hero(page, 300, 300, 100, { outfit: '#ffffff', shorts: '#222222', look: { eyes: `#0000${(i + 16).toString(16)}` } });
  assert.ok(count.faces > 10 && count.faces <= 40, `${count.faces}`);
});

test('every screen draws', () => {
  const movie = create_game(game, { random: seeded(1), date: () => '2026-12-24' });
  const run = (n) => { for (let i = 0; i < n; i++) movie.step(); };
  const { labels } = game.sprites[ROOT];
  const seen = [];
  const child = (id) => [...movie.root._children.values()].find((c) => c._id === id);
  const click = (screen, id) => {
    run(10);
    const { _m: m } = [...child(screen)._children.values()].find((c) => c._id === id);
    movie.mouse_move(m[4] + 8, m[5] + 8);
    movie.mouse_down();
    movie.mouse_up();
  };
  const look = () => { run(5); movie.draw(page, 1.5, 250, 0); seen.push(Object.entries(labels).find(([, f]) => f === movie.root._currentframe)?.[0]); };
  const space = () => { run(1); movie.key_down(32); movie.key_up(32); run(13); };
  look();
  for (const [item, screen] of [[576, 570], [599, 603]]) { click(31, item); look(); click(screen, 620); }
  click(31, 629); look(); click(316, 283); look(); click(316, 284); look(); for (const screen of [420, 316, 316]) click(screen, 620);
  click(31, 400); look(); click(316, 289); look(); space(); look(); space(); look();
  Object.assign(child(282), { gpoint: [2, 0], point: [3, 0], play_winner: 0 });
  child(282).start_score();
  space();
  space();
  look();
  movie.leave(); click(31, 400); look();
  const { root } = movie, won = (place) => [{ win: 0, lose: place, low: 3 }];
  Object.assign(root, { cup: { ...new_cup('clay'), titles: [0], rounds: [1, 2, 4, 8].map(won) }, fixture: { players: [ROSTER[0]], court: COURTS.clay } });
  movie.act(() => root.gotoAndStop('ending'));
  run(40);
  look();
  run(700);
  look();
  assert.deepEqual(new Set(seen), new Set(Object.keys(labels)));
});

test('the bracket and the report show a long match with the games it took', () => {
  const movie = create_game(game, { random: seeded(1) }), { root } = movie;
  const show = (screen) => { movie.act(() => root.gotoAndStop(screen)); for (let i = 0; i < 40; i++) movie.step(); texts.length = 0; movie.draw(page, 1.5, 250, 0); return texts.join(); };
  root.cup = { ...new_cup('hard'), rounds: [[0, 2, 4, 6, 8, 10, 12, 14].map((win) => ({ win, lose: win + 1, low: win ? 0 : 3 }))] };
  assert.match(show('tournament'), /5-3/);
  const side = { winners: 0, aces: 0, faults: 0, fastest: 0 };
  root.report = { names: ['A', 'B'], won: true, score: [3, 0], you: side, them: side, headline: '', quip: '', place: '', news: [], others: [['C', 3, 'D']], winner: ROSTER[0], court: COURTS.hard };
  assert.match(show('news'), /5 - 3/);
});

test('the screens show the empty court of the title, painted once', () => {
  const movie = create_game(game, { random: seeded(1), date: () => '2026-12-24' }), { root } = movie;
  const walls = () => texts.filter((text) => text === 'ANH-LD').length;
  const draw = () => movie.draw(page, 1.7, 250, 0);
  const court = this_scene();
  movie.act(() => root.gotoAndStop('settings'));
  for (let i = 0; i < 12; i++) movie.step();
  texts.length = 0;
  draw();
  assert.equal(walls(), 1);
  assert.ok(!texts.includes('RALLY') && !texts.includes(court.players[0].name), 'no scoreboard');
  movie.act(() => root.gotoAndStop('court'));
  draw();
  assert.equal(walls(), 1);
  movie.act(() => root.gotoAndStop('title'));
  assert.equal(this_scene(), court);
});

test('the outline of the court is one line with square corners', () => {
  const outlines = game.shapes[52].paths.filter(({ join }) => join === 'miter');
  assert.equal(outlines.length, 1);
  assert.match(outlines[0].d, /Z$/);
});
