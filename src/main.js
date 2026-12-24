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
const buttons_of_page = [...document.querySelectorAll('button')];
const [leave, fullscreen, info] = buttons_of_page;
const about = document.querySelector('#about');
const problem = document.querySelector('[role=alert]');

async function load(file) {
  const response = await fetch(`assets/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`);
  return response;
}

const game = await (await load('game.json')).json();
await Promise.all(
  Object.entries(game.fonts).map(async ([id, { file, weight = '400' }]) => {
    document.fonts.add(await new FontFace(`f${id}`, await (await load(file)).arrayBuffer(), { weight }).load());
  }),
);
// Starting the sound takes a browser up to half a second in which it draws nothing, so it comes after the first picture.
// Until then the calls to it are queued.
let audio = null;
const early = [];
const sound = (name) => (...args) => {
  if (audio) audio[name](...args);
  else early.push([name, args]);
};
const [unlock, set_volumes] = ['unlock', 'set_volumes'].map(sound);
async function start_audio() {
  audio = await createAudio(game.sounds, load);
  for (const [name, args] of early) audio[name](...args);
}
const storage = () => localStorage; // reading it can already fail, so it is read where that is caught
const settings = load_settings(storage);
set_volumes(settings);
const career = load_career(storage);
const movie = new Movie(game, ROOT, {
  pictures,
  scripts, buttons, settings, career, onCareer: () => save_career(storage, career), onSound: sound('play'), onCrowd: sound('crowd'), onMood: sound('mood'),
  onSay: (text) => { if (settings.umpire || !text) say(text, (settings.sound / 10) ** 2); },
  onSettings: () => {
    set_volumes(settings);
    save_settings(storage, settings);
  },
});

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

const child_with = (name) => [...movie.root._children.values()].find((clip) => clip[name]);
const match = () => child_with('end_match_quit');

const held = new Set();
const SECRET = 'anhld';
let typed = '';
let reading = false; // the window about the game is open, and the game waits
addEventListener('keydown', (event) => {
  if (event.metaKey) release_all();
  if (!reading && /^[a-z]$/i.test(event.key)) {
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed === SECRET) movie.act(() => child_with('secret')?.secret());
  }
  const code = KEYS[event.code];
  if (!code || reading || [leave, fullscreen, info].includes(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault(); // no page scrolling
  unlock();
  held.add(code);
  movie.keyDown(code);
});
function release(code) {
  if (held.delete(code)) movie.keyUp(code);
}
addEventListener('keyup', (event) => release(KEYS[event.code] ?? FN_ARROWS[event.code]));
// The page is not told about keys let go in another window, in the browser's menu or while a Mac's Cmd is down.
function release_all() { held.forEach(release); }
addEventListener('blur', release_all);
addEventListener('contextmenu', release_all);

const pointer = (event) => {
  const pixels = canvas.width / innerWidth;
  movie.mouseMove((event.clientX * pixels - stage.x) / stage.scale, (event.clientY * pixels - stage.y) / stage.scale);
};
addEventListener('pointermove', pointer);
canvas.addEventListener('pointerdown', (event) => {
  if (reading) return; // this click only closes the window
  if (event.button || event.ctrlKey) return; // opens the browser's menu, not a click in the game
  unlock();
  pointer(event);
  movie.mouseDown();
});
addEventListener('pointerup', () => movie.mouseUp());

fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
  fullscreen.blur(); // so that Space plays tennis again
});

about.addEventListener('toggle', (event) => {
  reading = event.newState === 'open';
  if (reading) release_all();
  else info.blur(); // so that Space plays tennis again
});

// A press that slides off a button must not leave it focused, or the next Space would click it.
for (const button of buttons_of_page) button.addEventListener('mousedown', (event) => event.preventDefault());

leave.addEventListener('click', () => {
  movie.act(() => match()?.end_match_quit());
  leave.blur();
});

console.info(`   .-""-.
  /  \\   \\    Tennis Game
 |    |   |   made by anh-ld, from Vietnam 🇻🇳
  \\  /   /    https://github.com/anh-ld
   \`-..-'`);

movie.step(); // the original's first frame is empty
const clock = createClock();
function frame(now) {
  requestAnimationFrame(frame); // first, so that one bad picture does not end the game
  const due = clock(now), steps = reading ? 0 : due;
  for (let i = 0; i < steps; i++) movie.step();
  if (steps) leave.hidden = !match();
  if (steps || resized || (settings.smooth && !reading)) {
    resized = false;
    try {
      movie.draw(ctx, stage.scale, stage.x, stage.y, settings.smooth ? clock.part() : 1);
      problem.hidden = true;
    } catch (error) {
      if (problem.hidden) console.error(error);
      problem.textContent = error.message;
      problem.hidden = false;
      resize(); // a clean canvas for the next try
    }
    canvas.style.cursor = movie.hovered ? 'pointer' : 'default';
  }
}
requestAnimationFrame(frame);
requestAnimationFrame(() => setTimeout(start_audio));
