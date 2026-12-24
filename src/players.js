// Skills run from 1 to 10: forehand, backhand, serve, speed, net, control, spin, stamina. Each player has a set of
// them per surface (hard, clay, grass). Stability, 1 to 10, is how rarely their form strays. Ratings (hard, clay,
// grass) only sum the sets up for the player select. The men have shorts, the women play in a dress.
const player = (name, sets, stability, ratings, trait, outfit, racket, shorts) => ({ name, sets, stability, ratings, trait, outfit, racket, shorts });
const WHITE = '#f7f7f4', NAVY = '#1b2a4a';
const BLACK_HAIR = '#1d1512', DARK_HAIR = '#3a2616', BROWN_HAIR = '#6b4424', BLOND_HAIR = '#e8c25a', RED_HAIR = '#c65a22';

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
  player('GAUFF', [[6, 9, 9, 8, 7, 7, 6, 9], [7, 9, 7, 8, 7, 6, 7, 9], [5, 8, 8, 9, 6, 6, 4, 8]], 6, [9, 9, 6], trait('Runs faster', { run: () => 1.1 }), '#5cf2c4', '#7d3cb5'),
];

// How each likes to play when the computer plays them, from 0 to 1: coming to the net, going after your backhand,
// going for the lines, and drop shots. deep is how far behind the baseline they wait: below 0 is inside it.
// heavy, slice and wall are shots of their own: a high bounce, a low one, and everything close to the baseline.
const STYLES = {
  FEDERER: { net: 0.9, backhand: 0.5, risk: 0.6, drop: 0.7, deep: -0.5, slice: 0.6 }, NADAL: { net: 0.3, backhand: 1, risk: 0.2, drop: 0.5, deep: 1, heavy: 1 },
  DJOKOVIC: { net: 0.3, backhand: 0.6, risk: 0.3, drop: 0.8, deep: 0, wall: 0.6 }, MURRAY: { net: 0.3, backhand: 0.4, risk: 0.1, drop: 1, deep: 0.5, slice: 0.5 },
  WAWRINKA: { net: 0.2, backhand: 0.5, risk: 0.9, drop: 0.2, deep: 0.6, heavy: 0.3 }, MEDVEDEV: { net: 0, backhand: 0.4, risk: 0, drop: 0.1, deep: 1, wall: 1 },
  ALCARAZ: { net: 0.8, backhand: 0.5, risk: 0.8, drop: 1, deep: 0.1, heavy: 0.4 }, SINNER: { net: 0.2, backhand: 0.6, risk: 0.6, drop: 0.3, deep: -0.1 },
  SERENA: { net: 0.4, backhand: 0.6, risk: 0.8, drop: 0.1, deep: -0.3 }, VENUS: { net: 0.8, backhand: 0.3, risk: 0.7, drop: 0.1, deep: -0.2 },
  HENIN: { net: 0.8, backhand: 0.5, risk: 0.5, drop: 0.8, deep: 0, slice: 1 }, SHARAPOVA: { net: 0, backhand: 0.6, risk: 0.9, drop: 0.1, deep: -0.4 },
  OSAKA: { net: 0, backhand: 0.5, risk: 0.8, drop: 0, deep: -0.3 }, SWIATEK: { net: 0.1, backhand: 0.9, risk: 0.4, drop: 0.3, deep: 0.3, heavy: 0.8 },
  SABALENKA: { net: 0.3, backhand: 0.5, risk: 1, drop: 0.5, deep: -0.2 }, GAUFF: { net: 0.4, backhand: 0.7, risk: 0.2, drop: 0.3, deep: 0.7, wall: 0.5 },
};
// What tells them apart on court. band, cap and visor are the colours of what they wear. tail and curls are long hair in the
// hair's colour, and cut is how short hair falls. beard is its thickness (0 to 1), skin below 1 is darker, and build is width
// and height. one_hand plays the backhand with one hand. cheer is what they do after winning (CHEERS in src/match.js).
// fore and back are how they finish a stroke, and save is how they get to a ball they can hardly reach (src/poses.js).
const LOOKS = {
  FEDERER: { one_hand: true, hair: DARK_HAIR, band: '#ffffff', cut: 'swept', beard: 0.1, cheer: 'fist', save: 'slide' },
  NADAL: { hair: DARK_HAIR, band: '#ff7a1a', cut: 'messy', beard: 0.14, skin: 0.9, build: [1.08, 1], cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
  DJOKOVIC: { hair: BLACK_HAIR, cut: 'quiff', beard: 0.16, build: [0.96, 1.02], cheer: 'bow', save: 'slide' },
  MURRAY: { hair: BROWN_HAIR, beard: 0.5, eyes: '#4a7fb0', cap: '#ffffff', build: [1, 1.03], cheer: 'fist', save: 'dive' },
  WAWRINKA: { one_hand: true, hair: BROWN_HAIR, cut: 'messy', beard: 0.42, build: [1.1, 0.98], cheer: 'point', fore: 'fore_jump', save: 'dive' },
  MEDVEDEV: { hair: '#7a5430', cut: 'receding', beard: 0.38, eyes: '#5a86a8', build: [0.97, 1.08], cheer: 'still', fore: 'fore_wide', save: 'dive' },
  ALCARAZ: { hair: BLACK_HAIR, cut: 'messy', band: '#ffd100', beard: 0.1, skin: 0.92, build: [1.06, 1], cheer: 'point', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  SINNER: { hair: RED_HAIR, eyes: '#5c8a4a', cap: '#ffffff', build: [0.93, 1.06], cheer: 'fist', back: 'back2_jump', save: 'slide' },
  SERENA: { hair: BLACK_HAIR, curls: true, band: '#e6007e', skin: 0.62, build: [1.1, 1], cheer: 'spin', fore: 'fore_jump', save: 'dive' },
  VENUS: { hair: BLACK_HAIR, tail: true, visor: '#ffffff', skin: 0.62, build: [0.94, 1.09], cheer: 'spin', fore: 'fore_wide', save: 'dive' },
  HENIN: { one_hand: true, hair: BLOND_HAIR, eyes: '#4a86c0', tail: true, cap: '#ffffff', build: [0.94, 0.94], cheer: 'fist', save: 'slide' },
  SHARAPOVA: { hair: BLOND_HAIR, eyes: '#4f9a6a', tail: true, visor: '#ffffff', build: [0.95, 1.08], cheer: 'bow', fore: 'fore_lasso', save: 'dive' },
  OSAKA: { hair: '#8a5a2c', curls: true, visor: '#141414', skin: 0.72, cheer: 'bow', back: 'back2_jump', save: 'dive' },
  SWIATEK: { hair: BROWN_HAIR, tail: true, cap: '#f7f7f4', build: [0.97, 1.02], cheer: 'jump', fore: 'fore_jump', save: 'slide' },
  SABALENKA: { hair: BLOND_HAIR, eyes: '#4a86c0', tail: true, band: '#101010', build: [1.05, 1.05], cheer: 'dance', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  GAUFF: { hair: BLACK_HAIR, tail: true, band: '#ffffff', skin: 0.66, cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
};
for (const one of ROSTER) Object.assign(one, { style: STYLES[one.name], look: LOOKS[one.name] });

// What to try against a player, for the VS card. It is worked out from the numbers the computer plays them with.
export function tip_against({ style, skills: [forehand, backhand, , , , , , stamina] }) {
  if (style.net >= 0.8) return 'Comes to the net: pass them down the sides';
  if (style.deep >= 0.6) return 'Waits far back: hit short, with the down arrow';
  if (forehand - backhand >= 2) return 'The backhand is weaker: hit to it';
  if (stamina <= 6) return 'Tires early: keep the rally going';
  if (style.risk >= 0.8) return 'Goes for the lines: keep the ball in and wait for a miss';
  return 'Learns where you like to hit: mix your shots';
}

// How players without a look of their own are drawn, near and far, as in a match between two made-up ones.
export const VISITOR = { outfit: '#e8543f', racket: '#2b2b2b', shorts: WHITE, look: { hair: BLACK_HAIR, cut: 'swept' } };
export const HOME = { outfit: '#f6f6ec', racket: '#5e6acf', shorts: NAVY, look: { hair: BROWN_HAIR, cut: 'messy' } }; // as drawn: white, with a blue racket

// surface picks the set of skills. height and speed are what the ball keeps at its first bounce, as [numerator, denominator].
// bounce is how the ball sounds on it: rate changes the pitch.
// walls are the light and the dark of the stadium, and note describes the bounce on the court step.
// ground replaces the colours that the grass court is drawn in. #6cac00 is its mown stripes, which no other court has.
const hard = {
  name: 'Hard', note: 'Medium, even bounce', surface: 0, height: [2, 3], speed: [3, 5], bounce: { rate: 1.05, volume: 1 },
  ground: { '#78bf00': '#3f8fd2', '#5f9700': '#2a6aa8', '#6cac00': null, '#3f5300': '#17395c' },
  walls: ['#1f6db5', '#0c2f57'], dust: '#d4e9fb',
};
export const COURTS = {
  hard,
  clay: {
    name: 'Clay', note: 'Slow, high bounce', surface: 1, height: [37, 50], speed: [1, 2], bounce: { rate: 0.95, volume: 0.8 },
    ground: { '#78bf00': '#d9702f', '#5f9700': '#a94f1e', '#6cac00': null, '#3f5300': '#5c2a0e' },
    walls: ['#a5451d', '#54200b'], dust: '#f3b98f',
  },
  grass: { name: 'Grass', note: 'Fast, low bounce', surface: 2, height: [29, 50], speed: [7, 10], bounce: { rate: 1, volume: 0.65 }, walls: ['#018b5a', '#00482f'], dust: '#e2f5a8' },
  night: { ...hard, name: 'Hard night', night: true, ground: { '#78bf00': '#4a5fd6', '#5f9700': '#0c0722', '#6cac00': null, '#3f5300': '#0b0820' }, walls: ['#4b3fae', '#191445'] },
};

// crowd is what the fans of neither player wear, hats how many of them have one, and wall what grows along the walls.
// boards are the names painted on the walls between the city's own.
export const EVENTS = [
  { name: 'MELBOURNE', court: 'hard', boards: ['ROLEX', 'KIA', 'EMIRATES'], city: { crowd: ['#ffd34d', '#ffffff', '#46b27a', '#ff9a4d', '#8fd3ff'], hats: 0.4, hat: '#f2d98c' } },
  { name: 'PARIS', court: 'clay', boards: ['LACOSTE', 'PERRIER', 'BNP PARIBAS'], city: { crowd: ['#f7f1e3', '#e9d9b8', '#ffffff', '#c9d6e8', '#d98c6a'], hats: 0.55, hat: '#fbf6e6', wall: ['#2f6b34', '#e2562f'] } },
  { name: 'LONDON', court: 'grass', boards: ['SLAZENGER', 'ROLEX', 'EVIAN'], city: { crowd: ['#ffffff', '#f4f4f4', '#e6dcf5', '#cfe3f7', '#f7d9e3'], hats: 0.12, hat: '#ffffff', wall: ['#1f5a2a', '#b48cf0'] } },
  { name: 'NEW YORK', court: 'night', boards: ['WILSON', 'IBM', 'EMIRATES'], city: { crowd: ['#ffd23c', '#ff5fa2', '#46d3ff', '#ffffff', '#8c7bff'], hats: 0.2, hat: '#ffd23c' } },
];

export const look_of = (player, side) => (player.outfit ? player : [HOME, VISITOR][side]);
// The two greens the court is drawn in, as this one has them.
export const turf_of = ({ ground }) => ['#78bf00', '#5f9700'].map((color) => ground?.[color] ?? color);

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
