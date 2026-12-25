const WHITE = '#f7f7f4', NAVY = '#1b2a4a';
const BLACK_HAIR = '#1d1512', DARK_HAIR = '#3a2616', BROWN_HAIR = '#6b4424', BLOND_HAIR = '#e8c25a', RED_HAIR = '#c65a22';

const when = (test, factor) => (s) => (test(s) ? factor : 1);
const returning = (s) => s.returning;
const groundstroke = (s) => s.ground;
const break_point = (s) => s.break_point;

// sets are the skills on each surface, from 1 to 10: forehand, backhand, serve, speed, net, control, spin, stamina.
// stability, 1 to 10, is how rarely their form strays. ratings only sum the sets up for the player select.
// The men have shorts, the women play in a dress. left is a left-hander.
//
// A trait may have speed, spread, bounce and run, each a factor for the situation src/match/rules.js describes, a reach in
// court units, and calm (no nerves on break points).
//
// style is how each likes to play when the computer plays them, from 0 to 1: coming to the net, going after your backhand,
// going for the lines, and drop shots. deep is how far behind the baseline they wait: below 0 is inside it.
// heavy, slice and wall are shots of their own: a high bounce, a low one, and everything close to the baseline.
//
// look is what tells them apart on court. band, cap and visor are the colors of what they wear. tail and curls are long hair in the
// hair's color, and cut is how short hair falls. beard is its thickness (0 to 1), skin below 1 is darker, and build is width
// and height. eyes are their color. one_hand plays the backhand with one hand. cheer is what they do after winning (CHEERS in src/match/celebrate.js).
// fore and back are how they finish a stroke, and save is how they get to a ball they can hardly reach (src/figure/poses.js).
export const ROSTER = [
  {
    name: 'FEDERER', stability: 9, outfit: '#f4f4f4', racket: '#c8102e', shorts: NAVY,
    sets: { hard: [10, 8, 9, 8, 10, 9, 7, 7], clay: [9, 7, 8, 8, 8, 8, 8, 7], grass: [10, 9, 10, 8, 10, 10, 7, 7] }, ratings: { hard: 9, clay: 7, grass: 10 },
    trait: { text: 'Hits harder from inside the court', speed: when((s) => s.inside, 1.12) },
    style: { net: 0.9, backhand: 0.5, risk: 0.6, drop: 0.7, deep: -0.5, slice: 0.6 },
    look: { one_hand: true, hair: DARK_HAIR, band: '#ffffff', cut: 'swept', beard: 0.1, cheer: 'fist', save: 'slide' },
  },
  {
    name: 'NADAL', stability: 9, left: true, outfit: '#c6f01e', racket: '#ffd100', shorts: WHITE,
    sets: { hard: [9, 8, 7, 9, 8, 8, 9, 10], clay: [10, 9, 7, 10, 8, 9, 10, 10], grass: [9, 8, 8, 8, 9, 8, 8, 9] }, ratings: { hard: 8, clay: 10, grass: 8 },
    trait: { text: 'Left-handed' },
    style: { net: 0.3, backhand: 1, risk: 0.2, drop: 0.5, deep: 1, heavy: 1 },
    look: { hair: DARK_HAIR, band: '#ff7a1a', cut: 'messy', beard: 0.14, skin: 0.9, build: [1.08, 1], cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
  },
  {
    name: 'DJOKOVIC', stability: 9, outfit: '#15235a', racket: '#e8e8e8', shorts: WHITE,
    sets: { hard: [9, 10, 9, 9, 7, 10, 8, 10], clay: [9, 10, 7, 9, 7, 9, 8, 10], grass: [9, 10, 9, 9, 8, 10, 6, 8] }, ratings: { hard: 10, clay: 9, grass: 9 },
    trait: { text: 'Faster, more exact returns of serve', speed: when(returning, 1.1), spread: when(returning, 0.85) },
    style: { net: 0.3, backhand: 0.6, risk: 0.3, drop: 0.8, deep: 0, wall: 0.6 },
    look: { hair: BLACK_HAIR, cut: 'quiff', beard: 0.16, build: [0.96, 1.02], cheer: 'bow', save: 'slide' },
  },
  {
    name: 'MURRAY', stability: 6, outfit: '#5a6472', racket: '#101010', shorts: WHITE,
    sets: { hard: [7, 9, 8, 9, 7, 8, 6, 9], clay: [7, 8, 6, 8, 7, 7, 7, 9], grass: [8, 9, 8, 9, 8, 9, 6, 9] }, ratings: { hard: 8, clay: 7, grass: 9 },
    trait: { text: 'Runs faster when behind in games', run: when((s) => s.behind_in_games, 1.12) },
    style: { net: 0.3, backhand: 0.4, risk: 0.1, drop: 1, deep: 0.5, slice: 0.5 },
    look: { hair: BROWN_HAIR, beard: 0.5, eyes: '#4a7fb0', cap: '#ffffff', build: [1, 1.03], cheer: 'fist', save: 'dive' },
  },
  {
    name: 'WAWRINKA', stability: 4, outfit: '#7b1e3a', racket: '#f0c808', shorts: WHITE,
    sets: { hard: [9, 10, 8, 6, 6, 6, 7, 7], clay: [9, 10, 8, 7, 6, 7, 8, 8], grass: [8, 8, 8, 5, 5, 5, 5, 7] }, ratings: { hard: 8, clay: 9, grass: 6 },
    trait: { text: 'Backhand as strong as a forehand', speed: (s) => (s.back ? s.as_forehand : 1) },
    style: { net: 0.2, backhand: 0.5, risk: 0.9, drop: 0.2, deep: 0.6, heavy: 0.3 },
    look: { one_hand: true, hair: BROWN_HAIR, cut: 'messy', beard: 0.42, build: [1.1, 0.98], cheer: 'point', fore: 'fore_jump', save: 'dive' },
  },
  {
    name: 'MEDVEDEV', stability: 5, outfit: '#b9bec7', racket: '#c8102e', shorts: NAVY,
    sets: { hard: [8, 10, 9, 8, 5, 9, 4, 9], clay: [6, 8, 7, 7, 4, 7, 5, 9], grass: [7, 9, 9, 7, 5, 8, 3, 8] }, ratings: { hard: 9, clay: 6, grass: 7 },
    trait: { text: 'More exact from behind the baseline', spread: when((s) => s.behind_baseline, 0.85) },
    style: { net: 0, backhand: 0.4, risk: 0, drop: 0.1, deep: 1, wall: 1 },
    look: { hair: '#7a5430', cut: 'receding', beard: 0.38, eyes: '#5a86a8', build: [0.97, 1.08], cheer: 'still', fore: 'fore_wide', save: 'dive' },
  },
  {
    name: 'ALCARAZ', stability: 7, outfit: '#e3172a', racket: '#ffd100', shorts: WHITE,
    sets: { hard: [10, 8, 8, 10, 8, 7, 8, 8], clay: [10, 8, 7, 10, 8, 8, 9, 9], grass: [10, 8, 9, 10, 9, 8, 8, 8] }, ratings: { hard: 8, clay: 9, grass: 9 },
    trait: { text: 'Harder volleys and smashes', speed: when((s) => s.volley || s.smash, 1.12) },
    style: { net: 0.8, backhand: 0.5, risk: 0.8, drop: 1, deep: 0.1, heavy: 0.4 },
    look: { hair: BLACK_HAIR, cut: 'messy', band: '#ffd100', beard: 0.1, skin: 0.92, build: [1.06, 1], cheer: 'point', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'SINNER', stability: 8, outfit: '#f0c808', racket: '#101010', shorts: WHITE,
    sets: { hard: [10, 10, 9, 8, 6, 9, 7, 8], clay: [9, 9, 7, 8, 6, 8, 8, 7], grass: [9, 9, 9, 7, 6, 9, 6, 7] }, ratings: { hard: 10, clay: 8, grass: 8 },
    trait: { text: 'Hits harder late in a rally', speed: when((s) => s.shot >= 5, 1.12) },
    style: { net: 0.2, backhand: 0.6, risk: 0.6, drop: 0.3, deep: -0.1 },
    look: { hair: RED_HAIR, eyes: '#5c8a4a', cap: '#ffffff', build: [0.93, 1.06], cheer: 'fist', back: 'back2_jump', save: 'slide' },
  },
  {
    name: 'SERENA', stability: 7, outfit: '#141414', racket: '#e6007e',
    sets: { hard: [10, 9, 10, 7, 7, 8, 6, 7], clay: [9, 8, 9, 6, 6, 7, 7, 7], grass: [10, 9, 10, 7, 8, 8, 5, 7] }, ratings: { hard: 10, clay: 8, grass: 10 },
    trait: { text: 'Serves harder on big points', speed: when((s) => s.serve && s.big_point, 1.12) },
    style: { net: 0.4, backhand: 0.6, risk: 0.8, drop: 0.1, deep: -0.3 },
    look: { hair: BLACK_HAIR, curls: true, band: '#e6007e', skin: 0.62, build: [1.1, 1], cheer: 'spin', fore: 'fore_jump', save: 'dive' },
  },
  {
    name: 'VENUS', stability: 6, outfit: '#7d3cb5', racket: '#e8e8e8',
    sets: { hard: [8, 8, 9, 8, 8, 6, 5, 7], clay: [7, 7, 7, 7, 7, 5, 6, 7], grass: [9, 9, 10, 8, 10, 7, 4, 7] }, ratings: { hard: 8, clay: 6, grass: 10 },
    trait: { text: 'Longer reach', reach: 8 },
    style: { net: 0.8, backhand: 0.3, risk: 0.7, drop: 0.1, deep: -0.2 },
    look: { hair: BLACK_HAIR, tail: true, visor: '#ffffff', skin: 0.62, build: [0.94, 1.09], cheer: 'spin', fore: 'fore_wide', save: 'dive' },
  },
  {
    name: 'HENIN', stability: 8, outfit: '#bfe4ff', racket: '#15235a',
    sets: { hard: [8, 10, 6, 8, 9, 8, 7, 7], clay: [9, 10, 6, 9, 9, 9, 9, 8], grass: [7, 9, 7, 8, 9, 7, 6, 7] }, ratings: { hard: 8, clay: 10, grass: 7 },
    trait: { text: 'Low, sliced backhand', bounce: when((s) => s.back, 0.85) },
    style: { net: 0.8, backhand: 0.5, risk: 0.5, drop: 0.8, deep: 0, slice: 1 },
    look: { one_hand: true, hair: BLOND_HAIR, eyes: '#4a86c0', tail: true, cap: '#ffffff', build: [0.94, 0.94], cheer: 'fist', save: 'slide' },
  },
  {
    name: 'SHARAPOVA', stability: 8, outfit: '#ffc2dc', racket: '#101010',
    sets: { hard: [9, 9, 8, 6, 5, 7, 4, 8], clay: [9, 9, 7, 6, 5, 8, 6, 9], grass: [9, 9, 8, 5, 5, 7, 3, 8] }, ratings: { hard: 8, clay: 9, grass: 8 },
    trait: { text: 'Calm and exact on break points', spread: when(break_point, 0.85), calm: true },
    style: { net: 0, backhand: 0.6, risk: 0.9, drop: 0.1, deep: -0.4 },
    look: { hair: BLOND_HAIR, eyes: '#4f9a6a', tail: true, visor: '#ffffff', build: [0.95, 1.08], cheer: 'bow', fore: 'fore_lasso', save: 'dive' },
  },
  {
    name: 'OSAKA', stability: 4, outfit: '#e6007e', racket: '#101010',
    sets: { hard: [10, 9, 10, 8, 4, 7, 5, 7], clay: [8, 7, 7, 5, 3, 5, 5, 6], grass: [8, 7, 9, 5, 4, 5, 3, 5] }, ratings: { hard: 10, clay: 5, grass: 5 },
    trait: { text: 'Harder first serve', speed: when((s) => s.serve && s.first_serve, 1.12) },
    style: { net: 0, backhand: 0.5, risk: 0.8, drop: 0, deep: -0.3 },
    look: { hair: '#8a5a2c', curls: true, visor: '#141414', skin: 0.72, cheer: 'bow', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'SWIATEK', stability: 8, outfit: '#d3b8ff', racket: '#c8102e',
    sets: { hard: [9, 8, 7, 9, 6, 8, 9, 9], clay: [10, 9, 6, 10, 6, 9, 10, 10], grass: [9, 8, 7, 8, 6, 7, 7, 8] }, ratings: { hard: 8, clay: 10, grass: 7 },
    trait: { text: 'Forehand kicks up high', bounce: when((s) => s.fore, 1.15) },
    style: { net: 0.1, backhand: 0.9, risk: 0.4, drop: 0.3, deep: 0.3, heavy: 0.8 },
    look: { hair: BROWN_HAIR, tail: true, cap: '#f7f7f4', build: [0.97, 1.02], cheer: 'jump', fore: 'fore_jump', save: 'slide' },
  },
  {
    name: 'SABALENKA', stability: 5, outfit: '#ff6f61', racket: '#101010',
    sets: { hard: [10, 10, 10, 7, 6, 6, 7, 7], clay: [9, 8, 8, 6, 6, 5, 8, 7], grass: [10, 9, 10, 5, 6, 5, 5, 7] }, ratings: { hard: 10, clay: 8, grass: 8 },
    trait: { text: 'Biggest groundstrokes, less exact', speed: when(groundstroke, 1.15), spread: when(groundstroke, 1.15) },
    style: { net: 0.3, backhand: 0.5, risk: 1, drop: 0.5, deep: -0.2 },
    look: { hair: BLOND_HAIR, eyes: '#4a86c0', tail: true, band: '#101010', build: [1.05, 1.05], cheer: 'dance', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'GAUFF', stability: 6, outfit: '#5cf2c4', racket: '#7d3cb5',
    sets: { hard: [6, 9, 9, 8, 7, 7, 6, 9], clay: [7, 9, 7, 8, 7, 6, 7, 9], grass: [5, 8, 8, 9, 6, 6, 4, 8] }, ratings: { hard: 9, clay: 9, grass: 6 },
    trait: { text: 'Runs faster', run: () => 1.1 },
    style: { net: 0.4, backhand: 0.7, risk: 0.2, drop: 0.3, deep: 0.7, wall: 0.5 },
    look: { hair: BLACK_HAIR, tail: true, band: '#ffffff', skin: 0.66, cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
  },
];
export const player_named = (name) => ROSTER.find((player) => player.name === name);

// What to try against a player, for the VS card. It is worked out from the numbers the computer plays them with.
export function tip_against({ style, skills: [forehand, backhand, , , , , , stamina] }) {
  if (style.net >= 0.8) return 'Comes to the net: pass them down the sides';
  if (style.deep >= 0.6) return 'Waits far back: hit short, with the down arrow';
  if (forehand - backhand >= 2) return 'The backhand is weaker: hit to it';
  if (stamina <= 6) return 'Tires early: keep the rally going';
  if (style.risk >= 0.8) return 'Goes for the lines: keep the ball in and wait for a miss';
  return 'Learns where you like to hit: mix your shots';
}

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
export function draw_form({ sets, stability }, { surface }, random) {
  const skills = [...sets[surface]];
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
