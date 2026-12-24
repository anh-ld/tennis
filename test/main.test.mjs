import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { Movie } from '../src/player.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));

// The page, as far as src/main.js needs it. on holds its listeners, and log what reaches the game.
const on = {}, frames = [], log = [];
const element = (name) => ({ style: {}, hidden: true, blur() {}, getContext: () => ({}), addEventListener: (event, listener) => { on[`${name} ${event}`] = listener; } });
const canvas = element('canvas'), problem = element('p'), leave = element('leave'), fullscreen = element('fullscreen'), info = element('info'), about = element('about');
let broken = false;
const page = {
  document: { querySelector: (name) => ({ '[role=alert]': problem, '#about': about })[name] ?? canvas, querySelectorAll: () => [leave, fullscreen, info], fonts: { add() {} } },
  FontFace: class { load() { return this; } }, innerWidth: 600, innerHeight: 600, devicePixelRatio: 1, localStorage: { getItem: () => null, setItem() {} },
  fetch: async () => ({ ok: true, json: async () => game, arrayBuffer: async () => new ArrayBuffer(0) }),
  addEventListener: (event, listener) => { on[event] = listener; }, requestAnimationFrame: (frame) => frames.push(frame),
};
const methods = { keyDown: (code) => log.push(`+${code}`), keyUp: (code) => log.push(`-${code}`), draw: () => { if (broken) throw new Error('no picture'); log.push('draw'); } };
const swap = (target, parts) => {
  const before = Object.fromEntries(Object.keys(parts).map((name) => [name, target[name]]));
  Object.assign(target, parts);
  after(() => Object.assign(target, before));
};
swap(globalThis, page);
swap(Movie.prototype, methods);
await import('../src/main.js');

const key = (code, more) => ({ code, preventDefault() {}, ...more });

test('a key let go anywhere is let go in the game, and shortcuts are not for it', () => {
  log.length = 0; // the match behind the title presses keys too
  on.keydown(key('ArrowRight'));
  on.keydown(key('Space'));
  on.keyup(key('Space'));
  assert.deepEqual(log.splice(0), ['+39', '+32', '-32']);
  on.blur();
  assert.deepEqual(log.splice(0), ['-39']);
  on.keydown(key('ArrowLeft'));
  on.keyup(key('Home'));
  assert.deepEqual(log.splice(0), ['+37', '-37'], 'fn was held');
  on.keydown(key('ArrowUp'));
  on.keydown(key('MetaLeft', { metaKey: true }));
  assert.deepEqual(log.splice(0), ['+38', '-38']);
  on.keydown(key('Space', { ctrlKey: true }));
  on.keydown(key('Space', { target: leave }));
  assert.deepEqual(log, []);
});

test('while the window about the game is open, held keys are let go and the game ignores keys', () => {
  log.length = 0;
  on.keydown(key('ArrowRight'));
  on['about toggle']({ newState: 'open' });
  on.keydown(key('Space'));
  assert.deepEqual(log.splice(0), ['+39', '-39']);
  on['about toggle']({ newState: 'closed' });
  on.keydown(key('Space'));
  on.keyup(key('Space'));
  assert.deepEqual(log, ['+32', '-32']);
});

test('pressing a button of the page does not focus it', () => {
  for (const name of ['leave', 'fullscreen', 'info']) {
    let stopped = false;
    on[`${name} mousedown`]({ preventDefault() { stopped = true; } });
    assert.ok(stopped, name);
  }
});

test('an error while drawing is shown on the page, and the game goes on', () => {
  const { error } = console;
  console.error = () => {};
  const next = (now) => {
    const asked = frames.length;
    frames.at(-2)(now); // the last one starts the sound
    assert.ok(frames.length > asked, 'asks for the next frame');
  };
  broken = true;
  next(0);
  assert.deepEqual([problem.hidden, problem.textContent], [false, 'no picture']);
  broken = false;
  frames.at(-1)(100);
  assert.equal(problem.hidden, true);
  console.error = error;
});

test('the secret word on the title reaches the crowd, and other words do not', () => {
  let told = 0;
  const type = (word) => { for (const letter of word) on.keydown(key(`Key${letter.toUpperCase()}`, { key: letter })); };
  const { act } = Movie.prototype;
  Movie.prototype.act = () => told++;
  type('anhle');
  assert.equal(told, 0);
  type('xAnhld');
  Movie.prototype.act = act;
  assert.equal(told, 1);
});
