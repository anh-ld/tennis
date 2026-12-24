import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { paint_hero } from '../src/hero.js';
import { bot_match } from '../src/bot.js';
import { Movie } from '../src/player.js';
import { COURTS, look_of, ROSTER } from '../src/players.js';
import { DEFAULTS } from '../src/settings.js';
import { buttons, pictures, ROOT, scripts } from '../src/screens.js';
import { bracket_page, report_page } from '../src/pages.js';
import { seeded } from '../src/util.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));

// Draws nothing, but takes no number that is not finite, no empty picture and no figure without a size.
let figures = 0, kept_faces = 0;
const texts = [];
const finite = (name, args) => { for (const v of args.flat()) assert.ok((v !== undefined || name.endsWith('Text')) && !Number.isNaN(v) && Math.abs(v) !== Infinity, `${name}(${args})`); };
const gl = new Proxy({ canvas: null }, {
  get: (own, name) => (name === 'canvas' ? own.canvas : /^[A-Z_\d]+$/.test(name) ? name : (...args) => {
    if (name.startsWith('uniform') || name === 'bufferData') finite(name, args.map((it) => (ArrayBuffer.isView(it) ? [...it] : it)));
    if (name === 'getExtension') return gl;
    if (name === 'createTexture') kept_faces++;
    if (name === 'deleteTexture') kept_faces--;
    if (args[0] === 'view') { figures++; assert.ok(args[1] > 0 && args[2] > 0, `a figure of size ${args}`); }
    return name === 'getUniformLocation' ? args[1] : name === 'getShaderParameter' ? true : name === 'isContextLost' ? false : {};
  }),
});
function canvas(width = 300, height = 150) {
  const it = { width, height, addEventListener() {} };
  let m = [1, 0, 0, 1, 0, 0];
  const special = {
    canvas: it, fillText: (text) => { texts.push(text); }, measureText: (text) => ({ width: 8 * String(text).length }),
    getTransform: () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5], m }),
    setTransform: (...to) => { m = to.length === 1 ? to[0].m : to; },
    scale: (x, y) => { m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; },
    translate: (x, y) => { m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]; },
    drawImage: (from, ...at) => assert.ok(from.width > 0 && from.height > 0 && (at.length < 4 || at.slice(-2).every(Boolean)), `an empty picture ${from.width} x ${from.height}, ${at}`),
    createPattern: () => ({ setTransform() {} }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const set = {};
  const ctx = new Proxy(special, {
    get: (_, name) => (name in set ? set[name] : name === 'canvas' ? it : (...args) => {
      finite(name, args.filter((v) => typeof v !== 'object'));
      const made = special[name]?.(...args);
      return name.startsWith('create') && !made ? { addColorStop: (...stop) => finite('addColorStop', stop) } : made;
    }),
    set: (_, name, value) => { finite(name, [value]); set[name] = value; return true; },
  });
  it.getContext = (kind) => { if (kind !== 'webgl') return ctx; gl.canvas = it; return gl; };
  return it;
}
const made = [];
const page_parts = { document: { createElement: () => { made.push(canvas()); return made.at(-1); } }, Path2D: class { addPath() {} }, DOMMatrix: class { inverse() { return this; } multiply() { return this; } } };
const before = Object.fromEntries(Object.keys(page_parts).map((name) => [name, globalThis[name]]));
Object.assign(globalThis, page_parts);
after(() => Object.assign(globalThis, before));
const page = canvas(1400, 900).getContext('2d');

test('a match draws on every court, with its replay, charts and end', () => {
  for (const [i, court] of Object.values(COURTS).entries()) {
    const effects = i !== 2;
    const random = seeded(3);
    const players = [ROSTER[2 * i], ROSTER[2 * i + 1]].map((p) => ({ ...p, skills: p.sets[court.surface] }));
    const { movie, step } = bot_match(game, scripts, { players, court, random, slowness: 8, options: { random, pictures, settings: { ...DEFAULTS, effects } } });
    const watch = (steps, next) => {
      for (let n = 0; n < steps; n++) {
        next();
        if (n % 40) continue;
        figures = 0;
        movie.draw(page, 1.5, 250, 0, 0.5);
        assert.ok(figures >= (movie.root.mcPlayer0._visible ? 2 : 1), 'both players, or those the TV camera sees');
      }
    };
    watch(300, step);
    Object.assign(movie.root, { gpoint: [2, 0], point: [3, 0], play_winner: 0, play_result: 3 });
    watch(25, () => movie.step());
    movie.root.start_score();
    watch(500, () => movie.step());
  }
});

test('a replay left to finish shows the charts', () => {
  const court = COURTS.clay, random = seeded(3);
  const players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
  const { movie, step } = bot_match(game, scripts, { players, court, random, slowness: 8, options: { random, pictures, settings: DEFAULTS } });
  const { root } = movie;
  for (let i = 0; i < 300; i++) step();
  Object.assign(root, { gpoint: [1, 0], point: [3, 0], play_winner: 0, play_result: 3 });
  root.start_score();
  const charts = () => {
    texts.length = 0;
    movie.draw(page, 1.5, 250, 0);
    return texts.includes('SHOT MAP') && texts.includes('MOMENTUM');
  };
  while (root.mcPlayer0._visible) movie.step();
  assert.ok(!charts(), 'not during the replay');
  let steps = 0;
  while (!root.mcPlayer0._visible && steps < 600) { movie.step(); steps++; }
  assert.ok(steps < 600, 'the replay ends');
  assert.ok(charts());
});

test('what stands still in a match is painted once, and its picture is given back at the end', () => {
  const random = seeded(3), court = COURTS.hard;
  const players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
  const { movie, step } = bot_match(game, scripts, { players, court, random, slowness: 8, options: { random, pictures, settings: DEFAULTS } });
  const window_sized = () => made.filter(({ width, height }) => width === 1400 && height === 900).length;
  const before_it = window_sized();
  texts.length = 0;
  for (let i = 0; i < 20; i++) { step(); movie.draw(page, 1.5, 250, 0); }
  assert.equal(texts.filter((text) => text === 'ANH-LD').length, 1);
  movie.draw(page, 1.6, 250, 0); // another size
  assert.equal(texts.filter((text) => text === 'ANH-LD').length, 2);
  assert.equal(window_sized(), before_it + 1);
  movie.root._remove();
  assert.equal(window_sized(), before_it);
});

test('faces do not pile up on the graphics card', () => {
  for (let i = 0; i < 100; i++) paint_hero(page, 300, 300, 100, { outfit: '#ffffff', shorts: '#222222', look: { eyes: `#0000${(i + 16).toString(16)}` } });
  assert.ok(kept_faces > 10 && kept_faces <= 40, `${kept_faces}`);
});

test('every screen draws', () => {
  const movie = new Movie(game, ROOT, { scripts, buttons, pictures, random: seeded(1), date: () => '2026-12-24' });
  const run = (n) => { for (let i = 0; i < n; i++) movie.step(); };
  const { labels } = game.sprites[ROOT];
  const seen = [];
  const child = (id) => [...movie.root._children.values()].find((c) => c._id === id);
  const click = (screen, id) => {
    run(10);
    const { _m: m } = [...child(screen)._children.values()].find((c) => c._id === id);
    movie.mouseMove(m[4] + 8, m[5] + 8);
    movie.mouseDown();
    movie.mouseUp();
  };
  const look = () => { run(5); movie.draw(page, 1.5, 250, 0); seen.push(Object.entries(labels).find(([, f]) => f === movie.root._currentframe)?.[0]); };
  const space = () => { run(1); movie.keyDown(32); movie.keyUp(32); run(13); };
  look();
  for (const [item, screen] of [[576, 570], [599, 603]]) { click(31, item); look(); click(screen, 620); }
  click(31, 629); look(); click(316, 283); look(); click(316, 284); look(); for (const screen of [420, 316, 316]) click(screen, 620);
  click(31, 400); look(); click(316, 289); look(); space(); look(); space(); look();
  Object.assign(child(282), { gpoint: [2, 0], point: [3, 0], play_winner: 0 });
  child(282).start_score();
  space();
  space();
  look();
  movie.act(() => movie.root.gotoAndStop('title')); click(31, 400); look();
  Object.assign(movie.root, { result_txt: ['a', 'b', 'c', 'd'], season: null });
  movie.act(() => movie.root.gotoAndStop('ending'));
  run(40);
  look();
  run(700);
  look();
  assert.deepEqual(new Set(seen), new Set(Object.keys(labels)));
});

test('the bracket and the report show a long match with the games it took', () => {
  const world = [1, 0, 0, 1, 0, 0], side = { winners: 0, aces: 0, faults: 0, fastest: 0 };
  texts.length = 0;
  bracket_page(ROSTER.map(({ name }) => name), 1, () => Infinity, [[{ win: 2, lose: 3, low: 3 }]])(page, world);
  assert.ok(texts.includes('5-3'), texts.join());
  report_page({ names: ['A', 'B'], won: true, score: [3, 0], you: side, them: side, headline: '', quip: '', news: [], others: [['C', 3, 'D']], winner: look_of(ROSTER[0], 0), court: COURTS.hard, time: () => 0 })(page, world);
  assert.ok(texts.includes('5 - 3'), texts.join());
});
