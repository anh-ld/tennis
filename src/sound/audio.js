import { create_band } from "./band.js";
import { MURMUR } from "./ids.js";

// Volume 0..10 -> gain. Squared: sounds even to the ear.
export const loudness = (volume) => (volume / 10) ** 2;

// Plays sound files. Loops wait for the 1st key or click, and for loading.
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
      console.warn(`${file} cannot be played`, error); // others still can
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
  const waiting = new Set(); // loops not started yet

  // volume: 0..1. pan: -1 left..1. rate: pitch.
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
    // Several takes per file, never the same 2x in a row.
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
    // MP3/M4A pad both ends, so game.json has the real start and length.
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

  // Fans, never stop. level: 0..1.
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

  // Generated music: groove, heart, '' = none, fanfare on top.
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
    for (const id of ids) play(id, { loops: Infinity }); // not loaded: waits again
    if (now) murmur(now);
  }

  // Starts queued sounds once the context runs.
  function unlock() {
    if (context.state !== "running") context.resume();
    if (unlocked) return;
    unlocked = true;
    start_waiting();
    if (tune) mood(tune);
  }

  // Some browsers need no click.
  context.onstatechange = () => {
    if (context.state === "running") unlock();
  };

  if (context.state === "running") unlock();

  // Hidden tab: game and sound pause.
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

  // Title music first: needed now.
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
