// The sound of the crowd, made from filtered noise and a few voices, so it needs no sound files.
const VOICES = 14;

export function createCrowd(context, output) {
  const seconds = 6;
  const noise = context.createBuffer(1, seconds * context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    low += (Math.random() * 2 - 1 - low) * 0.12; // softer highs than plain noise
    data[i] = low * 2.5;
  }
  // The loop's ends meet: its last tenth fades into what comes before its start.
  const blend = Math.floor(data.length / 10);
  const body = data.length - blend;
  for (let i = 0; i < blend; i++) data[i] = data[i] * Math.sqrt(i / blend) + data[body + i] * Math.sqrt(1 - i / blend);

  function hiss(frequency, width, to) {
    const source = context.createBufferSource();
    Object.assign(source, { buffer: noise, loop: true, loopEnd: body / context.sampleRate });
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = width;
    source.connect(filter);
    filter.connect(to);
    source.start(0, Math.random() * 4);
    return { source, filter };
  }

  // The murmur never stops. Only its volume changes.
  const murmur = context.createGain();
  murmur.gain.value = 0;
  murmur.connect(output);
  hiss(420, 0.7, murmur);
  hiss(900, 1.2, murmur);

  // Many voices at once on one vowel. Pitches slide from 1 to `slide` times their start.
  function shout({ volume, attack, hold, fade, vowel, slide }) {
    const now = context.currentTime;
    const end = now + attack + hold + fade;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.setValueAtTime(volume, now + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(output);
    const mouth = context.createBiquadFilter();
    mouth.type = 'bandpass';
    mouth.frequency.value = vowel;
    mouth.Q.value = 1.1;
    const voices = context.createGain();
    voices.gain.value = 0.9 / VOICES;
    mouth.connect(voices);
    voices.connect(gain);
    for (let i = 0; i < VOICES; i++) {
      const voice = context.createOscillator();
      voice.type = 'sawtooth';
      const pitch = 110 + Math.random() * 190;
      const from = now + Math.random() * 0.12;
      voice.frequency.setValueAtTime(pitch, from);
      voice.frequency.linearRampToValueAtTime(pitch * slide, end);
      voice.connect(mouth);
      voice.start(from);
      voice.stop(end);
    }
    const { source } = hiss(vowel * 1.6, 0.6, gain);
    source.stop(end);
  }

  return {
    level: (value) => murmur.gain.setTargetAtTime(value * 0.5, context.currentTime, 0.35),
    gasp: () => shout({ volume: 0.4, attack: 0.09, hold: 0.25, fade: 0.8, vowel: 520, slide: 0.72 }),
    roar: () => shout({ volume: 0.55, attack: 0.3, hold: 0.9, fade: 2, vowel: 780, slide: 1.12 }),
  };
}
