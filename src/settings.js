// What the player can change on the settings screen. Volumes go from 0 to 10.
export const DEFAULTS = { music: 10, sound: 10, umpire: true, effects: true, serve_board: true, opponent: 'normal', level: 4, smooth: false };
// The computer's strength. Easy is the original one, and Auto follows your results by moving `level`, from 1 to 10.
export const OPPONENTS = ['easy', 'normal', 'hard', 'legend', 'auto'];
const KEY = 'tennis-settings';

// Anything missing or odd in the browser's storage falls back to the default.
export function load_settings(storage) {
  let saved;
  try { saved = JSON.parse(storage().getItem(KEY)); } catch { /* storage blocked or not JSON */ }
  if (saved?.opponent === 'classic') saved.opponent = 'easy'; // its old name
  if (saved?.level === 0) delete saved.level;
  const fits = (value, usual) => ({
    number: Number.isInteger(value) && value >= 0 && value <= 10,
    boolean: typeof value === 'boolean',
    string: OPPONENTS.includes(value),
  })[typeof usual];
  return Object.fromEntries(Object.entries(DEFAULTS).map(([key, usual]) => [key, fits(saved?.[key], usual) ? saved[key] : usual]));
}

export function save_settings(storage, settings) {
  try { storage().setItem(KEY, JSON.stringify(settings)); } catch { /* storage blocked: they last until the page closes */ }
}
