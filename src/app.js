import { create_bus } from "./events.js";
import { new_career } from "./career.js";
import { new_lesson } from "./match/lesson.js";
import { NO_PICKS } from "./picks.js";
import { DEFAULTS } from "./settings.js";

export const today = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// Outside services. Defaults: silent, nothing saved.
// on_sound(id, { loops, stop, volume, pan, rate })
// on_murmur(level): crowd loudness
// on_mood(name): generated music; on_fanfare(): one tune over it
// on_say(text): umpire voice
// bus: event bus
// on_settings(), on_career(), on_picks(): these changed
// lesson: tips learned (lesson.js)
// demo: the match behind the title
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
