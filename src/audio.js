// Plays the original sounds. Browsers stay silent until the first key or click,
// so a music cue that comes earlier is remembered and starts then.
export async function createAudio(sounds, load) {
  const context = new AudioContext();
  const buffers = {};
  await Promise.all(Object.entries(sounds).map(async ([id, { file }]) => {
    buffers[id] = await context.decodeAudioData(await (await load(file)).arrayBuffer());
  }));
  const playing = {}; // id -> sources that can still be heard
  let unlocked = false;
  let waiting = null; // the music cue that could not start yet

  function play(id, { loops, stop, volume }) {
    if (stop) {
      for (const source of playing[id] ?? []) source.stop();
      if (waiting === id) waiting = null;
      return;
    }
    if (!unlocked) {
      if (loops > 1) waiting = id;
      return;
    }
    const { skip, length } = sounds[id];
    const source = context.createBufferSource();
    source.buffer = buffers[id];
    let output = context.destination;
    if (volume < 1) {
      output = context.createGain();
      output.gain.value = volume;
      output.connect(context.destination);
    }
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

  // Sounds played while the context is still waking up start as soon as it runs.
  function unlock() {
    if (context.state !== 'running') context.resume();
    if (unlocked) return;
    unlocked = true;
    if (waiting !== null) play(waiting, { loops: Infinity });
  }
  // Some browsers allow sound without a click.
  context.onstatechange = () => { if (context.state === 'running') unlock(); };
  if (context.state === 'running') unlock();

  return { play, unlock };
}
