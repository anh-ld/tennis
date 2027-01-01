import { create_band } from "./band.js";
import { MURMUR } from "./ids.js";

// How loud a volume from 0 to 10 is. Squared, because ears hear the steps as more even that way.
export const loudness = (volume) => (volume / 10) ** 2;

// Plays the sound files. Browsers stay silent until the first key or click, and files take a while to load,
// so a loop that is asked for earlier is remembered and starts as soon as it can.
export function create_audio(sounds, load) {
  const context = new AudioContext();
  const buffers = {};

  async function fetch_sound(id) {
    const { file } = sounds[id];

    try {
      buffers[id] = await context.decodeAudioData(
        await (await load(file)).arrayBuffer(),
      );
    } catch (error) {
      console.warn(`${file} cannot be played`, error); // the others still can
    }

    start_waiting();
  }

  const bus = () => {
    const gain = context.createGain();

    gain.gain.value = 1;
    gain.connect(context.destination);

    return gain;
  };

  const [music, effects] = [bus(), bus()];
  const playing = {};
  const last_take = {};
  let unlocked = false;
  const waiting = new Set(); // the loops that could not start yet

  // volume is from 0 to 1, pan from -1 (left) to 1, and rate changes the pitch.
  function play(id, { loops, stop, volume, pan, rate }) {
    if (stop) {
      for (const source of playing[id] ?? []) source.stop();
      waiting.delete(id);

      return;
    }

    if (!unlocked || !buffers[id]) {
      if (loops > 1) waiting.add(id);

      return;
    }

    const { length, takes = 1, music: is_music } = sounds[id];
    // A file can hold several takes of a sound in a row. The same one never plays twice running.
    const take =
      takes > 1
        ? ((last_take[id] ?? 0) + 1 + Math.floor(Math.random() * (takes - 1))) %
          takes
        : 0;

    last_take[id] = take;
    const skip = sounds[id].skip + take * length;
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
    // MP3 and M4A add silence at both ends, so game.json says where the sound really starts and how long it is.
    if (loops > 1) {
      Object.assign(source, {
        loop: true,
        loopStart: skip,
        loopEnd: skip + length,
      });
      source.start(0, skip);
    } else source.start(0, skip, length);
    const sources = (playing[id] ??= new Set());

    sources.add(source);
    source.onended = () => sources.delete(source);
  }

  // The fans, who never stop: level is from 0 to 1.
  let fans = null,
    now = 0;

  function murmur(level) {
    now = level;
    if (!unlocked || !buffers[MURMUR] || (!fans && !now)) return;

    if (!fans) {
      fans = context.createGain();
      fans.gain.value = 0;
      fans.connect(effects);
      const { skip, length } = sounds[MURMUR];
      const source = context.createBufferSource();

      Object.assign(source, {
        buffer: buffers[MURMUR],
        loop: true,
        loopStart: skip,
        loopEnd: skip + length,
      });
      source.connect(fans);
      source.start(0, skip);
    }

    fans.gain.setTargetAtTime(now, context.currentTime, 0.35);
  }

  // The music made in code: groove, heart or '' for none and a fanfare over what plays.
  const band = create_band(context, music);
  let tune = "";
  let muted = false;
  let lastVolumes = { music: 10, sound: 10 };

  function mood(name) {
    tune = name;
    if (unlocked) band.mood(name);
  }

  function fanfare() {
    if (unlocked) band.fanfare();
  }

  function start_waiting() {
    if (!unlocked) return;
    const ids = [...waiting];

    waiting.clear();
    for (const id of ids) play(id, { loops: Infinity }); // one that is not loaded yet waits again
    if (now) murmur(now);
  }

  // Sounds played while the context is still waking up start as soon as it runs.
  function unlock() {
    if (context.state !== "running") context.resume();
    if (unlocked) return;
    unlocked = true;
    start_waiting();
    if (tune) mood(tune);
  }

  // Some browsers allow sound without a click.
  context.onstatechange = () => {
    if (context.state === "running") unlock();
  };

  if (context.state === "running") unlock();

  // The game stands still in a hidden tab, and so does its sound.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) context.suspend();
    else if (unlocked) context.resume();
  });

  function apply_gains() {
    music.gain.value = muted ? 0 : loudness(lastVolumes.music);
    effects.gain.value = muted ? 0 : loudness(lastVolumes.sound);
  }

  function set_volumes(settings) {
    lastVolumes = { music: settings.music, sound: settings.sound };
    apply_gains();
  }

  function set_muted(flag) {
    muted = Boolean(flag);
    apply_gains();
  }

  // The title's music comes first, for it is needed at once.
  const ids = Object.keys(sounds),
    title = ids.find((id) => sounds[id].music);

  fetch_sound(title).then(() =>
    ids.filter((id) => id !== title).forEach(fetch_sound),
  );

  return {
    running: () => context.state === "running",
    play,
    murmur,
    mood,
    fanfare,
    unlock,
    set_volumes,
    set_muted,
  };
}
