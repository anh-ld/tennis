import { create_bus } from "./events.js";
import { new_career } from "./career.js";
import { new_lesson } from "./match/lesson.js";
import { NO_PICKS } from "./picks.js";
import { DEFAULTS } from "./settings.js";

export const today = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// What the screens and the match need from outside, in silence and with nothing saved unless the page gives more:
// on_sound(id, { loops, stop, volume, pan, rate }) plays or stops a sound, on_murmur(level) is how loud the fans are, on_mood(name) the
// music made in code and on_fanfare() one more tune over it, on_say(text) the umpire's voice,
// bus is the pub/sub event bus, and on_settings(), on_career() and on_picks() say that these have changed.
// lesson is what the player has learned from the tips, as in src/match/lesson.js, and demo says that the match is only looked at, behind the title.
export const create_app = (given) => ({
  settings: { ...DEFAULTS },
  lesson: new_lesson(),
  career: new_career(),
  picks: { ...NO_PICKS },
  random: Math.random,
  date: today,
  bus: create_bus(),
  on_sound() {},
  on_murmur() {},
  on_mood() {},
  on_fanfare() {},
  on_say() {},
  on_settings() {},
  on_career() {},
  on_picks() {},
  ...given,
});
