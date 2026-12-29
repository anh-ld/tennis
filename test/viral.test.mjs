import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { available_outfits, dressed, OUTFITS } from '../src/career.js';
import { create_bus, Events } from '../src/events.js';
import { create_spectacle, SPECTACLE } from '../src/match/spectacle.js';
import { ROSTER } from '../src/players.js';
import { entitlementSnapshot, GATEABLES, isEntitled, resetEntitlementResolver, setEntitlementResolver } from '../src/systems/entitlements.js';
import { initPlayFun, PLAYFUN_POINTS } from '../src/systems/playfun_hook.js';
import { create_touch_controls, detect_touch_device, joystick_directions } from '../src/touch.js';
import { DOWN, LEFT, RIGHT, SPACE, UP } from '../src/keys.js';
import { SMASH } from '../src/match/physics.js';
import { RESULT_MISS } from '../src/match/states.js';
import { fake_canvas } from './canvas.mjs';

afterEach(() => {
  resetEntitlementResolver();
});

test('EventBus dispatches domain:action events, isolates errors, and unsubscribes cleanly', () => {
  const bus = create_bus();
  const seen = [];
  const { warn } = console;
  console.warn = () => {};
  try {
    bus.on(Events.SPECTACLE_SMASH, () => { throw new Error('boom'); });
    const off = bus.on(Events.SPECTACLE_SMASH, (p) => seen.push(p.speed));
    bus.emit(Events.SPECTACLE_SMASH, { speed: 42 });
    off();
    bus.emit(Events.SPECTACLE_SMASH, { speed: 50 });
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(seen, [42]);
  bus.clear();
  assert.equal(Events.AUDIO_TOGGLE_MUTE, 'audio:toggle_mute');
});

test('entitlements are locked by default and unlock additive bonus outfits without mutating OUTFITS', () => {
  assert.equal(Object.keys(GATEABLES).length, 3);
  assert.deepEqual(entitlementSnapshot(), {
    premium_outfits: false,
    custom_ball_trails: false,
    rematch_second_chance: false,
  });
  assert.equal(isEntitled('unknown_key'), false);
  assert.equal(available_outfits().length, OUTFITS.length);

  setEntitlementResolver((key) => key === 'premium_outfits');
  assert.equal(isEntitled('premium_outfits'), true);
  assert.equal(isEntitled('custom_ball_trails'), false);
  assert.equal(available_outfits().length, OUTFITS.length + 3);
  assert.equal(OUTFITS.length, 7);

  const player = ROSTER[0];
  const cyber = dressed(player, { outfit: 'cyber' });
  assert.equal(cyber.outfit, '#0ff0fc');
});

test('Play.fun adapter is a no-op without credentials and buffers points until match over', async () => {
  const bus = create_bus();
  assert.equal(await initPlayFun(bus, { document: { querySelector: () => null } }), null);

  const calls = [];
  class FakeSDK {
    constructor(cfg) { calls.push(['new', cfg.gameId]); }
    async init() { calls.push(['init']); }
    addPoints(n) { calls.push(['add', n]); }
    savePoints() { calls.push(['save']); }
  }
  const env = {
    __PLAYFUN_GAME_ID__: 'uuid-123',
    PlayFunSDK: FakeSDK,
    document: { querySelector: () => ({ getAttribute: () => 'pub-key-abc' }) },
    addEventListener() {},
    removeEventListener() {},
  };
  const hook = await initPlayFun(bus, env);
  assert.ok(hook);
  bus.emit(Events.MATCH_POINT, { winner: 0 });
  bus.emit(Events.MATCH_POINT, { winner: 1 });
  bus.emit(Events.SPECTACLE_ACE, { side: 0 });
  bus.emit(Events.MATCH_GAME, { winner: 0 });
  assert.ok(!calls.some(([op]) => op === 'save'), 'never save during active play');
  bus.emit(Events.MATCH_OVER, { won: true });
  const totalAdded = calls.filter(([op]) => op === 'add').reduce((s, [, n]) => s + n, 0);
  assert.equal(totalAdded, PLAYFUN_POINTS.POINT_WON + PLAYFUN_POINTS.ACE + PLAYFUN_POINTS.GAME_WON + PLAYFUN_POINTS.MATCH_WON);
  assert.equal(calls.at(-1)[0], 'save');
  hook.dispose();
});

test('spectacle triggers opening hook, smash, ace, line-clip, and caps particles', () => {
  const bus = create_bus();
  const events = [];
  for (const name of [Events.MATCH_STARTED, Events.SPECTACLE_SMASH, Events.SPECTACLE_ACE, Events.SPECTACLE_LINE, Events.MATCH_OVER]) {
    bus.on(name, (p) => events.push([name, p]));
  }
  const t = {
    pname: ['ALCARAZ', 'SINNER'],
    server: 0,
    receiver: 1,
    point: [0, 0],
    gpoint: [0, 0],
    rally_cnt: 0,
    play_result: 0,
    play_winner: -1,
    match_winner: 0,
    record: { serve: 214 },
    mcPlayer0: { stroke_type: 1, motion: null },
    mcPlayer1: { stroke_type: 1, motion: null },
    mcBall: { vx: 180, vy: 0, _x: 300, _y: 260, bound: 1, side: 0 },
  };
  const spec = create_spectacle(t, { settings: { effects: true }, bus });
  spec.new_point();
  assert.equal(events[0][0], Events.MATCH_STARTED);
  assert.equal(t.spectacle_state().lastCallout, 'PLAY!');

  // Smash and particles
  t.rally_cnt = 5;
  t.mcPlayer0.stroke_type = SMASH;
  spec.struck({ side: 0, speed: 42 });
  assert.ok(events.some(([e]) => e === Events.SPECTACLE_SMASH));
  const { particles } = t.spectacle_state();
  assert.ok(particles > 0 && particles <= SPECTACLE.MAX_PARTICLES, `${particles} particles`);

  // Paint safely with fake canvas
  const { page, texts } = fake_canvas();
  spec.paint(page, [1, 0, 0, 1, 0, 0], 1);

  // The words are painted apart, behind the ball
  assert.deepEqual(texts, []);
  spec.paint_words(page, [1, 0, 0, 1, 0, 0], 1);
  assert.ok(texts.includes('SMASH!'));

  // Line clip
  t.rally_cnt = 3;
  spec.bounced();
  assert.ok(events.some(([e]) => e === Events.SPECTACLE_LINE));

  // Ace
  t.rally_cnt = 1;
  spec.result(RESULT_MISS);
  assert.ok(events.some(([e, p]) => e === Events.SPECTACLE_ACE && p.speed === 214));

  // A replay may hold the match while ACE! is still up: the next point starts without it
  const written = () => {
    const { page: next, texts } = fake_canvas();
    spec.paint_words(next, [1, 0, 0, 1, 0, 0], 1);
    return texts;
  };
  assert.ok(written().length > 0);
  spec.new_point();
  assert.deepEqual(written(), []);
  assert.equal(t.spectacle_state().particles, 0);

  // Effects off suppresses particles
  const tQuiet = { ...t, rally_cnt: 2, mcPlayer0: { stroke_type: SMASH }, mcPlayer1: {} };
  const quiet = create_spectacle(tQuiet, { settings: { effects: false }, bus });
  quiet.new_point();
  quiet.struck({ side: 0, speed: 45 });
  assert.equal(tQuiet.spectacle_state().particles, 0);
});

test('only a finger as the main pointer shows the touch controls from the start', () => {
  const laptop = { matchMedia: () => ({ matches: false }), ontouchstart: null, navigator: { maxTouchPoints: 10 } };
  assert.equal(detect_touch_device(laptop), false);
  assert.equal(detect_touch_device({ matchMedia: () => ({ matches: true }) }), true);
});

test('touch joystick handles deadzone, 8-way vectors, multi-touch independence, and releaseAll', () => {
  assert.deepEqual([...joystick_directions(5, 5)], []);
  assert.deepEqual([...joystick_directions(30, 0)], [RIGHT]);
  assert.deepEqual([...joystick_directions(-30, 0)], [LEFT]);
  assert.deepEqual([...joystick_directions(0, -30)], [UP]);
  assert.deepEqual([...joystick_directions(0, 30)], [DOWN]);
  assert.deepEqual([...joystick_directions(30, -28)].sort(), [RIGHT, UP].sort());

  const makeEl = () => {
    const map = {};
    const cls = new Set();
    return {
      hidden: true,
      textContent: '',
      style: {},
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)), has: (c) => cls.has(c) },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 120 }),
      addEventListener: (k, fn) => { map[k] = fn; },
      removeEventListener: (k) => { delete map[k]; },
      fire: (k, ev) => map[k]?.(ev),
    };
  };
  const log = [];
  const container = makeEl(), stick = makeEl(), knob = makeEl(), action = makeEl();
  const touch = create_touch_controls({
    container, stick, knob, action,
    onPress: (c) => log.push(`+${c}`),
    onRelease: (c) => log.push(`-${c}`),
    isReady: () => true,
    getActionLabel: () => 'SERVE',
  });
  touch.enable();
  touch.sync(true);
  assert.equal(container.hidden, false);
  assert.equal(action.textContent, 'SERVE');
  assert.ok(action.classList.has('ready'));

  const noop = () => {};
  stick.fire('pointerdown', { pointerId: 1, clientX: 95, clientY: 60, preventDefault: noop, stopPropagation: noop });
  action.fire('pointerdown', { pointerId: 2, preventDefault: noop, stopPropagation: noop });
  assert.deepEqual(log, [`+${RIGHT}`, `+${SPACE}`]);
  action.fire('pointerup', { pointerId: 2, preventDefault: noop });
  assert.deepEqual(log.slice(-1), [`-${SPACE}`]);
  touch.releaseAll();
  assert.deepEqual(log.slice(-1), [`-${RIGHT}`]);
  touch.dispose();
});
