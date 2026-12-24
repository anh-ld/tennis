import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Movie, recolour } from '../src/player.js';
import { kit_colours } from '../src/players.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const stopAt = (...frames) => Object.fromEntries(frames.map((f) => [f, (clip) => clip.stop()]));
const steps = (movie, n) => { for (let i = 0; i < n; i++) movie.step(); };
const nested = (clip) => [...clip._children.values()].find((c) => c._sprite);

test('going to the current frame keeps the nested animation, going away and back restarts it', () => {
  const movie = new Movie(game, 153, { scripts: { 153: stopAt(1) } });
  const { root } = movie;
  root.gotoAndStop('right');
  steps(movie, 5);
  assert.equal(nested(root)._currentframe, 6);
  root.gotoAndStop('right');
  assert.equal(nested(root)._currentframe, 6);
  root.gotoAndStop('left');
  root.gotoAndStop('right');
  assert.equal(nested(root)._currentframe, 1);
});

test('the computer forehand calls back once, 20 steps after it starts', () => {
  const calls = [];
  const movie = new Movie(game, 153, { scripts: { 153: stopAt(1), 104: { 21: () => calls.push(step) } } });
  let step = 0;
  movie.root.gotoAndStop('fore');
  for (step = 1; step <= 30; step++) movie.step();
  assert.deepEqual(calls, [20]);
});

test('a frame runs newest clips first, handler before frame script, and parents before the children they create', () => {
  const log = [];
  const say = (name) => (clip) => { log.push(`${name} script`); clip.onEnterFrame = () => log.push(`${name} handler`); };
  const movie = new Movie(game, 153, { scripts: { 153: { 1: (c) => c.stop(), 16: say('player') }, 104: { 1: say('swing'), 2: () => log.push('swing frame 2') } } });
  movie.root.gotoAndStop('fore');
  movie._flush();
  assert.deepEqual(log.splice(0), ['player script', 'swing script']);
  movie.step();
  assert.deepEqual(log, ['swing handler', 'swing frame 2', 'player handler']);
});

test('alpha is stored in 1/256 steps rounded toward zero', () => {
  const { root } = new Movie(game, 155, { scripts: { 155: stopAt(1) } });
  root._alpha = 99;
  assert.equal(root._alpha, (253 * 100) / 256);
});

test('a title button bounces on hover, hits on press, and only reacts inside its area', () => {
  const sounds = [];
  let released = 0;
  const movie = new Movie(game, 31, {
    scripts: { 31: stopAt(1) },
    buttons: { 23: { release: () => released++ } },
    onSound: (id) => sounds.push(id),
  });
  const place = [...movie.root._children.values()].find((c) => c._id === 23)._m;
  // The hit area is shape 5 (600 x 160 from y 220) scaled to 230 x 30 and placed at the button's top left.
  const [left, top] = [place[4], place[5]];
  movie.mouseMove(left + 229 * place[0], top + 29 * place[3]);
  movie.mouseDown();
  assert.deepEqual(sounds, [4, 3]);
  movie.mouseUp();
  assert.equal(released, 1);
  movie.mouseMove(left + 231 * place[0], top + 29 * place[3]);
  movie.mouseDown();
  movie.mouseUp();
  assert.equal(released, 1);
});

test('letting go outside a pressed button does not click it', () => {
  let released = 0;
  const movie = new Movie(game, 31, { scripts: { 31: stopAt(1) }, buttons: { 23: { release: () => released++ } } });
  const button = [...movie.root._children.values()].find((c) => c._id === 23);
  movie.mouseMove(button._m[4] + 5, button._m[5] + 5);
  movie.mouseDown();
  movie.mouseMove(1, 1);
  movie.mouseUp();
  assert.equal(released, 0);
  assert.equal(button.state, 'up');
});

// Stands in for the canvas, which the tests do not have, and records what gets filled.
function painted(movie) {
  globalThis.Path2D ??= class { addPath() {} };
  globalThis.DOMMatrix ??= class { inverse() { return this; } multiply() { return this; } };
  const fills = [];
  const gradient = () => ({ stops: [], addColorStop(_, color) { this.stops.push(color); } });
  const ctx = {
    canvas: { width: 600, height: 600 }, setTransform() {}, fillRect() {}, createRadialGradient: gradient,
    fill() { fills.push(this.fillStyle.stops?.join(' ') ?? this.fillStyle); },
  };
  movie.draw(ctx, 1);
  return fills;
}

test('two copies of a shape take their own colours, and skin and hair stay as they are', () => {
  const m = [1, 0, 0, 1, 0, 0];
  // Near-white, shade, racket blue, skin, hair, outline, and a gradient.
  const fills = ['#f6f6ec', '#a9abbb', '#535ebc', '#daa54e', '#ffe26c', '#0c0d19'];
  const paths = [...fills.map((fill) => ({ d: '', fill })), { d: '', grad: { type: 'radial', m, stops: [[0, '#f6f6ec', 1]] } }];
  const game = {
    sprites: { 1: { labels: {}, frames: [[{ depth: 1, id: 3, m, name: 'red' }, { depth: 2, id: 3, m, name: 'green' }]] }, 3: { labels: {}, frames: [[{ depth: 1, id: 2, m }]] } },
    shapes: { 2: { paths } }, buttons: {}, fields: {}, texts: {},
  };
  const movie = new Movie(game, 1);
  movie.root.red.colour = recolour(kit_colours({ outfit: '#f80000', racket: '#00be00' }));
  movie.root.green.colour = recolour(kit_colours({ outfit: '#00f800', racket: '#be0000' }));
  const kept = ['#daa54e', '#ffe26c', '#0c0d19'];
  const drawn = [
    '#f60000', '#bb0000', '#00bc00', ...kept, '#f60000ff',
    '#00f600', '#00bb00', '#bc0000', ...kept, '#00f600ff',
  ];
  assert.deepEqual(painted(movie), drawn);
  assert.deepEqual(painted(movie), drawn);
});

test('shorts, hair and headgear are drawn only for who has them, in every pose', () => {
  const NAMED = ['shorts', 'shade', 'hair', 'nape', 'curls', 'tail', 'band', 'cap', 'brim'];
  const poses = Object.values(game.shapes).filter(({ paths }) => paths.some((p) => NAMED.includes(p.fill)));
  assert.equal(poses.length, 180);
  for (const { paths } of poses) for (const name of NAMED) assert.ok(paths.some((p) => p.fill === name), name);
  const drawn = (kit) => {
    const movie = new Movie(game, 253, { scripts: { 253: stopAt(1) } });
    if (kit) [...movie.root._children.values()][0].colour = recolour(kit_colours(kit));
    return painted(movie);
  };
  const kit = { outfit: '#f80000', racket: '#00be00' };
  const [man, woman, original] = [drawn({ ...kit, shorts: '#ffffff' }), drawn(kit), drawn()];
  assert.equal(woman.length, original.length);
  assert.deepEqual(man.slice(0, woman.length), woman);
  assert.deepEqual(man.slice(woman.length), ['#ffffff', '#d1d1d1']);
  const look = (it) => drawn({ ...kit, look: it }).slice(woman.length);
  assert.deepEqual(look({ hair: '#101010', tail: true, band: '#ff0000' }), ['#101010', '#101010', '#ff0000']);
  assert.deepEqual(look({ hair: '#101010', cap: '#ffffff' }), ['#101010', '#101010', '#ffffff', '#cccccc']);
  assert.equal(drawn({ ...kit, look: { skin: 0.5 } }).length, woman.length);
  assert.notDeepEqual(drawn({ ...kit, look: { skin: 0.5 } }), woman);
  assert.ok([...woman, ...original].every((c) => c.startsWith('#')));
});

test('a colour is worked out only once', () => {
  let calls = 0;
  const colour = recolour((c) => (calls++, c));
  colour('#000000');
  colour('#000000');
  assert.equal(calls, 1);
});

test('smooth motion draws a clip on its way, unless it jumped, and is off by default', () => {
  const at = (smooth, move, part) => {
    const movie = new Movie(game, 253, { scripts: { 253: stopAt(1) } });
    movie.settings.smooth = smooth;
    movie.step();
    const [child] = movie.root._children.values();
    const from = child._m[4];
    child._m = [...child._m];
    child._m[4] += move;
    const xs = [];
    globalThis.Path2D = class { addPath() {} };
    const ctx = new Proxy({ canvas: { width: 1, height: 1 }, setTransform: (...m) => xs.push(m[4]) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
    movie.draw(ctx, 1, 0, 0, part);
    return Math.round(xs[1] - from);
  };
  assert.deepEqual([at(true, 20, 0), at(true, 20, 0.5), at(true, 20, 1), at(true, 200, 0.5), at(false, 20, 0.5)], [0, 10, 20, 200, 20]);
});
