import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAudio } from '../src/audio.js';

const MUSIC = 13, HIT = 3;

// A browser that stays silent until resume(), as with autoplay rules.
async function silentPage() {
  const started = [];
  const heard = []; // the volume of each sound
  let context;
  globalThis.AudioContext = class {
    state = 'suspended';
    constructor() { context = this; }
    decodeAudioData = async (data) => data;
    resume = async () => { this.state = 'running'; this.onstatechange?.(); };
    createGain = () => ({ gain: {}, connect() {} });
    createBufferSource = () => ({ connect(node) { heard.push(node?.gain.value ?? 1); }, start() { started.push(this.buffer); }, stop() { started.push(`stop ${this.buffer}`); } });
  };
  const sounds = { [MUSIC]: { file: 'music', music: true, skip: 0, length: 1 }, [HIT]: { file: 'hit', skip: 0, length: 1 } };
  const audio = await createAudio(sounds, async (file) => ({ arrayBuffer: async () => file }));
  return { audio, started, context, heard };
}
const loop = { loops: 99, stop: false }, once = { loops: 1, stop: false }, stop = { loops: 0, stop: true };

test('the first click starts the waiting music, once, and is heard itself', async () => {
  const { audio, started } = await silentPage();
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
  const { audio, started } = await silentPage();
  audio.play(MUSIC, loop);
  audio.play(MUSIC, stop);
  audio.unlock();
  assert.deepEqual(started, []);
});

test('music starts by itself where the browser allows it', async () => {
  const { audio, started, context } = await silentPage();
  audio.play(MUSIC, loop);
  await context.resume();
  assert.deepEqual(started, ['music']);
});

test('a sound with a volume is played that loud, others at full volume', async () => {
  const { audio, heard } = await silentPage();
  audio.unlock();
  audio.play(HIT, { ...once, volume: 0.4 });
  audio.play(HIT, once);
  assert.deepEqual(heard, [0.4, 1]);
});

test('music and sounds have their own volume, silent at 0', async () => {
  const { audio, heard } = await silentPage();
  audio.unlock();
  audio.set_volumes({ music: 0, sound: 5 });
  audio.play(MUSIC, loop);
  audio.play(HIT, once);
  assert.deepEqual(heard, [0, 0.25]);
});
