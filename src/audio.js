import { createBand } from './band.js';
import { createCrowd } from './crowd.js';

// Plays the original sounds. Browsers stay silent until the first key or click,
// so a music cue that comes earlier is remembered and starts then.
export async function createAudio(sounds, load) {
  const context = new AudioContext();
  const buffers = {};
  await Promise.all(Object.entries(sounds).map(async ([id, { file }]) => {
    try {
      buffers[id] = await context.decodeAudioData(await (await load(file)).arrayBuffer());
    } catch (error) {
      console.warn(`${file} cannot be played`, error); // the others still can
    }
  }));
  const bus = () => {
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(context.destination);
    return gain;
  };
  const [music, effects] = [bus(), bus()];
  const playing = {};
  let unlocked = false;
  let waiting = null; // the music cue that could not start yet

  // volume is from 0 to 1, pan from -1 (left) to 1, and rate changes the pitch.
  function play(id, { loops, stop, volume, pan, rate }) {
    if (stop) {
      for (const source of playing[id] ?? []) source.stop();
      if (waiting === id) waiting = null;
      return;
    }
    if (!unlocked) {
      if (loops > 1) waiting = id;
      return;
    }
    if (!buffers[id]) return;
    const { skip, length, music: is_music } = sounds[id];
    const source = context.createBufferSource();
    source.buffer = buffers[id];
    const main = is_music ? music : effects;
    let output = main;
    if (volume < 1) {
      output = context.createGain();
      output.gain.value = volume;
      output.connect(main);
    }
    if (pan) {
      const side = context.createStereoPanner();
      side.pan.value = pan;
      side.connect(output);
      output = side;
    }
    if (rate) source.playbackRate.value = rate;
    source.connect(output);
    // MP3 adds silence at both ends. The original file says where the sound really starts and how long it is.
    if (loops > 1) {
      Object.assign(source, { loop: true, loopStart: skip, loopEnd: skip + length });
      source.start(0, skip);
    } else source.start(0, skip, length);
    const sources = (playing[id] ??= new Set());
    sources.add(source);
    source.onended = () => sources.delete(source);
  }

  // kind is level (of the murmur, from 0 to 1), gasp or roar.
  let people = null, murmur = 0;
  function crowd(kind, value) {
    if (kind === 'level') murmur = value;
    if (!unlocked || (!people && !murmur)) return;
    people ??= createCrowd(context, effects);
    people[kind](value);
  }

  // The music made in code: groove, heart, '' for none, or one fanfare over what plays.
  const band = createBand(context, music);
  let tune = '';
  function mood(name) {
    if (name !== 'fanfare') tune = name;
    if (!unlocked) return;
    if (name === 'fanfare') band.fanfare();
    else band.mood(name);
  }

  // Sounds played while the context is still waking up start as soon as it runs.
  function unlock() {
    if (context.state !== 'running') context.resume();
    if (unlocked) return;
    unlocked = true;
    if (waiting !== null) play(waiting, { loops: Infinity });
    if (murmur) crowd('level', murmur);
    if (tune) mood(tune);
  }
  // Some browsers allow sound without a click.
  context.onstatechange = () => { if (context.state === 'running') unlock(); };
  if (context.state === 'running') unlock();

  // The game stands still in a hidden tab, and so does its sound.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) context.suspend();
    else if (unlocked) context.resume();
  });

  // From 0 to 10. Squared, because ears hear the steps as more even that way.
  function set_volumes(settings) {
    music.gain.value = (settings.music / 10) ** 2;
    effects.gain.value = (settings.sound / 10) ** 2;
  }

  return { play, crowd, mood, unlock, set_volumes };
}
