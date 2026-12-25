import { load_career, save_career } from './career.js';
import { create_clock, create_thinner, create_watch } from './clock.js';
import { draw_faster } from './figure/shapes3d.js';
import { create_game } from './game.js';
import { DOWN, LEFT, RIGHT, SPACE, UP } from './keys.js';
import { load_picks, save_picks } from './picks.js';
import { load_settings, save_settings } from './settings.js';
import { create_audio, loudness } from './sound/audio.js';
import { say } from './sound/umpire.js';

const STAGE = 600;
const KEYS = { ArrowLeft: LEFT, ArrowUp: UP, ArrowRight: RIGHT, ArrowDown: DOWN, Space: SPACE };

// With fn held, a Mac reports letting go of an arrow as one of these.
const FN_ARROWS = { Home: LEFT, PageUp: UP, End: RIGHT, PageDown: DOWN };

const canvas = document.querySelector('canvas');
const [leave, skip, fullscreen, info, about, start, pause] = ['#leave', '#skip', '#fullscreen', '#info', '#about', '#start', '#pause'].map((id) => document.querySelector(id));
const problem = document.querySelector('[role=alert]');

async function load(file) {
  const response = await fetch(`assets/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`);
  return response;
}

const file = await (await load('game.json')).json();
await Promise.all(
  Object.entries(file.fonts).map(async ([id, { file: name, weight = '400' }]) => {
    document.fonts.add(await new FontFace(`f${id}`, await (await load(name)).arrayBuffer(), { weight }).load());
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
// Whether the player has done what a browser wants to see before it allows sound.
const active = () => navigator.userActivation?.hasBeenActive ?? true;
function start_audio() {
  audio = create_audio(file.sounds, load);
  for (const [name, args] of early) audio[name](...args);
  setTimeout(() => { start.hidden = audio.running() || active(); }, 300); // a browser that allows sound needs a moment to start it
}
const storage = () => localStorage; // reading it can already fail, so it is read where that is caught
const career = load_career(storage);
const picks = load_picks(storage);
const settings = load_settings(storage, career.played);
save_settings(storage, settings); // so that a new player still gets the tips after a first match and a reload
set_volumes(settings);
const game = create_game(file, {
  settings, career, picks, on_career: () => save_career(storage, career), on_picks: () => save_picks(storage, picks), on_sound: sound('play'), on_murmur: sound('murmur'), on_mood: sound('mood'),
  on_fanfare: sound('fanfare'),
  on_say: (text) => { if (settings.umpire || !text) say(text, loudness(settings.sound)); },
  on_settings: () => {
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

// Any key, click or tap may start the sound, once the browser counts it: a tap only when the finger is lifted, and never Escape.
for (const name of ['keydown', 'pointerdown', 'pointerup', 'click']) {
  addEventListener(name, (event) => {
    if (!active()) return;
    unlock();
    if (start.hidden) return;
    start.hidden = true;
    event.stopPropagation(); // it only starts the game
  }, true);
}

const held = new Set();
const SECRET = 'anhld';
let typed = '';
let reading = false; // the window about the game is open, and the game waits
addEventListener('keydown', (event) => {
  if (event.metaKey) release_all();
  if (!reading && /^[a-z]$/i.test(event.key)) {
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed === SECRET) game.secret();
  }
  const code = KEYS[event.code];
  if (!code || reading || [leave, skip, fullscreen, info].includes(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault(); // no page scrolling
  if (held.has(code)) return; // the keyboard repeats a held key, which must not skip a replay or a screen
  game.tips()?.pressed(code);
  held.add(code);
  if (!pause.hidden) {
    pause.hidden = true;
    if (code === SPACE) return; // it only goes on, and does not swing
  }
  fresh.add(code);
  late.delete(code);
  game.key_down(code);
});
// While the tips slow the match down, a quick tap can be over before the next step. It is let go after that step instead.
const fresh = new Set(), late = new Set();
function release(code) {
  if (!held.delete(code)) return;
  if (fresh.has(code) && pace() > 0 && pace() < 1) late.add(code); // not while it waits: a wrong key must not count later
  else game.key_up(code);
}
function stepped() {
  fresh.clear();
  for (const code of late) game.key_up(code);
  late.clear();
}
addEventListener('keyup', (event) => release(KEYS[event.code] ?? FN_ARROWS[event.code]));
// The page is not told about keys let go in another window, in the browser's menu or while a Mac's Cmd is down.
function release_all() { held.forEach(release); }
addEventListener('blur', () => {
  release_all();
  if (game.in_match()) pause.hidden = false; // no point is lost to another window
});
pause.addEventListener('click', () => { pause.hidden = true; });
addEventListener('contextmenu', release_all);

const pointer = (event) => {
  const pixels = canvas.width / innerWidth;
  game.mouse_move((event.clientX * pixels - stage.x) / stage.scale, (event.clientY * pixels - stage.y) / stage.scale);
};
addEventListener('pointermove', pointer);
canvas.addEventListener('pointerdown', (event) => {
  if (reading) return; // this click only closes the window
  if (event.button || event.ctrlKey) return; // opens the browser's menu, not a click in the game
  pointer(event);
  game.mouse_down();
});
addEventListener('pointerup', () => game.mouse_up());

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
for (const button of document.querySelectorAll('button')) button.addEventListener('mousedown', (event) => event.preventDefault());

skip.addEventListener('click', () => {
  game.tips()?.skip();
  skip.blur();
});

leave.addEventListener('click', () => {
  game.leave();
  leave.blur();
});

console.info(`   .-""-.
  /  \\   \\    Tennis Game
 |    |   |   made by anh-ld, from Vietnam 🇻🇳
  \\  /   /    https://github.com/anh-ld
   \`-..-'`);

game.step(); // the original's first frame is empty
const clock = create_clock(), watch = create_watch(draw_faster), wanted = create_thinner();
const pace = () => game.tips()?.pace() ?? 1;
let stale = true; // a step has not been drawn yet
function frame(now) {
  requestAnimationFrame(frame); // first, so that one bad picture does not end the game
  const still = reading || !pause.hidden;
  const due = clock(now, pace()), steps = still ? 0 : due;
  for (let i = 0; i < steps && pace(); i++) {
    game.step();
    stepped();
  }
  if (steps) leave.hidden = !game.in_match();
  skip.hidden = !game.tips();
  const slow = pace() < 1; // so few steps a second would jerk
  const smooth = settings.smooth || slow, draws = wanted(now);
  if (steps) stale = true;
  if (resized || (smooth ? draws && (stale || (!still && pace())) : stale)) {
    resized = stale = false;
    const began = performance.now();
    try {
      game.draw(ctx, stage.scale, stage.x, stage.y, smooth ? clock.part() : 1);
      if (smooth) watch(performance.now() - began);
      problem.hidden = true;
    } catch (error) {
      if (problem.hidden) console.error(error);
      problem.textContent = error.message;
      problem.hidden = false;
      resize(); // a clean canvas for the next try
    }
    canvas.style.cursor = game.hovered ? 'pointer' : 'default';
  }
}
requestAnimationFrame(frame);
requestAnimationFrame(() => setTimeout(start_audio));
