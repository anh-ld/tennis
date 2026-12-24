// Turns notes into sound, sample by sample. Each note takes computing time only for its own length, unlike with the browser's audio nodes.
const NOISE = Float32Array.from({ length: 48000 }, () => Math.random() * 2 - 1);

const WAVES = {
  sine: (at) => Math.sin(2 * Math.PI * at),
  triangle: (at) => 1 - 4 * Math.abs(at - 0.5),
  sawtooth: (at, step) => 2 * at - 1 - corner(at, step),
  square: (at, step) => (at < 0.5 ? 1 : -1) + corner(at, step) - corner((at + 0.5) % 1, step),
};
// Rounds the jump of a wave, which would whistle otherwise.
function corner(at, step) {
  if (at < step) return -((at / step - 1) ** 2);
  if (at > 1 - step) return ((at - 1) / step + 1) ** 2;
  return 0;
}

// The usual second-order filter: b0, b1, b2, a1, a2.
function filter({ hz, cut, band }, rate) {
  const w = 2 * Math.PI * Math.min(band ?? cut, rate * 0.45) / rate;
  const cos = Math.cos(w), alpha = Math.sin(w) / (band ? 2 : Math.SQRT2);
  const [b0, b1, b2] = band ? [alpha, 0, -alpha] : hz ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -1 - cos, (1 + cos) / 2];
  return [b0, b1, b2, -2 * cos, 1 - alpha].map((v) => v / (1 + alpha));
}

// What rings on past the end of a loop is heard at its start. volume is applied to the whole before it is limited, so it never clips.
// It pauses after each note, so that a long tune can be made without holding up the game.
function* rendering({ notes, length, loop, volume = 1 }, rate) {
  const out = new Float32Array(Math.round(length * rate));
  for (const note of notes) {
    const { at, hz, to, type, long, attack = 0.012 } = note;
    const [b0, b1, b2, a1, a2] = filter(note, rate);
    const wave = WAVES[type];
    const from = Math.round(at * rate), rise = Math.max(1, attack * rate), count = Math.ceil((attack + long * 1.8) * rate);
    const fade = 0.0001 ** (1 / (long * 1.8 * rate)), slide = to ? (to / hz) ** (1 / (long * rate)) : 1;
    const start = Math.floor(Math.random() * NOISE.length); // no two claps alike
    let phase = 0, step = hz / rate, level = note.volume;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < count; i++) {
      let place = from + i;
      if (place >= out.length) {
        if (!loop) break;
        place -= out.length;
      }
      const x = hz ? wave(phase, step) : NOISE[(start + i) % NOISE.length];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      if (i >= rise) level *= fade;
      out[place] += i < rise ? y * level * i / rise : y * level;
      if (hz) {
        phase += step;
        if (phase >= 1) phase -= 1;
        if (i < long * rate) step *= slide;
      }
    }
    yield;
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * volume);
  return out;
}

export function render(tune, rate) {
  const work = rendering(tune, rate);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

export async function make_buffer(context, tune) {
  const work = rendering(tune, context.sampleRate);
  let now = work.next();
  while (!now.done) {
    await new Promise((resolve) => setTimeout(resolve));
    now = work.next();
  }
  const samples = now.value;
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  return buffer;
}
