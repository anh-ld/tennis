import { read, write } from "./storage.js";

// Settings. Volumes 0..10.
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
// Computer strengths, see brain.js.
export const OPPONENTS = ["easy", "normal", "hard"];
const KEY = "tennis-settings";

// Missing or odd = default. No tips for earlier players.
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
