// What was picked last for a match, so that the menus start there: the names of the players, the surface and the weather (null is any).
import { SURFACES } from "./courts.js";
import { WEATHER } from "./match/weather.js";
import { ROSTER } from "./players.js";
import { read, write } from "./storage.js";

export const NO_PICKS = { you: null, them: null, court: null, sky: null };
const KEY = "tennis-picks";

export function load_picks(storage) {
  const saved = read(storage, KEY),
    names = ROSTER.map(({ name }) => name);
  const known = {
    you: names,
    them: names,
    court: SURFACES,
    sky: Object.keys(WEATHER),
  };

  return Object.fromEntries(
    Object.entries(known).map(([key, values]) => [
      key,
      values.includes(saved?.[key]) ? saved[key] : null,
    ]),
  );
}

export const save_picks = (storage, picks) => write(storage, KEY, picks);
