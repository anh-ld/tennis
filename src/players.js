// Every fact about the players, courts and events. src/match.js turns them into numbers.

// Skills run from 1 to 10: forehand, backhand, serve, speed, net, control, spin, stamina. Each player has a set of
// them per surface (hard, clay, grass). Stability, 1 to 10, is how rarely their form strays. Ratings (hard, clay,
// grass) only sum the sets up for the player select. The men have shorts, the women play in a dress.
const player = (name, sets, stability, ratings, trait, outfit, racket, shorts) => ({ name, sets, stability, ratings, trait, outfit, racket, shorts });
const WHITE = '#f7f7f4', NAVY = '#1b2a4a', HAIR = '#3a2616';

// Besides its text, a trait may have speed, spread, bounce and run, each a factor for the situation
// src/match.js describes, a reach in court units, and calm (no nerves on break points).
const trait = (text, effects) => ({ text, ...effects });
const when = (test, factor) => (s) => (test(s) ? factor : 1);
const returning = (s) => s.returning;
const groundstroke = (s) => s.ground;
const break_point = (s) => s.break_point;

export const ROSTER = [
  player('FEDERER', [[10, 8, 9, 8, 10, 9, 7, 7], [9, 7, 8, 8, 8, 8, 8, 7], [10, 9, 10, 8, 10, 10, 7, 7]], 9, [9, 7, 10], trait('Hits harder from inside the court', { speed: when((s) => s.inside, 1.12) }), '#f4f4f4', '#c8102e', NAVY),
  { ...player('NADAL', [[9, 8, 7, 9, 8, 8, 9, 10], [10, 9, 7, 10, 8, 9, 10, 10], [9, 8, 8, 8, 9, 8, 8, 9]], 9, [8, 10, 8], trait('Left-handed'), '#c6f01e', '#ffd100', WHITE), left: true },
  player('DJOKOVIC', [[9, 10, 9, 9, 7, 10, 8, 10], [9, 10, 7, 9, 7, 9, 8, 10], [9, 10, 9, 9, 8, 10, 6, 8]], 9, [10, 9, 9], trait('Faster, more exact returns of serve', { speed: when(returning, 1.1), spread: when(returning, 0.85) }), '#15235a', '#e8e8e8', WHITE),
  player('MURRAY', [[7, 9, 8, 9, 7, 8, 6, 9], [7, 8, 6, 8, 7, 7, 7, 9], [8, 9, 8, 9, 8, 9, 6, 9]], 6, [8, 7, 9], trait('Runs faster when behind in games', { run: when((s) => s.behind_in_games, 1.12) }), '#5a6472', '#101010', WHITE),
  player('WAWRINKA', [[9, 10, 8, 6, 6, 6, 7, 7], [9, 10, 8, 7, 6, 7, 8, 8], [8, 8, 8, 5, 5, 5, 5, 7]], 4, [8, 9, 6], trait('Backhand as strong as a forehand', { speed: (s) => (s.back ? s.as_forehand : 1) }), '#7b1e3a', '#f0c808', WHITE),
  player('MEDVEDEV', [[8, 10, 9, 8, 5, 9, 4, 9], [6, 8, 7, 7, 4, 7, 5, 9], [7, 9, 9, 7, 5, 8, 3, 8]], 5, [9, 6, 7], trait('More exact from behind the baseline', { spread: when((s) => s.behind_baseline, 0.85) }), '#b9bec7', '#c8102e', NAVY),
  player('ALCARAZ', [[10, 8, 8, 10, 8, 7, 8, 8], [10, 8, 7, 10, 8, 8, 9, 9], [10, 8, 9, 10, 9, 8, 8, 8]], 7, [8, 9, 9], trait('Harder volleys and smashes', { speed: when((s) => s.volley || s.smash, 1.12) }), '#e3172a', '#ffd100', WHITE),
  player('SINNER', [[10, 10, 9, 8, 6, 9, 7, 8], [9, 9, 7, 8, 6, 8, 8, 7], [9, 9, 9, 7, 6, 9, 6, 7]], 8, [10, 8, 8], trait('Hits harder late in a rally', { speed: when((s) => s.shot >= 5, 1.12) }), '#f0c808', '#101010', WHITE),
  player('SERENA', [[10, 9, 10, 7, 7, 8, 6, 7], [9, 8, 9, 6, 6, 7, 7, 7], [10, 9, 10, 7, 8, 8, 5, 7]], 7, [10, 8, 10], trait('Serves harder on big points', { speed: when((s) => s.serve && s.big_point, 1.12) }), '#141414', '#e6007e'),
  player('VENUS', [[8, 8, 9, 8, 8, 6, 5, 7], [7, 7, 7, 7, 7, 5, 6, 7], [9, 9, 10, 8, 10, 7, 4, 7]], 6, [8, 6, 10], trait('Longer reach', { reach: 8 }), '#7d3cb5', '#e8e8e8'),
  player('HENIN', [[8, 10, 6, 8, 9, 8, 7, 7], [9, 10, 6, 9, 9, 9, 9, 8], [7, 9, 7, 8, 9, 7, 6, 7]], 8, [8, 10, 7], trait('Low, sliced backhand', { bounce: when((s) => s.back, 0.85) }), '#bfe4ff', '#15235a'),
  player('SHARAPOVA', [[9, 9, 8, 6, 5, 7, 4, 8], [9, 9, 7, 6, 5, 8, 6, 9], [9, 9, 8, 5, 5, 7, 3, 8]], 8, [8, 9, 8], trait('Calm and exact on break points', { spread: when(break_point, 0.85), calm: true }), '#ffc2dc', '#101010'),
  player('OSAKA', [[10, 9, 10, 8, 4, 7, 5, 7], [8, 7, 7, 5, 3, 5, 5, 6], [8, 7, 9, 5, 4, 5, 3, 5]], 4, [10, 5, 5], trait('Harder first serve', { speed: when((s) => s.serve && s.first_serve, 1.12) }), '#e6007e', '#101010'),
  player('SWIATEK', [[9, 8, 7, 9, 6, 8, 9, 9], [10, 9, 6, 10, 6, 9, 10, 10], [9, 8, 7, 8, 6, 7, 7, 8]], 8, [8, 10, 7], trait('Forehand kicks up high', { bounce: when((s) => s.fore, 1.15) }), '#d3b8ff', '#c8102e'),
  player('SABALENKA', [[10, 10, 10, 7, 6, 6, 7, 7], [9, 8, 8, 6, 6, 5, 8, 7], [10, 9, 10, 5, 6, 5, 5, 7]], 5, [10, 8, 8], trait('Biggest groundstrokes, less exact', { speed: when(groundstroke, 1.15), spread: when(groundstroke, 1.15) }), '#ff6f61', '#101010'),
  player('GAUFF', [[6, 9, 9, 9, 7, 7, 6, 9], [7, 9, 7, 10, 7, 6, 7, 9], [5, 8, 8, 9, 6, 6, 4, 8]], 6, [9, 9, 6], trait('Runs faster', { run: () => 1.1 }), '#5cf2c4', '#7d3cb5'),
];

// Who plays in the far half of an Exhibition, so that the two sides differ.
export const VISITOR = { outfit: '#e8543f', racket: '#2b2b2b' };

const channels = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const shaded = (color, light) => `#${channels(color).map((c) => Math.min(255, Math.round(c * light)).toString(16).padStart(2, '0')).join('')}`;

// The players are drawn in white with grey-lavender shade and a blue racket. Skin, hair and outlines stay.
// The men's shorts and short hair are extra paths with named fills, left out for everyone else.
export const kit_colours = ({ outfit, racket, shorts }) => (color) => {
  if (!color.startsWith('#')) return shorts ? { shorts, shade: shaded(shorts, 0.82), hair: HAIR }[color] : null;
  const [r, g, b] = channels(color);
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  const saturation = max && spread / max;
  const blue = b === max && b - Math.max(r, g) >= spread / 2;
  if (blue && saturation >= 0.5 && max >= 150) return shaded(racket, max / 190);
  // White keeps its little differences; the shade stays darker than it.
  const white = max >= 220 && saturation <= 0.14 && r >= b && g >= b;
  if (white || (max >= 140 && saturation <= 0.45 && (blue || saturation < 0.02))) return shaded(outfit, max / 248);
  return color;
};

// surface picks the set of skills. height and speed are what the ball keeps at its first bounce, as [numerator, denominator].
// ground recolours the court and its surrounds, and note describes the bounce on the court step.
const hard = {
  name: 'Hard', note: 'Medium, even bounce', surface: 0, height: [2, 3], speed: [3, 5],
  ground: { '#78bf00': '#3f8fd2', '#5f9700': '#2a6aa8', '#6cac00': '#3880c0', '#3f5300': '#17395c' },
};
export const COURTS = {
  hard,
  clay: {
    name: 'Clay', note: 'Slow, high bounce', surface: 1, height: [37, 50], speed: [1, 2],
    ground: { '#78bf00': '#d9702f', '#5f9700': '#a94f1e', '#6cac00': '#c46228', '#3f5300': '#5c2a0e' },
  },
  grass: { name: 'Grass', note: 'Fast, low bounce', surface: 2, height: [29, 50], speed: [7, 10] },
  night: { ...hard, name: 'Hard night', ground: { '#78bf00': '#4a5fd6', '#5f9700': '#0c0722', '#6cac00': '#2b2f7a', '#3f5300': '#0b0820' } },
};

export const EVENTS = [
  { name: 'MELBOURNE', court: 'hard' },
  { name: 'PARIS', court: 'clay' },
  { name: 'LONDON', court: 'grass' },
  { name: 'NEW YORK', court: 'night' },
];

// The form a player turns up in for one match: how many skills it moves, and by how much.
export const FORMS = {
  fire: { name: 'On fire', count: 6, by: [2, 3] },
  good: { name: 'Good', count: 3, by: [1, 1] },
  normal: { name: 'Normal', count: 0, by: [0, 0] },
  off: { name: 'Off day', count: 4, by: [-3, -1] },
};
const UNSTEADY = 0.08; // the chance of not being Normal grows by this for each point of stability below 10
const UNSTEADY_AT_10 = 0.04;
const FIRE_SHARE = 0.3, GOOD_SHARE = 0.35; // of the matches that are not Normal; the rest are off days

// The player's skills on this court for one match, as a new list: the roster never changes.
export function draw_form({ sets, stability }, court, random) {
  const skills = [...sets[court.surface]];
  const chance = UNSTEADY_AT_10 + UNSTEADY * (10 - stability);
  const roll = random();
  const share = roll / chance;
  const form = roll >= chance ? FORMS.normal
    : share < FIRE_SHARE ? FORMS.fire
    : share < FIRE_SHARE + GOOD_SHARE ? FORMS.good : FORMS.off;
  const [low, high] = form.by;
  // Only skills with room to move, so the form is never wasted on one already at its limit.
  const open = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => (low > 0 ? skills[i] < 10 : skills[i] > 1));
  for (let n = 0; n < form.count && open.length; n++) {
    const [i] = open.splice(Math.floor(random() * open.length), 1);
    skills[i] = Math.min(10, Math.max(1, skills[i] + low + Math.floor(random() * (high - low + 1))));
  }
  return { form: form.name, skills };
}
