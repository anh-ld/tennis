import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Movie } from '../src/player.js';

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
