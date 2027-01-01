import { make_buffer } from "./synth.js";

// Music made in code, so it needs no sound files: a soft groove for the quiet screens, a heartbeat for match points and a
// fanfare for a win. Each is made once, ahead of its use. The two loops never stop, only their volume changes.
const BEAT = 60 / 96;
const hz = (note) => 440 * 2 ** ((note - 69) / 12); // a MIDI note number

function groove() {
  const notes = [];

  // F major 7, D minor 7, G minor 7 and C 9, two bars of eight half beats each.
  [
    [53, [64, 69, 72]],
    [50, [65, 69, 72]],
    [55, [65, 70, 74]],
    [48, [64, 70, 74]],
  ].forEach(([bass, chord], bar) => {
    const at = (half) => ((bar * 8 + half) * BEAT) / 2;

    for (const [half, long] of [
      [0, 1.6],
      [3, 0.5],
      [6, 0.7],
    ])
      for (const note of chord)
        notes.push({
          at: at(half),
          hz: hz(note),
          long,
          volume: 0.075,
          type: "triangle",
          cut: 1500,
        });
    for (const [half, up] of [
      [0, 0],
      [3, 0],
      [4, 7],
      [7, 12],
    ])
      notes.push({
        at: at(half),
        hz: hz(bass - 12 + up),
        long: 0.42,
        volume: 0.24,
        type: "triangle",
        cut: 600,
      });
    for (let half = 1; half < 8; half += 2)
      notes.push({ at: at(half), long: 0.05, volume: 0.035, cut: 7000 });
    for (const [half, note] of bar % 2
      ? [
          [2, 77],
          [3, 76],
          [5, 72],
        ]
      : [
          [1, 72],
          [2, 76],
          [4, 79],
          [5, 77],
        ])
      notes.push({
        at: at(half),
        hz: hz(note),
        long: 0.5,
        volume: 0.06,
        type: "sine",
        cut: 4000,
      });
  });

  return { notes, length: 16 * BEAT, loop: true, volume: 2 };
}

function heart() {
  const thump = (at, volume) => ({
    at,
    hz: 105,
    to: 48,
    long: 0.2,
    volume,
    type: "triangle",
    cut: 420,
  });

  return {
    notes: [thump(0, 0.55), thump(0.26, 0.38)],
    length: 0.88,
    loop: true,
  };
}

function fanfare() {
  const notes = [];

  for (const [at, chord, long] of [
    [0, [60, 64, 67], 0.16],
    [0.18, [60, 64, 67], 0.16],
    [0.36, [60, 64, 67], 0.16],
    [0.54, [65, 69, 72], 0.4],
    [0.98, [62, 67, 71], 0.22],
    [1.22, [64, 67, 72, 76], 1.5],
  ]) {
    for (const note of chord)
      for (const off of [0.997, 1.003])
        notes.push({
          at,
          hz: hz(note) * off,
          long,
          volume: 0.05,
          type: "sawtooth",
          cut: 2400,
        });
  }

  return { notes, length: 3, volume: 2.6 };
}

export const TUNES = { groove, heart, fanfare };

export function create_band(context, output) {
  const buffers = Object.fromEntries(
    Object.entries(TUNES).map(([name, tune]) => [
      name,
      make_buffer(context, tune()),
    ]),
  );
  const parts = {}; // name -> its volume

  function part(name) {
    if (parts[name]) return;
    const gain = context.createGain();

    gain.gain.value = 0;
    gain.connect(output);
    const source = context.createBufferSource();

    source.loop = true;
    source.connect(gain);
    parts[name] = gain;
    buffers[name].then((buffer) => {
      source.buffer = buffer;
      source.start();
    });
  }

  return {
    // Fades to groove, heart or, for '', silence.
    mood(name) {
      if (name) part(name);
      for (const [key, gain] of Object.entries(parts))
        gain.gain.setTargetAtTime(
          key === name ? 1 : 0,
          context.currentTime,
          0.25,
        );
    },
    async fanfare() {
      const source = context.createBufferSource();

      source.buffer = await buffers.fanfare;
      source.connect(output);
      source.start();
    },
  };
}
