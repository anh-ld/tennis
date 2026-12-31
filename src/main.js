import { load_career, save_career } from './career.js';
import { create_adaptive_watch, create_clock, create_thinner } from './clock.js';
import { create_bus, Events } from './events.js';
import { draw_faster } from './figure/shapes3d.js';
import { create_game } from './game.js';
import { DOWN, LEFT, RIGHT, SPACE, UP } from './keys.js';
import { load_picks, save_picks } from './picks.js';
import { load_settings, save_settings } from './settings.js';
import { create_audio, loudness } from './sound/audio.js';
import { say } from './sound/umpire.js';
import { read, write } from './storage.js';
import { entitlementSnapshot } from './systems/entitlements.js';
import { initPlayFun } from './systems/playfun_hook.js';
import { create_touch_controls } from './touch.js';

const STAGE = 600;
const KEYS = { ArrowLeft: LEFT, ArrowUp: UP, ArrowRight: RIGHT, ArrowDown: DOWN, Space: SPACE };

// With fn held, a Mac reports letting go of an arrow as one of these.
const FN_ARROWS = { Home: LEFT, PageUp: UP, End: RIGHT, PageDown: DOWN };
const MUTE_KEY = 'tennis-muted';
const TOUCH_TRAY_CSS_PX = 176;
const MAX_DPR = 2;
const WAIT_SCREENS = new Set(['versus', 'news', 'ending', 'tournament']);

const canvas = document.querySelector('canvas');
const [leave, replay, skip, mute, fullscreen, info, about, start, pause] = ['#leave', '#replay', '#skip', '#mute', '#fullscreen', '#info', '#about', '#start', '#pause'].map((id) => document.querySelector(id));
const [touchContainer, touchStick, touchKnob, touchHit] = ['#touch-controls', '#touch-stick', '#touch-knob', '#touch-hit'].map((id) => document.querySelector(id));
const viewer = Object.fromEntries(['box', 'time', 'back', 'play', 'on', 'speed', 'angle', 'close'].map((name) => [name, document.querySelector(`#viewer-${name}`)]));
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
const [unlock, set_volumes, set_muted] = ['unlock', 'set_volumes', 'set_muted'].map(sound);
// Whether the player has done what a browser wants to see before it allows sound.
const active = () => navigator.userActivation?.hasBeenActive ?? true;
function start_audio() {
  audio = create_audio(file.sounds, load);
  for (const [name, args] of early) audio[name](...args);
  setTimeout(() => { start.hidden = audio.running() || active(); }, 300); // a browser that allows sound needs a moment to start it
}
const storage = () => localStorage; // reading it can already fail, so it is read where that is caught
const bus = create_bus();
const career = load_career(storage);
const picks = load_picks(storage);
const settings = load_settings(storage, career.played);
save_settings(storage, settings); // so that a new player still gets the tips after a first match and a reload
let muted = Boolean(read(storage, MUTE_KEY));
set_volumes(settings);
set_muted(muted);

function update_mute_ui() {
  if (!mute) return;
  mute.setAttribute?.('aria-pressed', String(muted));
  mute.setAttribute?.('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  mute.title = muted ? 'Unmute sound (M)' : 'Mute sound (M)';
}
function toggle_mute() {
  muted = !muted;
  set_muted(muted);
  if (muted) say(''); // the umpire does not speak through the audio
  write(storage, MUTE_KEY, muted);
  update_mute_ui();
  bus.emit(Events.AUDIO_TOGGLE_MUTE, { muted });
}
update_mute_ui();

const game = create_game(file, {
  settings, career, picks, bus,
  on_career: () => save_career(storage, career),
  on_picks: () => save_picks(storage, picks),
  on_sound: sound('play'),
  on_murmur: sound('murmur'),
  on_mood: sound('mood'),
  on_fanfare: sound('fanfare'),
  on_say: (text) => { if (!text || (!muted && settings.umpire)) say(text, loudness(settings.sound)); },
  on_settings: () => {
    set_volumes(settings);
    save_settings(storage, settings);
  },
});

const ctx = canvas.getContext('2d', { alpha: false }); // black from here on, so not while loading
const stage = { scale: 1, x: 0, y: 0 };
let resized = true;
let lastTouchPortrait = false;
const touch = create_touch_controls({
  container: touchContainer,
  stick: touchStick,
  knob: touchKnob,
  action: touchHit,
  onPress: (code) => {
    game.tips()?.pressed(code);
    press(code);
  },
  onRelease: let_go,
  isReady: () => Boolean(game.tips()?.now?.()?.ready),
  getActionLabel: () => {
    const snap = game.snapshot?.();
    if (snap && snap.rally === 0 && snap.server === 0) return 'SERVE';
    return 'HIT';
  },
});

function resize() {
  const dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  const portraitTouch = touch.active() && game.in_match() && innerHeight > innerWidth * 1.15;
  lastTouchPortrait = portraitTouch;
  const tray = portraitTouch ? Math.min(canvas.height * 0.34, Math.round(TOUCH_TRAY_CSS_PX * dpr)) : 0;
  const availH = Math.max(120, canvas.height - tray);
  const size = Math.min(canvas.width, availH);
  stage.scale = size / STAGE;
  stage.x = Math.round((canvas.width - size) / 2);
  stage.y = Math.round((availH - size) / 2);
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
const uiButtons = [leave, replay, skip, mute, fullscreen, info].filter(Boolean);
addEventListener('keydown', (event) => {
  if (event.metaKey) release_all();
  if (!reading && /^[a-z]$/i.test(event.key)) {
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed === SECRET) game.secret();
  }
  if (event.code === 'KeyM' && !reading && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) toggle_mute();
    return;
  }
  if (game.viewer() && !reading && pause.hidden) return viewer_key(event);
  if (event.code === 'KeyR' && !reading && pause.hidden && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) game.replay_last();
  const code = KEYS[event.code];
  if (!code || reading || uiButtons.includes(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault(); // no page scrolling
  if (held.has(code)) return; // the keyboard repeats a held key, which must not skip a replay or a screen
  game.tips()?.pressed(code);
  held.add(code);
  if (!pause.hidden) {
    pause.hidden = true;
    if (code === SPACE) return; // it only goes on, and does not swing
  }
  press(code);
});
// While the tips slow the match down, a quick tap can be over before the next step. It is let go after that step instead.
const fresh = new Set(), late = new Set();
function press(code) {
  fresh.add(code);
  late.delete(code);
  game.key_down(code);
}
function let_go(code) {
  if (fresh.has(code) && pace() > 0 && pace() < 1) late.add(code); // not while it waits: a wrong key must not count later
  else game.key_up(code);
}
function release(code) { if (held.delete(code)) let_go(code); }
function stepped() {
  fresh.clear();
  for (const code of late) game.key_up(code);
  late.clear();
}
addEventListener('keyup', (event) => release(KEYS[event.code] ?? FN_ARROWS[event.code]));
// The page is not told about keys let go in another window, in the browser's menu or while a Mac's Cmd is down.
function release_all() {
  held.forEach(release);
  touch.releaseAll();
}
addEventListener('blur', () => {
  release_all();
  if (game.in_match() && !game.viewer()) pause.hidden = false; // no point is lost to another window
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
  if (event.pointerType === 'touch') touch.enable();
  pointer(event);
  if (!pause.hidden) {
    pause.hidden = true;
    return;
  }
  game.mouse_down();
  // On touch screens, tapping empty space on wait-for-Space screens advances smoothly.
  if (event.pointerType === 'touch' && !game.hovered && WAIT_SCREENS.has(game.screen_name?.())) {
    game.key_down(SPACE);
    game.key_up(SPACE);
  }
});
addEventListener('pointerup', () => game.mouse_up());

mute?.addEventListener('click', () => {
  toggle_mute();
  mute.blur();
});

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

replay.addEventListener('click', () => {
  game.replay_last();
  replay.blur();
});

// The replay screen. Its keys: Space plays, the arrows go a step back or on and change the camera, and R or Escape closes it.
const VIEW = {
  back: (it) => it.nudge(-1), play: (it) => it.toggle(), on: (it) => it.nudge(1), speed: (it) => it.change_speed(), angle: (it) => it.turn(), close: (it) => it.close(),
};
const VIEW_KEYS = {
  Space: VIEW.play, ArrowLeft: VIEW.back, ArrowRight: VIEW.on, ArrowDown: VIEW.angle, ArrowUp: (it) => it.turn(-1), KeyC: VIEW.angle, KeyS: VIEW.speed, KeyR: VIEW.close, Escape: VIEW.close,
};
function viewer_key(event) {
  const act = VIEW_KEYS[event.code], own = event.target?.closest?.('#viewer-box'); // a control reached with Tab has keys of its own
  if (!act || event.metaKey || event.ctrlKey || event.altKey || (own && /^(Space|Arrow)/.test(event.code))) return;
  event.preventDefault();
  if (!event.repeat || act === VIEW.back || act === VIEW.on) act(game.viewer());
}
for (const [name, act] of Object.entries(VIEW)) viewer[name].addEventListener('click', () => { if (game.viewer()) act(game.viewer()); });
viewer.time.addEventListener('input', () => game.viewer()?.seek(Number(viewer.time.value)));
viewer.time.addEventListener('pointerup', () => viewer.time.blur()); // so that the arrows go by steps again
function sync_viewer() {
  const now = game.viewer()?.now();
  viewer.box.hidden = !now;
  if (!now) return;
  Object.assign(viewer.time, { min: now.start, max: now.end, value: now.at });
  viewer.play.setAttribute('aria-label', now.playing ? 'Pause' : 'Play');
  viewer.speed.textContent = `${now.speed}x`;
  viewer.angle.textContent = now.angle;
}

// Expose QA and AI-agent inspection globals per viral-game / game-qa conventions.
function build_game_state() {
  const snap = game.snapshot?.() ?? null;
  const screen = game.screen_name?.() ?? 'unknown';
  return {
    coords: 'stage:600x600 origin:top-left x:right y:down court:x[-180..180] y[-360..360]',
    screen,
    mode: game.in_match() ? 'playing' : (screen === 'news' || screen === 'ending' ? 'game_over' : 'menu'),
    inMatch: Boolean(game.in_match()),
    muted,
    entitlements: entitlementSnapshot(),
    match: snap,
  };
}
globalThis.__GAME__ = game;
globalThis.__EVENT_BUS__ = bus;
Object.defineProperty(globalThis, '__GAME_STATE__', { configurable: true, get: build_game_state });
globalThis.render_game_to_text = () => JSON.stringify(build_game_state());
globalThis.advanceTime = (ms) => new Promise((resolve) => {
  const began = performance.now();
  function wait() {
    if (performance.now() - began >= ms) return resolve();
    requestAnimationFrame(wait);
  }
  requestAnimationFrame(wait);
});

console.info(`   .-""-.
  /  \\   \\    Tennis Game
 |    |   |   made by anh-ld, from Vietnam 🇻🇳
  \\  /   /    https://github.com/anh-ld
   \`-..-'`);

game.step(); // the original's first frame is empty
const clock = create_clock(), wanted = create_thinner();
let capped = false, last_frame = 0; // capped: a fast screen gets 60 pictures a second, as the device cannot do more
const watch = create_adaptive_watch({ on_antialias_off: draw_faster, on_cap_60: () => { capped = true; } });
const pace = () => game.tips()?.pace() ?? 1;
let stale = true; // a step has not been drawn yet
function sync_overlays() {
  const inMatch = game.in_match();
  touch.sync(inMatch && !reading && pause.hidden && !game.viewer());
  const portraitTouch = touch.active() && inMatch && innerHeight > innerWidth * 1.15;
  if (portraitTouch !== lastTouchPortrait) resize();
}
function frame(now) {
  requestAnimationFrame(frame); // first, so that one bad picture does not end the game
  const gap = last_frame && now - last_frame;
  last_frame = now;
  const still = reading || !pause.hidden;
  const due = clock(now, pace()), steps = still ? 0 : due;
  for (let i = 0; i < steps && pace(); i++) {
    game.step();
    stepped();
  }
  if (steps) {
    leave.hidden = !game.in_match();
    replay.hidden = !game.can_replay();
  }
  skip.hidden = !game.tips();
  sync_overlays();
  sync_viewer();
  const slow = pace() < 1; // so few steps a second would jerk
  const smooth = settings.smooth || slow, draws = !capped || wanted(now);
  if (steps) stale = true;
  if (resized || (smooth ? draws && (stale || (!still && pace())) : stale)) {
    resized = stale = false;
    const began = performance.now();
    try {
      game.draw(ctx, stage.scale, stage.x, stage.y, smooth ? clock.part() : 1);
      if (smooth) watch(performance.now() - began, gap);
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
requestAnimationFrame(() => setTimeout(() => {
  start_audio();
  initPlayFun(bus).catch((err) => console.warn('Play.fun init failed:', err));
}));
