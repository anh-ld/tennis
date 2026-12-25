import { STYLES } from './styles.js';

const WHITE = '#f7f7f4', NAVY = '#1b2a4a';

const when = (test, factor) => (s) => (test(s) ? factor : 1);
const returning = (s) => s.returning;
const groundstroke = (s) => s.ground;
const break_point = (s) => s.break_point;

// sets are the skills on each surface, from 1 to 10: forehand, backhand, serve, speed, net, control, spin, stamina.
// stability, 1 to 10, is how rarely their form strays. ratings only sum the sets up for the player select.
// The men have shorts, the women play in a dress, or in a top with a skirt of another color. left is a left-hander.
//
// A trait may have speed, spread, bounce and run, each a factor for the situation src/match/rules.js describes, a reach in
// court units, and calm (no nerves on break points).
//
// style is how the computer plays them.
//
// look is what tells them apart, after photographs of them. band, cap and visor are the colors of what they wear. cut is how their hair falls and face
// what their face is like, both in the terms of src/figure/heads.js. tail is hair tied back, braid if it is plaited, and frizz a tail of curls with ends of
// another color. beard is its thickness (0 to 1), skin below 1 is darker, and build is width and height.
// eyes are their color. top is a man's shirt ('polo', 'crew' or 'tank'), print where it has its second color, long its shorts, and sleeves a woman's.
// one_hand plays the backhand with one hand. cheer is what they do after winning a game (CHEERS in src/figure/poses.js).
// fore and back are how they finish a stroke, and save is how they get to a ball they can hardly reach (src/figure/poses.js).
export const ROSTER = [
  {
    name: 'FEDERER', stability: 9, outfit: '#f4f4f4', racket: '#c8102e', shorts: NAVY,
    sets: { hard: [10, 8, 9, 8, 10, 9, 7, 7], clay: [9, 7, 8, 8, 8, 8, 8, 7], grass: [10, 9, 10, 8, 10, 10, 7, 7] }, ratings: { hard: 9, clay: 7, grass: 10 },
    trait: { text: 'Hits harder from inside the court', speed: when((s) => s.inside, 1.12) },
    style: STYLES.FEDERER,
    look: { one_hand: true, hair: '#4a3020', eyes: '#5a3f28', band: '#ffffff', cut: { front: 7.4, recede: 0.6, top: 3.2, side: 2.3, comb: 0.8, curl: 0.45, burn: -4.4, nape: -11 }, beard: 0.1, top: 'polo', print: 'plain', face: { skull: [1, 1.03, 1], jaw: 1.04, chin: 1.12, hollow: 0.5, ridge: 1.5, eye: [1.9, 0.85], gap: 4.3, tilt: 0, brow: [1.55, 1.9, 0, 0.5], nose: [1.5, 1.08, 1.2], mouth: [3.1, 0.8] }, cheer: 'fist', save: 'slide' },
  },
  {
    name: 'NADAL', stability: 9, left: true, outfit: '#c6f01e', racket: '#ffd100', shorts: WHITE,
    sets: { hard: [9, 8, 7, 9, 8, 8, 9, 10], clay: [10, 9, 7, 10, 8, 9, 10, 10], grass: [9, 8, 8, 8, 9, 8, 8, 9] }, ratings: { hard: 8, clay: 10, grass: 8 },
    trait: { text: 'Left-handed' },
    style: STYLES.NADAL,
    look: { hair: '#4a3322', eyes: '#4a2f1c', band: '#ff7a1a', cut: { front: 7.6, recede: 1.4, top: 1.9, side: 1.9, comb: 0.7, curl: 0.3, burn: -4, nape: -11 }, beard: 0.16, skin: 0.88, build: [1.08, 1], top: 'tank', print: 'plain', long: true, face: { skull: [0.92, 1.05, 1], cheek: 1.02, jaw: 1.06, chin: 1.2, hollow: 1.1, ridge: 1.4, eye: [1.85, 0.85], gap: 4.3, tilt: -0.15, brow: [1.35, 2, 0.6, 0.6], nose: [1.15, 1.08, 1.05], mouth: [3.8, 0.75] }, cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
  },
  {
    name: 'DJOKOVIC', stability: 9, outfit: '#15235a', racket: '#e8e8e8', shorts: WHITE,
    sets: { hard: [9, 10, 9, 9, 7, 10, 8, 10], clay: [9, 10, 7, 9, 7, 9, 8, 10], grass: [9, 10, 9, 9, 8, 10, 6, 8] }, ratings: { hard: 10, clay: 9, grass: 9 },
    trait: { text: 'Faster, more exact returns of serve', speed: when(returning, 1.1), spread: when(returning, 0.85) },
    style: STYLES.DJOKOVIC,
    look: { hair: '#17110e', eyes: '#6b6a3c', cut: { front: 7, recede: 0.5, top: 3, side: 0.9, comb: 0.35, lift: 0.5 }, beard: 0.62, skin: 0.95, build: [0.96, 1.02], top: 'polo', print: 'chest', face: { skull: [0.98, 1.04, 1], jaw: 0.95, chin: 0.9, point: 1.4, hollow: 0.9, eye: [1.9, 0.8], gap: 4, tilt: 0.25, brow: [1.2, 2.1, 0.7, 0.8], nose: [1.05, 1.16, 1.25], mouth: [3.3, 0.7] }, cheer: 'bow', save: 'slide' },
  },
  {
    name: 'MURRAY', stability: 6, outfit: '#5a6472', racket: '#101010', shorts: WHITE,
    sets: { hard: [7, 9, 8, 9, 7, 8, 6, 9], clay: [7, 8, 6, 8, 7, 7, 7, 9], grass: [8, 9, 8, 9, 8, 9, 6, 9] }, ratings: { hard: 8, clay: 7, grass: 9 },
    trait: { text: 'Runs faster when behind in games', run: when((s) => s.behind_in_games, 1.12) },
    style: STYLES.MURRAY,
    look: { hair: '#4b2c1c', eyes: '#5f7a78', cut: { front: 8.2, recede: 1.6, top: 3.4, side: 1.3, curl: 0.95, comb: 0.1, lift: 0.8 }, beard: 0.2, skin: 1.04, build: [1, 1.03], top: 'crew', print: 'block', face: { skull: [0.93, 1.06, 1.02], jaw: 0.96, chin: 0.95, point: 1.5, hollow: 1, ridge: 1.3, eye: [1.9, 0.85], gap: 4.1, tilt: -0.15, brow: [1.15, 1.9, 0.1, 0.4], nose: [1, 1.2, 1.15], mouth: [3, 0.5] }, cheer: 'fist', save: 'dive' },
  },
  {
    name: 'WAWRINKA', stability: 4, outfit: '#7b1e3a', racket: '#f0c808', shorts: WHITE,
    sets: { hard: [9, 10, 8, 6, 6, 6, 7, 7], clay: [9, 10, 8, 7, 6, 7, 8, 8], grass: [8, 8, 8, 5, 5, 5, 5, 7] }, ratings: { hard: 8, clay: 9, grass: 6 },
    trait: { text: 'Backhand as strong as a forehand', speed: (s) => (s.back ? s.as_forehand : 1) },
    style: STYLES.WAWRINKA,
    look: { one_hand: true, hair: '#8a5c36', eyes: '#6f5a3a', cut: { front: 8, recede: 1.2, top: 2.6, side: 1.1, lift: 3, sweep: 1.2, comb: 0.6, curl: 0.25 }, beard: 0.6, build: [1.1, 0.98], top: 'crew', print: 'yoke', face: { skull: [0.98, 1, 1.02], jaw: 1.07, chin: 1.2, hollow: 0.2, eye: [1.95, 0.95], gap: 4.7, tilt: -0.25, brow: [1.05, 2.3, 0, 0.5], nose: [1.45, 1, 1.05], mouth: [2.8, 0.85] }, cheer: 'point', fore: 'fore_jump', save: 'dive' },
  },
  {
    name: 'MEDVEDEV', stability: 5, outfit: '#b9bec7', racket: '#c8102e', shorts: NAVY,
    sets: { hard: [8, 10, 9, 8, 5, 9, 4, 9], clay: [6, 8, 7, 7, 4, 7, 5, 9], grass: [7, 9, 9, 7, 5, 8, 3, 8] }, ratings: { hard: 9, clay: 6, grass: 7 },
    trait: { text: 'More exact from behind the baseline', spread: when((s) => s.behind_baseline, 0.85) },
    style: STYLES.MEDVEDEV,
    look: { hair: '#8a6238', eyes: '#6d7f86', cut: { front: 9.4, recede: 1.5, top: 2, side: 1.1, curl: 0.6, comb: 0.15 }, beard: 0.32, build: [0.97, 1.08], top: 'polo', print: 'yoke', face: { skull: [0.92, 1.05, 1.02], jaw: 0.95, chin: 0.9, point: 1.2, hollow: 1.2, ridge: 1.4, eye: [1.8, 0.8], gap: 4, tilt: -0.2, brow: [0.95, 1.9, -0.1, 0.3], nose: [1, 1.28, 1.3], mouth: [2.7, 0.6] }, cheer: 'still', fore: 'fore_wide', save: 'dive' },
  },
  {
    name: 'ALCARAZ', stability: 7, outfit: '#e3172a', racket: '#ffd100', shorts: WHITE,
    sets: { hard: [10, 8, 8, 10, 8, 7, 8, 8], clay: [10, 8, 7, 10, 8, 8, 9, 9], grass: [10, 8, 9, 10, 9, 8, 8, 8] }, ratings: { hard: 8, clay: 9, grass: 9 },
    trait: { text: 'Harder volleys and smashes', speed: when((s) => s.volley || s.smash, 1.12) },
    style: STYLES.ALCARAZ,
    look: { hair: '#1a1210', eyes: '#4a2c1a', cut: { front: 5.6, recede: -0.6, top: 3.2, side: 0.6, lift: 0.8, comb: 0.45, burn: -2 }, beard: 0.14, skin: 0.95, build: [1.06, 1], top: 'tank', print: 'block', face: { skull: [0.96, 1.02, 1], jaw: 1.06, chin: 1.05, hollow: 0.3, ridge: 1.1, eye: [2.05, 1], gap: 4.4, tilt: 0.05, brow: [1.75, 2.1, 0, 0.4], nose: [1.45, 1.05, 1.1], mouth: [3.6, 1.1] }, cheer: 'point', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'SINNER', stability: 8, outfit: '#f0c808', racket: '#101010', shorts: WHITE,
    sets: { hard: [10, 10, 9, 8, 6, 9, 7, 8], clay: [9, 9, 7, 8, 6, 8, 8, 7], grass: [9, 9, 9, 7, 6, 9, 6, 7] }, ratings: { hard: 10, clay: 8, grass: 8 },
    trait: { text: 'Hits harder late in a rally', speed: when((s) => s.shot >= 5, 1.12) },
    style: STYLES.SINNER,
    look: { hair: '#c8692e', eyes: '#5f7a4a', cap: '#ffffff', cut: { side: 2.5, curl: 1, comb: 0.2, burn: -4.4, nape: -10.5 }, skin: 1.03, build: [0.93, 1.06], top: 'crew', print: 'plain', face: { skull: [0.97, 1.02, 1], cheek: 1.02, jaw: 0.92, chin: 0.8, hollow: 1.3, bones: 1.4, eye: [1.9, 0.9], gap: 4.1, tilt: 0.1, brow: [0.85, 2.1, 0, 0.4], nose: [1, 1.18, 1.1], mouth: [2.9, 0.75], freckles: true }, cheer: 'fist', back: 'back2_jump', save: 'slide' },
  },
  {
    name: 'SERENA', stability: 7, outfit: '#141414', racket: '#e6007e',
    sets: { hard: [10, 9, 10, 7, 7, 8, 6, 7], clay: [9, 8, 9, 6, 6, 7, 7, 7], grass: [10, 9, 10, 7, 8, 8, 5, 7] }, ratings: { hard: 10, clay: 8, grass: 10 },
    trait: { text: 'Serves harder on big points', speed: when((s) => s.serve && s.big_point, 1.12) },
    style: STYLES.SERENA,
    look: { hair: '#2a1a12', ends: '#c98a3e', frizz: true, band: '#e6007e', cut: { top: 0.9, side: 0.7, comb: 0.3 }, skin: 0.66, build: [1.1, 1], print: 'plain', face: { skull: [0.95, 1, 1], cheek: 1.05, jaw: 0.98, chin: 0.96, point: 0.5, bones: 1.6, hollow: 0, eye: [2.35, 1.15], gap: 4.5, tilt: 0.55, brow: [0.85, 3, 0.7, 1.5], nose: [1.6, 0.98, 0.95], mouth: [3.5, 1.6], smile: 1.1, lash: 1.3, tint: [0.92, 0.42, 0.55] }, cheer: 'spin', fore: 'fore_jump', save: 'dive' },
  },
  {
    name: 'VENUS', stability: 6, outfit: '#7d3cb5', racket: '#e8e8e8',
    sets: { hard: [8, 8, 9, 8, 8, 6, 5, 7], clay: [7, 7, 7, 7, 7, 5, 6, 7], grass: [9, 9, 10, 8, 10, 7, 4, 7] }, ratings: { hard: 8, clay: 6, grass: 10 },
    trait: { text: 'Longer reach', reach: 8 },
    style: STYLES.VENUS,
    look: { hair: '#1d1310', cut: { front: 8, recede: 0.4, top: 5.4, side: 5, curl: 1.15, comb: 0, nape: -10.5, burn: -5 }, skin: 0.62, build: [0.94, 1.09], print: 'double', face: { skull: [0.86, 1.1, 1], temple: 1, cheek: 0.98, jaw: 0.94, chin: 0.92, point: 1, bones: 1.6, hollow: 0.6, eye: [1.95, 0.85], gap: 4.2, tilt: 0.1, brow: [0.55, 2.4, 0.2, 0.5], nose: [1.5, 1.2, 1.05], mouth: [3.7, 1.25], smile: 1.3, lash: 0.4, tint: [0.88, 0.6, 0.62] }, cheer: 'spin', fore: 'fore_wide', save: 'dive' },
  },
  {
    name: 'HENIN', stability: 8, outfit: '#bfe4ff', racket: '#15235a', skirt: '#15235a',
    sets: { hard: [8, 10, 6, 8, 9, 8, 7, 7], clay: [9, 10, 6, 9, 9, 9, 9, 8], grass: [7, 9, 7, 8, 9, 7, 6, 7] }, ratings: { hard: 8, clay: 10, grass: 7 },
    trait: { text: 'Low, sliced backhand', bounce: when((s) => s.back, 0.85) },
    style: STYLES.HENIN,
    look: { one_hand: true, hair: '#a87c45', eyes: '#6a7f8a', tail: true, cap: '#ffffff', skin: 1.03, build: [0.94, 0.94], print: 'plain', sleeves: true, face: { skull: [0.86, 0.95, 0.97], cheek: 0.96, jaw: 0.86, chin: 0.72, point: 1.2, hollow: 0.9, eye: [1.85, 0.9], gap: 3.95, tilt: 0.15, brow: [0.55, 2.2, 0.2, 0.5], nose: [0.8, 1.12, 1.15], mouth: [2.4, 0.75], smile: 0.8, lash: 0.2, tint: [0.92, 0.7, 0.68] }, cheer: 'fist', save: 'slide' },
  },
  {
    name: 'SHARAPOVA', stability: 8, outfit: '#ffc2dc', racket: '#101010',
    sets: { hard: [9, 9, 8, 6, 5, 7, 4, 8], clay: [9, 9, 7, 6, 5, 8, 6, 9], grass: [9, 9, 8, 5, 5, 7, 3, 8] }, ratings: { hard: 8, clay: 9, grass: 8 },
    trait: { text: 'Calm and exact on break points', spread: when(break_point, 0.85), calm: true },
    style: STYLES.SHARAPOVA,
    look: { hair: '#e0b765', eyes: '#6f8f5e', tail: true, visor: '#ffffff', skin: 1.03, build: [0.95, 1.08], print: 'yoke', face: { skull: [0.9, 1.1, 1], cheek: 1.04, jaw: 0.96, chin: 0.9, point: 0.9, bones: 1.9, hollow: 0.8, eye: [2.3, 1], gap: 4.3, tilt: 0.6, brow: [0.7, 2.6, 0.5, 0.8], nose: [0.9, 1.15, 1], mouth: [2.9, 1.6], smile: 0.9, lash: 1.2, tint: [0.9, 0.44, 0.5] }, cheer: 'bow', fore: 'fore_lasso', save: 'dive' },
  },
  {
    name: 'OSAKA', stability: 4, outfit: '#e6007e', racket: '#101010', skirt: '#141414',
    sets: { hard: [10, 9, 10, 8, 4, 7, 5, 7], clay: [8, 7, 7, 5, 3, 5, 5, 6], grass: [8, 7, 9, 5, 4, 5, 3, 5] }, ratings: { hard: 10, clay: 5, grass: 5 },
    trait: { text: 'Harder first serve', speed: when((s) => s.serve && s.first_serve, 1.12) },
    style: STYLES.OSAKA,
    look: { hair: '#3a2416', ends: '#c08a4a', frizz: true, visor: '#1b2a4a', cut: { top: 1, side: 0.9, curl: 0.3 }, eyes: '#3a2418', skin: 0.76, print: 'plain', sleeves: true, face: { skull: [0.96, 0.95, 1], cheek: 1.06, jaw: 1, chin: 0.94, point: 0.3, bones: 0.8, hollow: 0, eye: [2.2, 1.1], gap: 4.8, tilt: 0.3, brow: [0.8, 2.8, 0, 0.6], nose: [1.45, 0.88, 0.8], mouth: [2.8, 1.8], smile: 0.8, lash: 0.7, tint: [0.86, 0.6, 0.62], mole: [3.4, 6.9] }, cheer: 'bow', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'SWIATEK', stability: 8, outfit: '#d3b8ff', racket: '#c8102e', skirt: '#3f2f7a',
    sets: { hard: [9, 8, 7, 9, 6, 8, 9, 9], clay: [10, 9, 6, 10, 6, 9, 10, 10], grass: [9, 8, 7, 8, 6, 7, 7, 8] }, ratings: { hard: 8, clay: 10, grass: 7 },
    trait: { text: 'Forehand kicks up high', bounce: when((s) => s.fore, 1.15) },
    style: STYLES.SWIATEK,
    look: { hair: '#5a3a26', eyes: '#5a4a38', tail: true, cap: '#d8232f', skin: 1.05, build: [0.97, 1.02], print: 'yoke', sleeves: true, face: { skull: [0.9, 1.02, 1], cheek: 1, jaw: 0.97, chin: 0.98, point: 1, bones: 0.4, eye: [2, 1.2], gap: 4.4, tilt: -0.1, brow: [0.85, 2.4, 0, 0.35], nose: [1.15, 1.08, 1.15], mouth: [3.2, 0.95], smile: 1.1, lash: 0.35, tint: [0.92, 0.66, 0.64] }, cheer: 'jump', fore: 'fore_jump', save: 'slide' },
  },
  {
    name: 'SABALENKA', stability: 5, outfit: '#ff6f61', racket: '#101010', skirt: '#1b1b22',
    sets: { hard: [10, 10, 10, 7, 6, 6, 7, 7], clay: [9, 8, 8, 6, 6, 5, 8, 7], grass: [10, 9, 10, 5, 6, 5, 5, 7] }, ratings: { hard: 10, clay: 8, grass: 8 },
    trait: { text: 'Biggest groundstrokes, less exact', speed: when(groundstroke, 1.15), spread: when(groundstroke, 1.15) },
    style: STYLES.SABALENKA,
    look: { hair: '#c39a5c', eyes: '#6d8c8a', cut: { top: 0.9, side: 0.7, comb: 0.25 }, tail: true, braid: true, skin: 0.96, build: [1.05, 1.05], print: 'plain', face: { skull: [0.93, 1.05, 1], cheek: 1.06, jaw: 1.06, chin: 1, point: 1.3, bones: 1.9, hollow: 0.9, ridge: 0.8, eye: [2.15, 0.85], gap: 4.6, tilt: 0.6, brow: [1, 2.1, 0.7, 0.3], nose: [1.05, 1.1, 1.1], mouth: [3.9, 1.1], smile: 0.9, lash: 0.9, tint: [0.88, 0.52, 0.55] }, cheer: 'roar', fore: 'fore_jump', back: 'back2_jump', save: 'dive' },
  },
  {
    name: 'GAUFF', stability: 6, outfit: '#5cf2c4', racket: '#7d3cb5', skirt: '#4b2a86',
    sets: { hard: [6, 9, 9, 8, 7, 7, 6, 9], clay: [7, 9, 7, 8, 7, 6, 7, 9], grass: [5, 8, 8, 9, 6, 6, 4, 8] }, ratings: { hard: 9, clay: 9, grass: 6 },
    trait: { text: 'Runs faster', run: () => 1.1 },
    style: STYLES.GAUFF,
    look: { hair: '#17100e', eyes: '#3a2214', band: '#ffffff', tail: true, braid: true, skin: 0.58, print: 'plain', face: { skull: [0.88, 1.03, 1], jaw: 0.93, chin: 0.9, bones: 1, eye: [2.25, 1.35], gap: 4.5, tilt: 0.2, brow: [0.95, 3.1, 0, 0.9], nose: [1.3, 0.95, 0.9], mouth: [3.5, 1.5], smile: 1.5, lash: 0.8, tint: [0.98, 0.62, 0.66] }, cheer: 'jump', fore: 'fore_lasso', save: 'slide' },
  },
];
export const player_named = (name) => ROSTER.find((player) => player.name === name);

const OFTEN = 55; // percent of first serves to one place: enough to wait for it

// What to try against a player, for the VS card. It is worked out from the numbers the computer plays them with.
export function tip_against({ style, skills: [forehand, backhand, , , , , , stamina] }) {
  if (style.drop >= 2.5) return 'Loves drop shots: be ready to run in';
  for (const [i, side] of ['right', 'left'].entries()) {
    const [wide, body, middle] = style.first[i];
    if (body >= 35) return 'Often serves at your body: step aside early';
    const goes = wide >= OFTEN ? 'wide' : middle >= OFTEN ? 'down the middle' : null;
    if (goes) return `When you return on the ${side}, expect the serve ${goes}`;
  }
  if (`${style.plans[0]}` === 'slice,line') return 'Slices slowly, then hits hard down the line: be ready';
  if (style.net >= 15) return 'Comes to the net: pass them down the sides';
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
