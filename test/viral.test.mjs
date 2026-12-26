import assert from 'node:assert/strict';
import { test } from 'node:test';
import { create_bus, Events } from '../src/events.js';
import { create_spectacle, SPECTACLE } from '../src/match/spectacle.js';
import { SMASH } from '../src/match/physics.js';
import { RESULT_MISS } from '../src/match/states.js';
import { fake_canvas } from './canvas.mjs';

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
  const { page } = fake_canvas();
  spec.paint(page, [1, 0, 0, 1, 0, 0], 1);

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
    spec.paint(next, [1, 0, 0, 1, 0, 0], 1);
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
