import { createAudio } from './audio.js';
import { load_career, save_career } from './career.js';
import { createClock } from './clock.js';
import { Movie } from './player.js';
import { pictures, ROOT, buttons, scripts } from './screens.js';
import { load_settings, save_settings } from './settings.js';
import { say } from './umpire.js';

const STAGE = 600;
const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32 };

// With fn held, a Mac reports letting go of an arrow as one of these.
const FN_ARROWS = { Home: 37, PageUp: 38, End: 39, PageDown: 40 };

const canvas = document.querySelector('canvas');
const fullscreen = document.querySelector('button');

async function load(file) {
  const response = await fetch(`assets/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`);
  return response;
}

const game = await (await load('game.json')).json();
const [audio] = await Promise.all([
  createAudio(game.sounds, load),
  ...Object.entries(game.fonts).map(async ([id, { file, weight = '400' }]) => {
    document.fonts.add(await new FontFace(`f${id}`, await (await load(file)).arrayBuffer(), { weight }).load());
  }),
]);
const storage = () => localStorage; // reading it can already fail, so it is read where that is caught
const settings = load_settings(storage);
audio.set_volumes(settings);
const career = load_career(storage);
const movie = new Movie(game, ROOT, {
  pictures,
  scripts, buttons, settings, career, onCareer: () => save_career(storage, career), onSound: audio.play, onCrowd: audio.crowd, onMood: audio.mood,
  onSay: (text) => { if (settings.umpire || !text) say(text, (settings.sound / 10) ** 2); },
  onSettings: () => {
    audio.set_volumes(settings);
    save_settings(storage, settings);
  },
});

// The canvas fills the window. The stage is the largest square that fits, in the middle.
const ctx = canvas.getContext('2d', { alpha: false }); // black from here on, so not while loading
const stage = { scale: 1, x: 0, y: 0 };
let resized = true;
function resize() {
  canvas.width = Math.round(innerWidth * devicePixelRatio);
  canvas.height = Math.round(innerHeight * devicePixelRatio);
  const size = Math.min(canvas.width, canvas.height);
  stage.scale = size / STAGE;
  stage.x = Math.round((canvas.width - size) / 2);
  stage.y = Math.round((canvas.height - size) / 2);
  resized = true;
}
addEventListener('resize', resize);
resize();

const held = new Set();
addEventListener('keydown', (event) => {
  if (event.metaKey) release_all();
  const code = KEYS[event.code];
  if (!code || event.target === fullscreen || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault(); // no page scrolling
  audio.unlock();
  held.add(code);
  movie.keyDown(code);
});
function release(code) {
  if (held.delete(code)) movie.keyUp(code);
}
addEventListener('keyup', (event) => release(KEYS[event.code] ?? FN_ARROWS[event.code]));
// Keys let go in another window, in the browser's menu or while a Mac's Cmd is down never report it.
function release_all() { held.forEach(release); }
addEventListener('blur', release_all);
addEventListener('contextmenu', release_all);

const pointer = (event) => {
  const pixels = canvas.width / innerWidth;
  movie.mouseMove((event.clientX * pixels - stage.x) / stage.scale, (event.clientY * pixels - stage.y) / stage.scale);
};
addEventListener('pointermove', pointer);
canvas.addEventListener('pointerdown', (event) => {
  if (event.button || event.ctrlKey) return; // opens the browser's menu, not a click in the game
  audio.unlock();
  pointer(event);
  movie.mouseDown();
});
addEventListener('pointerup', () => movie.mouseUp());

fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
  fullscreen.blur(); // so that Space plays tennis again
});

const clock = createClock();
function frame(now) {
  const steps = clock(now);
  for (let i = 0; i < steps; i++) movie.step();
  if (steps || resized || settings.smooth) {
    resized = false;
    movie.draw(ctx, stage.scale, stage.x, stage.y, settings.smooth ? clock.part() : 1);
    canvas.style.cursor = movie.hovered ? 'pointer' : 'default';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
