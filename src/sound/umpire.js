const CALM =
  /^(Daniel|Arthur|Kate|Serena|Martha|Microsoft (George|Hazel|Susan))\b/; // the voices that sound like an umpire

// Only voices on this computer: others would send the words to a server.
export function pick_voice(voices) {
  const own = voices.filter(
    ({ localService, lang }) => localService && /^en\b/i.test(lang),
  );

  return (
    own.find(({ name }) => CALM.test(name)) ??
    own.find((voice) => voice.default) ??
    own.find(({ lang }) => /GB/i.test(lang)) ??
    own[0]
  );
}

globalThis.speechSynthesis?.getVoices(); // Chrome loads them on the first call

// volume is from 0 to 1. An empty text stops what is being said.
export function say(text, volume = 1) {
  const speech = globalThis.speechSynthesis;

  if (!speech) return;
  if (!text || speech.pending) speech.cancel();
  const voice = text && volume && pick_voice(speech.getVoices());

  if (!voice) return;
  speech.speak(
    Object.assign(new SpeechSynthesisUtterance(text), {
      voice,
      lang: voice.lang,
      volume,
      rate: 1.05,
    }),
  );
}

const POINTS = ["love", "fifteen", "thirty", "forty"];
const spoken = (name) => name[0] + name.slice(1).toLowerCase();

// The score as an umpire calls it, the server's first.
export function call_score([ours, theirs], server_name, receiver_name) {
  if (ours >= 3 && theirs >= 3)
    return ours === theirs
      ? "Deuce"
      : `Advantage, ${spoken(ours > theirs ? server_name : receiver_name)}`;
  const score =
    ours === theirs
      ? `${POINTS[ours]} all`
      : `${POINTS[ours]}, ${POINTS[theirs]}`;

  return score[0].toUpperCase() + score.slice(1);
}

export const call_game = (name, over) =>
  over ? `Game, set and match, ${spoken(name)}` : `Game, ${spoken(name)}`;
