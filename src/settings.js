import { read, write } from "./storage.js";

// What the player can change on the settings screen. Volumes go from 0 to 10.
export const DEFAULTS = {
  music: 10,
  sound: 10,
  umpire: true,
  effects: true,
  serve_board: true,
  opponent: "normal",
  smooth: true,
  tips: true,
};
// The computer's strength, as set in src/match/brain.js.
export const OPPONENTS = ["easy", "normal", "hard"];
const KEY = "tennis-settings";

// Anything missing or odd in the browser's storage falls back to the default. Who has played before the tips came does not need them.
export function load_settings(storage, played = 0) {
  const saved = read(storage, KEY);

  if (saved?.opponent === "classic") saved.opponent = "easy"; // its old name
  if (saved?.opponent === "legend") saved.opponent = "hard"; // its old name
  const fits = (value, usual) =>
    ({
      number: Number.isInteger(value) && value >= 0 && value <= 10,
      boolean: typeof value === "boolean",
      string: OPPONENTS.includes(value),
    })[typeof usual];

  return Object.fromEntries(
    Object.entries({ ...DEFAULTS, tips: !played }).map(([key, usual]) => [
      key,
      fits(saved?.[key], usual) ? saved[key] : usual,
    ]),
  );
}

export const save_settings = (storage, settings) =>
  write(storage, KEY, settings);
