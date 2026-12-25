import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { create_audio } from '../src/sound/audio.js';

const MUSIC = 13, HIT = 3, BOUNCE = 4;

after(() => { delete globalThis.document; });

// A browser that stays silent until resume(), as with autoplay rules.
async function silent_page(broken) {
  const started = [];
  const heard = [];
  const places = [];
  let context;
  const page = {};
  globalThis.document = { hidden: false, addEventListener: (name, listener) => { page[name] = listener; } };
  globalThis.AudioContext = class {
    state = 'suspended';
    sampleRate = 100;
    createBuffer = () => ({ copyToChannel() {} });
    suspend = async () => { this.state = 'suspended'; };
    constructor() { context = this; }
    decodeAudioData = async (data) => data;
    resume = async () => { this.state = 'running'; this.onstatechange?.(); };
    createGain = () => ({ gain: { setTargetAtTime(value) { this.value = value; } }, connect() {} });
    createBufferSource = () => ({ connect(node) { heard.push(node?.gain.value ?? 1); }, start(when, skip) { started.push(this.buffer); places.push(skip); }, stop() { started.push(`stop ${this.buffer}`); } });
  };
  const sounds = { [MUSIC]: { file: 'music', music: true, skip: 0, length: 1 }, [HIT]: { file: 'hit', skip: 0, length: 1 }, [BOUNCE]: { file: 'bounce', skip: 0.5, length: 1, takes: 3 }, gasp: { file: 'gasp', skip: 0, length: 1 }, murmur: { file: 'murmur', skip: 0, length: 1 } };
  const audio = await create_audio(sounds, async (file) => {
    if (file === broken) throw new Error('missing');
    return { arrayBuffer: async () => file };
  });
  const show = (shown) => { document.hidden = !shown; page.visibilitychange(); };
  return { audio, started, context, heard, places, show };
}
const loop = { loops: 99, stop: false }, once = { loops: 1, stop: false }, stop = { loops: 0, stop: true };

test('the first click starts the waiting music, once, and is heard itself', async () => {
  const { audio, started } = await silent_page();
  audio.play(MUSIC, loop);
  audio.play(HIT, once);
  assert.deepEqual(started, []);
  audio.unlock();
  audio.play(HIT, once); // the click's own sound, before the browser has reported the start
  await null;
  audio.unlock();
  assert.deepEqual(started, ['music', 'hit']);
  audio.play(MUSIC, stop);
  assert.equal(started.at(-1), 'stop music');
});

test('music stopped before the first click stays off', async () => {
  const { audio, started } = await silent_page();
  audio.play(MUSIC, loop);
  audio.play(MUSIC, stop);
  audio.unlock();
  assert.deepEqual(started, []);
});

test('music starts by itself where the browser allows it', async () => {
  const { audio, started, context } = await silent_page();
  audio.play(MUSIC, loop);
  await context.resume();
  assert.deepEqual(started, ['music']);
});

test('a sound with a volume is played that loud, others at full volume', async () => {
  const { audio, heard } = await silent_page();
  audio.unlock();
  audio.play(HIT, { ...once, volume: 0.4 });
  audio.play(HIT, once);
  assert.deepEqual(heard, [0.4, 1]);
});

test('music and sounds have their own volume, silent at 0', async () => {
  const { audio, heard } = await silent_page();
  audio.unlock();
  audio.set_volumes({ music: 0, sound: 5 });
  audio.play(MUSIC, loop);
  audio.play(HIT, once);
  assert.deepEqual(heard, [0, 0.25]);
});

test('a sound file that is missing silences only itself', async () => {
  const { warn } = console;
  console.warn = () => {};
  const { audio, started } = await silent_page('music');
  console.warn = warn;
  audio.unlock();
  audio.play(MUSIC, loop);
  audio.play(HIT, once);
  assert.deepEqual(started, ['hit']);
});

test('a hidden tab is silent, and one that was never clicked stays so', async () => {
  const { audio, context, show } = await silent_page();
  show(false);
  show(true);
  assert.equal(context.state, 'suspended');
  audio.unlock();
  show(false);
  assert.equal(context.state, 'suspended');
  show(true);
  assert.equal(context.state, 'running');
});

test('a sound with several takes plays them all, and never the same one twice running', async () => {
  const { audio, places } = await silent_page();
  audio.unlock();
  for (let i = 0; i < 60; i++) audio.play(BOUNCE, once);
  assert.deepEqual([...new Set(places)].sort(), [0.5, 1.5, 2.5]);
  assert.ok(places.every((place, i) => place !== places[i - 1]));
});

test('the fans murmur from the first click on, in one loop, and gasp over it', async () => {
  const { audio, started } = await silent_page();
  audio.murmur(0.2);
  audio.play('gasp', {});
  assert.deepEqual(started, []);
  audio.unlock();
  audio.murmur(0.4);
  audio.play('gasp', {});
  assert.deepEqual(started, ['murmur', 'gasp']);
});
