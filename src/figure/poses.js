// How the players stand and move, as joints for src/figure/hero.js, in the player's own frame: x grows towards the racket's side,
// y = 0 is the ground and z goes the way they face, so that one set serves both ends of the court. The frames are those of the original's
// animations, so a drawing is always in step with the match. Drawing only.
import { clamp, memo } from '../util.js';

const base = {
  hip: [0, -43], chest: [0, -66], // the middle of the hips and of the shoulders
  fr: [6.4, -6.2], fl: [-9.4, -6.2], // the ankles, on the racket's side and on the other
  r: [24, -62, 9], l: [-13, -46, 2], turn: 0.16, // the racket hand, the free hand, and how far the racket is turned from upright
  tip: 0.18, // how far the racket leans ahead
  open: 0, // how far the strings look up
  faces: 0.3, // and to the racket's side
  twist: 0, // how far the shoulders are turned to the racket's side
  dip: 0, // how far the shoulder of the racket hangs below the other one
  head: 0, // how far the head leans
  chin: 0.12, // how far the face is lifted
  nod: 0, // how far the head hangs
};
const STAND = { ...base, akimbo: true, twist: -0.12 };
const READY = { ...base, hip: [0, -38.5, -3], chest: [0, -59.5, 7], fr: [19, -6.2, 3], fl: [-19, -6.2, -3], r: [5, -44, 20], l: [-3, -47, 26], turn: -0.95, tip: 0.95 };

// [frame, pose] in order. In a stroke the hips (stance) turn first, then the shoulders (twist) and the arm. The strokes meet the ball at frame 3. back is a backhand with one hand, and back2 with both.
const LAND = { hip: [0, -36, -1], chest: [0, -57, 6], fr: [18, -6.2, 2], fl: [-17, -6.2, -1] };
const STROKES = {
  fore: [
    [1, { hip: [4, -36], chest: [6, -57, -1], fr: [17, -6.2, -7], fl: [-9, -8, 9], r: [22, -52, -17], l: [9, -62, 19], turn: 1.95, tip: -0.75, twist: 1.45, stance: 0.55, head: -0.06, dip: 0.3 }],
    [3, { hip: [1, -42], chest: [1, -65, 5], fr: [13, -10, -8], fl: [-11, -6.2, 6], r: [33, -56, 17], l: [-22, -61, 13], turn: 1.35, tip: 0.4, twist: 0.15, stance: -0.35, head: 0.05, dip: 0.12 }],
    [4.5, { hip: [-1, -46], chest: [-2, -69, 6], fr: [12, -14, -12], fl: [-10, -10, 5], r: [12, -76, 26], l: [-24, -61, 6], turn: 0.4, tip: 0.6, twist: -0.5, stance: -0.8, dip: -0.12 }],
    [7, { hip: [-2, -47], chest: [-5, -70, 5], fr: [7, -20, -17], fl: [-11, -9, 6], r: [-9, -80, 25], l: [-23, -65, 9], turn: -0.4, tip: -0.3, twist: -1, stance: -1, dip: -0.28 }],
    [10, { hip: [-2, -38], chest: [-5, -60, 5], fr: [9, -8, 10], fl: [-14, -6.2, -3], r: [-17, -70, 15], l: [-20, -76, 12], both: 1, turn: -0.65, tip: -0.35, twist: -1.15, stance: -0.85, dip: -0.2 }],
    [14, { ...LAND, r: [-6, -54, 18], l: [-12, -52, 20], both: 0.6, turn: -1.2, tip: 0.3, twist: -0.4 }],
    [18, READY],
  ],
  back: [
    [1, { hip: [-1, -34], chest: [0, -55, 1], fr: [-5, -6.2, 13], fl: [-18, -6.2, -8], r: [-24, -47, -6], l: [-22, -58, -10], turn: -2.1, tip: -0.6, twist: -1.95, stance: -1.1, head: 0.05, dip: 0.25 }],
    [3, { hip: [3, -39], chest: [5, -62, 4], fr: [-2, -6.2, 13], fl: [-16, -8, -8], r: [-18, -56, 21], l: [-19, -62, -12], turn: -1.5, tip: 0.25, twist: -1.15, stance: -0.75, head: -0.05, dip: 0.12 }],
    [4.5, { hip: [3, -43], chest: [5, -66, 4], fr: [0, -7, 12], fl: [-16, -11, -11], r: [-13, -73, 26], l: [-23, -54, -11], turn: -0.95, tip: 0.5, twist: -0.65, stance: -0.5, dip: -0.08 }],
    [6, { hip: [2, -45], chest: [4, -68, 3], fr: [3, -7.5, 11], fl: [-15, -14, -14], r: [15, -88, 25], l: [-20, -47, -7], turn: 0.05, tip: 0.2, twist: 0, stance: -0.2, chin: 0.2, dip: -0.2 }],
    [8, { hip: [1, -45], chest: [3, -68, 1], fr: [7, -7, 9], fl: [-13, -14, -14], r: [33, -90, 7], l: [-18, -45, -6], turn: 0.75, tip: -0.35, twist: 0.5, stance: 0.05, chin: 0.25, dip: -0.25 }],
    [10, { hip: [1, -42], chest: [3, -65, 1], fr: [9, -6.2, 7], fl: [-13, -9, -10], r: [32, -86, 2], l: [-17, -42, -4], turn: 1, tip: -0.5, twist: 0.65, stance: 0.1, dip: -0.2 }],
    [14, { ...LAND, r: [18, -54, 15], l: [-12, -49, 14], turn: 0.3, tip: 0.3, twist: 0.3 }],
    [18, READY],
  ],
  back2: [
    [1, { hip: [-1, -34], chest: [0, -55, 1], fr: [-5, -6.2, 13], fl: [-18, -6.2, -8], r: [-24, -46, -6], l: [-25, -52, -8], both: 1, turn: -2.1, tip: -0.6, twist: -1.95, stance: -1.05, head: 0.04, dip: -0.28 }],
    [3, { hip: [3, -39], chest: [5, -61, 4], fr: [-2, -6.2, 13], fl: [-16, -8, -8], r: [-16, -54, 20], l: [-18, -57, 18], both: 1, turn: -1.5, tip: 0.3, twist: -0.95, stance: -0.45, head: -0.05, dip: -0.12 }],
    [4.5, { hip: [3, -43], chest: [5, -65, 5], fr: [0, -8, 12], fl: [-14, -12, -11], r: [-12, -67, 26], l: [-15, -70, 24], both: 1, turn: -0.95, tip: 0.5, twist: -0.35, stance: 0.15, dip: 0.08 }],
    [6, { hip: [3, -45], chest: [4, -67, 4], fr: [4, -8, 11], fl: [-11, -16, -14], r: [12, -80, 26], l: [8, -82, 25], both: 1, turn: 0.05, tip: 0.2, twist: 0.45, stance: 0.6, dip: 0.2 }],
    [8, { hip: [2, -45], chest: [2, -68, 3], fr: [8, -7, 7], fl: [-8, -16, -12], r: [19, -84, 17], l: [15, -88, 16], both: 1, turn: 0.4, tip: -0.7, twist: 0.9, stance: 0.85, head: 0.03, dip: 0.26 }],
    [10, { hip: [2, -39], chest: [3, -61, 3], fr: [11, -6.2, 3], fl: [-11, -8, 7], r: [21, -76, 13], l: [17, -80, 11], both: 1, turn: 0.6, tip: -1, twist: 1.05, stance: 0.9, dip: 0.2 }],
    [14, { ...LAND, r: [12, -55, 17], l: [5, -57, 17], both: 0.5, turn: 0.1, tip: 0.2, twist: 0.4 }],
    [18, READY],
  ],
  smash: [
    [1, { hip: [1, -45, 3], chest: [5, -67, -4], fr: [9, -10, -6], fl: [-9, -7, 5], r: [20, -76, -16], l: [-13, -97, 9], turn: 2.7, tip: -0.7, twist: 1.1, stance: 0.6, head: 0.1, chin: 0.5, dip: 0.4 }],
    [2, { hip: [1, -50, 2], chest: [3, -73, -1], fr: [10, -13, -9], fl: [-9, -12, 2], r: [20, -92, -11], l: [-15, -88, 13], turn: 2.1, tip: -0.8, twist: 0.8, stance: 0.15, head: 0.1, chin: 0.5, dip: 0.1 }],
    [3, { hip: [0, -57, 1], chest: [-1, -80, 5], fr: [10, -21, -14], fl: [-8, -20, -3], r: [12, -108, 12], l: [-21, -62, 10], turn: 0.05, tip: 0.3, twist: 0.1, stance: -0.15, head: 0.1, chin: 0.4, dip: -0.4 }],
    [4, { hip: [0, -57, -1], chest: [-2, -80, 8], fr: [11, -24, -17], fl: [-8, -20, 2], r: [7, -100, 31], l: [-23, -54, 9], turn: -0.12, tip: 1.4, twist: -0.3, stance: -0.45, head: 0.08, chin: 0.3, dip: -0.35 }],
    [5, { hip: [-1, -54, -3], chest: [-4, -76, 10], fr: [12, -25, -19], fl: [-8, -17, 6], r: [-6, -72, 41], l: [-21, -51, 9], turn: -1.2, tip: 4, twist: -0.65, stance: -0.6, chin: 0.15, dip: -0.25 }],
    [6.5, { hip: [-2, -46, -3], chest: [-6, -66, 12], fr: [11, -25, -21], fl: [-8, -11, 8], r: [-20, -56, 28], l: [-15, -52, 7], turn: -2.05, tip: 0.5, twist: -0.95, stance: -0.7, chin: 0.1, dip: -0.1 }],
    [8, { hip: [-2, -38, -2], chest: [-7, -56, 11], fr: [9, -22, -20], fl: [-8, -6.2, 9], r: [-24, -44, 14], l: [-16, -48, 4], turn: -2.25, tip: -0.2, twist: -1.15, stance: -0.75, dip: 0.05 }],
    [12, { ...LAND, r: [-13, -46, 18], l: [-14, -49, 12], turn: -1.9, tip: 0.1, twist: -0.6 }],
    [17, READY],
  ],
  // A server stands side-on: the chest, the knees and the face to the racket's side and the free shoulder to the net. The free arm goes
  // straight up after the ball. The racket first points at the net, and swings down past the leg, back away from the net and up in one circle, and waits above the
  // shoulder with the elbow bent. The arm goes round beside the body, in line with the shoulders, as no shoulder lets it go behind the back.
  toss: [
    [1, { hip: [0, -42], chest: [0, -65], fr: [-8, -6.2, -9], fl: [7, -6.2, 9], r: [15, -49, 0], l: [15, -54, 10], turn: 0.05, tip: 2, twist: 1.4, stance: 1.35 }],
    [2.5, { hip: [0, -41, 0], chest: [0, -64, 0], fr: [-9, -6.2, -9], fl: [8, -6.2, 9], r: [6, -41, -18], l: [21, -62, 18], turn: 2.1, tip: -0.4, twist: 1.5, stance: 1.45, chin: 0.25 }],
    [4, { hip: [1, -40, 1], chest: [-1, -62.5, 0], fr: [-10, -6.2, -9], fl: [9, -6.2, 9], r: [1, -45, -30.5], l: [14, -84, 19], turn: 2.9, tip: -1.5, twist: 1.57, stance: 1.5, chin: 0.45, dip: 0.15 }],
    [5, { hip: [2, -39, 1.5], chest: [-1.5, -61, 0.5], fr: [-10, -6.4, -8.5], fl: [9.5, -6.2, 9], r: [0.5, -53, -33], l: [11, -88.5, 18.5], turn: 4.5, tip: -4, twist: 1.58, stance: 1.5, chin: 0.52, dip: 0.2 }],
    [6, { hip: [3, -38, 2], chest: [-2, -60, 1], fr: [-10, -6.6, -8], fl: [10, -6.2, 9], r: [0, -62, -32], l: [8, -91, 18], turn: 5.95, tip: -1.1, twist: 1.6, stance: 1.5, chin: 0.58, dip: 0.25 }],
    [8, { hip: [4, -36, 2], chest: [-3, -57.5, 1], fr: [-11, -7, -8], fl: [10, -6.2, 9], r: [0, -73, -24], l: [6, -91, 17], turn: 6.1, tip: 0.1, twist: 1.6, stance: 1.5, chin: 0.65, dip: 0.3 }],
    [17, { hip: [6, -32.5, 3], chest: [-3, -53, 1], fr: [-11, -8.5, -7], fl: [10, -6.2, 9], r: [0, -69, -23], l: [6, -88, 17], turn: 6.05, tip: 0.15, twist: 1.6, stance: 1.5, chin: 0.7, dip: 0.38 }],
  ],
  // The serve: the legs push up and into the court, the hips and then the shoulders come round to the net, and the player lands on the
  // front foot with the other leg kicked up behind.
  strike: [
    [1, { hip: [4, -39, 5], chest: [0, -61, 1], fr: [-5, -8.5, -7], fl: [5, -7, 10], r: [-3, -75, -19], l: [2, -90, 15], turn: 4.2, tip: -0.5, twist: 1.35, stance: 1.1, head: 0.05, chin: 0.55, dip: 0.35 }],
    [2, { hip: [0, -48, 8], chest: [1, -71, 4], fr: [7, -14, -9], fl: [-5, -12, 8], r: [10, -88, -15], l: [-14, -72, 21], turn: 2.3, tip: -0.8, twist: 0.85, stance: 0.3, head: 0.1, chin: 0.5, dip: 0.05 }],
    [3, { hip: [-1, -55, 8], chest: [-3, -78, 12], fr: [8, -21, -14], fl: [-6, -18, 4], r: [12, -107, 17], l: [-24, -56, 10], turn: 0.05, tip: 0.3, twist: 0.1, stance: -0.15, head: 0.08, chin: 0.4, dip: -0.42 }],
    [4, { hip: [-2, -54, 10], chest: [-6, -76, 18], fr: [9, -24, -17], fl: [-7, -17, 9], r: [7, -100, 41], l: [-26, -52, 14], turn: -0.08, tip: 1.4, twist: -0.45, stance: -0.4, head: 0.05, chin: 0.3, dip: -0.35 }],
    [5, { hip: [-2, -49, 11], chest: [-7, -69, 22], fr: [9, -27, -19], fl: [-7, -11, 13], r: [-7, -68, 54], l: [-25, -47, 14], turn: -1.2, tip: 4, twist: -0.85, stance: -0.6, chin: 0.2, dip: -0.2 }],
    [6.5, { hip: [-2, -40, 11], chest: [-7, -58, 24], fr: [8, -29, -17], fl: [-7, -6.2, 15], r: [-23, -47, 38], l: [-20, -47, 13], turn: -2.05, tip: 0.4, twist: -1.15, stance: -0.75, chin: 0.15, dip: -0.05 }],
    [8, { hip: [-2, -36, 11], chest: [-7, -53, 23], fr: [8, -28, -16], fl: [-7, -6.2, 15], r: [-25, -41, 23], l: [-14, -48, 9], turn: -2.25, tip: -0.35, twist: -1.3, stance: -0.8, dip: 0.08 }],
    [11, { hip: [-1, -36, 9], chest: [-5, -56, 18], fr: [11, -13, 2], fl: [-9, -6.2, 13], r: [-18, -43, 23], l: [-14, -49, 13], turn: -2.05, tip: 0, twist: -0.9, stance: -0.45 }],
    [14, { ...LAND, hip: [0, -39, 3], chest: [-1, -60, 10], fr: [10, -6.2, 5], fl: [-10, -6.2, 6], r: [-5, -49, 22], l: [-11, -53, 19], turn: -1.3, tip: 0.4, twist: -0.4 }],
    [18, READY],
  ],
};
// How some players finish. Each starts and meets the ball as the stroke it comes from.
const finish = (label, ...keys) => [...STROKES[label].slice(0, 2), ...keys, ...STROKES[label].slice(-2)];
// A serve to the racket's side: the body comes round to where the ball goes, and no further.
// The straight arm swings the racket after the ball through half a circle, from straight up to straight down on that side, and the leg behind kicks up.
STROKES.strike_out = [
  // The racket drops behind the back and comes up again the same way, as the back is not turned to the net.
  [1, { ...STROKES.strike[0][1], turn: 4.2 - 2 * Math.PI, twist: 1.5, stance: 1.35 }],
  [2, { ...STROKES.strike[1][1], r: [2, -89, -14], turn: 3.7 - 2 * Math.PI, twist: 1.2, stance: 1.05 }],
  [3, { ...STROKES.strike[2][1], hip: [0, -55, 7], chest: [0, -78, 11], fr: [2, -22, -13], fl: [-2, -18, 6], twist: 0.6, stance: 0.45 }],
  [4, { hip: [2, -54, 10], chest: [4, -76, 17], fr: [2, -25, -16], fl: [-1, -16, 11], r: [22, -98, 31], l: [-18, -53, 18], turn: 0.12, tip: 1.2, twist: 0.4, stance: 0.3, head: 0.06, chin: 0.3, dip: -0.3 }],
  [5, { hip: [4, -49, 11], chest: [8, -69, 21], fr: [0, -27, -18], fl: [1, -11, 14], r: [28, -72, 42], l: [-14, -48, 18], turn: 1.2, tip: 4, twist: 0.25, stance: 0.2, head: 0.05, chin: 0.2, dip: -0.15 }],
  [6.5, { hip: [5, -41, 11], chest: [10, -59, 22], fr: [-2, -28, -17], fl: [3, -6.2, 15], r: [33, -53, 37], l: [-6, -50, 19], turn: 2.2, tip: 1.3, twist: 0.15, stance: 0.15, chin: 0.15 }],
  [8, { hip: [5, -39, 11], chest: [10, -58, 21], fr: [-2, -27, -16], fl: [3, -6.2, 15], r: [30, -47, 39], l: [-6, -50, 18], turn: 3.14, tip: 0.78, twist: 0.12, stance: 0.12, dip: 0.08 }],
  [9.5, { hip: [4, -38, 10], chest: [9, -57, 19], fr: [3, -20, -9], fl: [1, -6.2, 14], r: [28, -45, 36], l: [-6, -50, 19], turn: 2.6, tip: 1.1, twist: 0.1, stance: 0.1, dip: 0.06 }],
  [12, { hip: [2, -38, 6], chest: [5, -57, 14], fr: [10, -9, 1], fl: [-4, -6.2, 11], r: [22, -45, 31], l: [-6, -51, 20], turn: 1.4, tip: 1.8, twist: 0.08, stance: 0.05 }],
  [15, { ...LAND, hip: [1, -39, 3], chest: [2, -60, 9], fr: [11, -6.2, 5], fl: [-9, -6.2, 6], r: [11, -49, 23], l: [-6, -52, 20], turn: 0.3, tip: 0.8, twist: 0.1 }],
  [18, READY]];
// A smash to that side is thrown after its ball: the body leans out over the front foot and stays turned.
STROKES.smash_out = [...STROKES.smash.slice(0, 2),
  [3, { ...STROKES.strike[2][1], hip: [-3, -54, 4], chest: [0, -77, 9], fr: [9, -26, -9], fl: [-10, -17, 5], twist: 1.05, stance: 0.8 }],
  [4, { hip: [-2, -53, 5], chest: [5, -75, 14], fr: [9, -29, -14], fl: [-9, -15, 10], r: [29, -97, 24], l: [-3, -62, 22], turn: 0.15, tip: 1, twist: 1, stance: 0.92, head: 0.08, chin: 0.3, dip: -0.3 }],
  [5, { hip: [0, -48, 6], chest: [9, -67, 17], fr: [3, -29, -18], fl: [-2, -11, 13], r: [36, -72, 33], l: [0, -57, 21], turn: 1.2, tip: 4, twist: 0.97, stance: 0.9, head: 0.08, chin: 0.2, dip: -0.15 }],
  [6.5, { hip: [2, -40, 7], chest: [12, -57, 18], fr: [-5, -25, -19], fl: [6, -6.2, 14], r: [41, -56, 28], l: [2, -51, 18], turn: 2.2, tip: 1.1, twist: 0.92, stance: 0.88, head: 0.05, chin: 0.15 }],
  [8, { hip: [3, -36, 7], chest: [12, -55, 18], fr: [-7, -21, -17], fl: [10, -6.2, 14], r: [36, -48, 27], l: [2, -50, 16], turn: 3.14, tip: 0.74, twist: 0.86, stance: 0.84, dip: 0.08 }],
  [9.5, { hip: [4, -36, 7], chest: [11, -54, 16], fr: [0, -15, -8], fl: [8, -6.2, 13], r: [33, -47, 28], l: [1, -49, 18], turn: 2.7, tip: 1, twist: 0.75, stance: 0.72, dip: 0.06 }],
  [12, { hip: [5, -38, 6], chest: [9, -57, 12], fr: [10, -9, 0], fl: [0, -6.2, 11], r: [25, -47, 25], l: [-3, -51, 20], turn: 1.5, tip: 1.2, twist: 0.42, stance: 0.4 }],
  [15, { ...LAND, hip: [1, -39, 3], chest: [2, -60, 9], fr: [11, -6.2, 5], fl: [-9, -6.2, 6], r: [11, -49, 23], l: [-6, -52, 20], turn: 0.3, tip: 0.8, twist: 0.1 }],
  [18, READY]];
// The racket whips up and round over the head.
STROKES.fore_lasso = finish('fore',
  [4.5, { hip: [-1, -45], chest: [-1, -68, 4], fr: [12, -12, -11], fl: [-11, -9, 6], r: [19, -92, 21], l: [-21, -62, 2], turn: 0.5, tip: 0.3, twist: -0.3, stance: -0.65, chin: 0.2, dip: -0.2 }],
  [7, { hip: [0, -44], chest: [2, -67, 0], fr: [11, -13, -13], fl: [-12, -7, 7], r: [15, -94, 13], l: [-23, -64, 2], turn: -0.9, tip: -0.1, twist: -0.5, stance: -0.7, chin: 0.3, dip: -0.35 }],
  [10, { hip: [1, -40], chest: [4, -62, 0], fr: [11, -7, -6], fl: [-13, -6.2, 5], r: [21, -80, 17], l: [-20, -54, 7], turn: -0.75, tip: 0.1, twist: -0.3, stance: -0.45, chin: 0.2, dip: -0.2 }],
  [12, { hip: [1, -38], chest: [2, -59, 4], fr: [15, -6.2, -2], fl: [-15, -6.2, 2], r: [16, -62, 23], l: [-16, -51, 11], turn: -0.75, tip: 0.3, twist: -0.4, stance: -0.3, chin: 0.15, dip: -0.1 }]);
// Both feet high off the ground, the back leg kicked up behind, with everything thrown at the ball.
STROKES.fore_jump = finish('fore',
  [4.5, { hip: [-1, -60], chest: [-2, -83, 8], fr: [12, -34, -19], fl: [-9, -24, 5], r: [10, -89, 28], l: [-24, -77, -3], turn: 0.2, tip: 0.6, twist: -0.7, stance: -0.95, dip: -0.15 }],
  [7, { hip: [-3, -64], chest: [-6, -86, 9], fr: [8, -48, -25], fl: [-11, -27, 7], r: [-11, -95, 29], l: [-26, -79, 8], turn: -0.45, tip: -0.35, twist: -1.2, stance: -1.2, dip: -0.32 }],
  [10, { hip: [-3, -38], chest: [-6, -59, 7], fr: [10, -14, 6], fl: [-15, -6.2, -4], r: [-18, -69, 15], l: [-22, -75, 12], both: 1, turn: -0.7, tip: -0.35, twist: -1.25, stance: -1, dip: -0.2 }]);
STROKES.back2_jump = finish('back2',
  [4.5, { hip: [3, -52], chest: [4, -74, 6], fr: [2, -18, 12], fl: [-14, -23, -13], r: [-12, -77, 27], l: [-15, -80, 25], both: 1, turn: -0.9, tip: 0.5, twist: -0.3, stance: 0.2, dip: 0.08 }],
  [6, { hip: [3, -56], chest: [4, -78, 5], fr: [6, -20, 11], fl: [-10, -30, -16], r: [13, -90, 27], l: [9, -92, 26], both: 1, turn: 0.1, tip: 0.2, twist: 0.6, stance: 0.75, dip: 0.22 }],
  [8, { hip: [3, -50], chest: [4, -73, 4], fr: [9, -14, 6], fl: [-9, -23, -10], r: [20, -90, 17], l: [16, -94, 15], both: 1, turn: 0.45, tip: -0.8, twist: 1.05, stance: 1.05, dip: 0.3 }],
  [10, { hip: [3, -36], chest: [5, -57, 5], fr: [12, -6.2, 2], fl: [-12, -9, 9], r: [23, -73, 13], l: [19, -77, 11], both: 1, turn: 0.65, tip: -1.1, twist: 1.1, stance: 1, dip: 0.2 }]);
// A long, nearly straight arm sweeps far out in front and round the body, down to the other hip, as the legs drive up and the back one kicks out.
STROKES.fore_wide = [
  [1, { ...STROKES.fore[0][1], hip: [4, -34], chest: [6, -55, -2], r: [20, -58, -34], l: [8, -64, 22], twist: 1.55, stance: 0.65 }],
  ...finish('fore',
    [4.5, { hip: [-1, -50], chest: [-2, -72, 8], fr: [14, -18, -15], fl: [-10, -13, 6], r: [21, -74, 38], l: [-27, -72, -2], turn: 0.95, tip: 1.1, twist: -0.5, stance: -0.9, dip: -0.05 }],
    [7, { hip: [-2, -51], chest: [-4, -74, 7], fr: [14, -27, -22], fl: [-11, -13, 8], r: [-15, -76, 33], l: [-29, -72, -6], turn: -1.35, tip: 0.8, twist: -1.3, stance: -1.15, dip: -0.05 }],
    [10, { hip: [-3, -37], chest: [-5, -58, 7], fr: [11, -9, 11], fl: [-15, -6.2, -4], r: [-22, -49, 14], l: [-27, -47, 11], both: 1, turn: -1.9, tip: -0.6, twist: -1.4, stance: -1.05, dip: 0.08 }]).slice(1)];
// A slice or a drop shot comes down from above, unlike a drive: the racket waits high by the shoulder, goes under the ball with its
// face open, and stops low in front, where the hand holds it. The knees stay bent all the way.
STROKES.fore_cut = [
  [1, { hip: [3, -38], chest: [5, -59], fr: [17, -6.2, -7], fl: [-9, -8, 9], r: [27, -78, -10], l: [6, -62, 20], turn: 0.3, tip: -0.35, twist: 1.3, stance: 0.6 }],
  [2, { hip: [3, -37], chest: [4, -58, 3], fr: [16, -6.2, -7], fl: [-9, -6.2, 10], r: [31, -68, 4], l: [-4, -62, 18], turn: 0.85, tip: -0.1, twist: 0.85, stance: 0.35, open: 0.2 }],
  [3, { hip: [2, -35.5], chest: [3, -56, 6], fr: [15, -7, -8], fl: [-10, -6.2, 10], r: [28, -54, 19], l: [-13, -60, 12], turn: 1.45, tip: 0.25, twist: 0.35, stance: 0.05, open: 0.4 }],
  [4.5, { hip: [1, -33.5], chest: [2, -53.5, 9], fr: [14, -8, -9], fl: [-10, -6.2, 10], r: [23, -42, 27], l: [-19, -59, 7], turn: 1.65, tip: 0.4, twist: 0.15, stance: -0.1, open: 0.45 }],
  [7, { hip: [0, -34], chest: [1, -54, 9], fr: [14, -7.5, -8], fl: [-10, -6.2, 9], r: [17, -41, 29], l: [-19, -56, 8], turn: 1.6, tip: 0.4, twist: -0.05, stance: -0.2, open: 0.4 }],
  [10, { hip: [0, -35.5], chest: [0, -56, 8], fr: [14, -6.2, -4], fl: [-11, -6.2, 6], r: [14, -44, 27], l: [-16, -53, 13], turn: 1.3, tip: 0.4, twist: -0.1, stance: -0.15, open: 0.2 }],
  [14, { ...LAND, r: [9, -48, 23], l: [-7, -51, 21], turn: 0.1, tip: 0.6 }],
  [18, READY],
];
STROKES.back_cut = [
  [1, { hip: [-1, -37], chest: [-1, -58, 1], fr: [-5, -6.2, 13], fl: [-18, -6.2, -8], r: [-21, -78, -4], l: [-24, -75, -4], both: 0.8, turn: -0.3, tip: -0.35, twist: -1.9, stance: -1.05, dip: -0.1 }],
  [2, { hip: [1, -36.5], chest: [2, -57, 3], fr: [-3, -6.2, 14], fl: [-17, -7, -8], r: [-25, -67, 9], l: [-26, -67, -8], both: 0.1, turn: -0.85, tip: -0.1, twist: -1.65, stance: -0.95, open: 0.2 }],
  [3, { hip: [2, -35], chest: [4, -55.5, 6], fr: [-2, -6.2, 14], fl: [-16, -8, -9], r: [-18, -53, 21], l: [-28, -60, -14], turn: -1.45, tip: 0.25, twist: -1.35, stance: -0.85, open: 0.4 }],
  [4.5, { hip: [3, -33.5], chest: [5, -53.5, 8], fr: [-1, -6.2, 14], fl: [-15, -9.5, -10], r: [-11, -42, 29], l: [-30, -59, -17], turn: -1.65, tip: 0.4, twist: -1.1, stance: -0.75, open: 0.45 }],
  [7, { hip: [3, -34], chest: [5, -54.5, 8], fr: [0, -6.2, 14], fl: [-15, -9, -10], r: [-3, -41, 31], l: [-29, -58, -15], turn: -1.6, tip: 0.4, twist: -0.85, stance: -0.6, open: 0.4 }],
  [10, { hip: [2, -35.5], chest: [4, -56, 7], fr: [6, -6.2, 11], fl: [-15, -7, -7], r: [2, -44, 28], l: [-23, -54, -4], turn: -1.35, tip: 0.4, twist: -0.5, stance: -0.35, open: 0.2 }],
  [14, { ...LAND, r: [6, -48, 23], l: [-9, -51, 19], turn: -0.75, tip: 0.6, twist: -0.1 }],
  [18, READY],
];
// A volley is a short punch: the racket stays up and ahead, one foot steps in, and nothing swings round.
STROKES.fore_volley = [
  [1, { hip: [3, -37], chest: [4, -58, 4], fr: [14, -6.2, -4], fl: [-10, -10, 8], r: [27, -63, 1], l: [2, -58, 21], turn: 0.65, tip: -0.25, twist: 0.8, stance: 0.4 }],
  [3, { hip: [2, -36], chest: [4, -57, 10], fr: [14, -7.5, -10], fl: [-9, -6.2, 14], r: [28, -56, 22], l: [-10, -56, 17], turn: 0.95, tip: 0.2, twist: 0.35, stance: 0.1 }],
  [5, { hip: [1, -36], chest: [3, -57, 11], fr: [13, -8, -11], fl: [-9, -6.2, 14], r: [23, -53, 31], l: [-13, -55, 14], turn: 0.85, tip: 0.55, twist: 0.1, stance: 0 }],
  [9, { ...LAND, r: [15, -52, 25], l: [-9, -51, 19], turn: 0.3, tip: 0.5, twist: 0.05 }],
  [14, READY],
  [18, READY],
];
STROKES.back_volley = [
  [1, { hip: [-2, -37], chest: [-2, -58, 4], fr: [8, -10, 8], fl: [-15, -6.2, -4], r: [-22, -62, 6], l: [-24, -68, 0], turn: -0.75, tip: -0.25, twist: -1.25, stance: -0.6 }],
  [3, { hip: [0, -36], chest: [2, -57, 9], fr: [3, -6.2, 15], fl: [-15, -7.5, -9], r: [-18, -55, 23], l: [-23, -59, -6], turn: -1.05, tip: 0.2, twist: -0.95, stance: -0.5 }],
  [5, { hip: [0, -36], chest: [2, -57, 10], fr: [3, -6.2, 15], fl: [-14, -8, -10], r: [-12, -52, 31], l: [-26, -56, -12], turn: -0.9, tip: 0.55, twist: -0.75, stance: -0.45 }],
  [9, { ...LAND, r: [0, -51, 25], l: [-14, -52, 14], turn: -0.6, tip: 0.5, twist: -0.25 }],
  [14, READY],
  [18, READY],
];
// The body in a save at full stretch, with x, and every turn, towards the ball. out is the foot of the racket's side, which on a backhand
// crosses over in front, and push the other one. hand and free are how far the racket's hand and the other one are from the chest.
// prone is how far the body lies face down. The racket starts behind and low, swings round to the ball at frame 3, and goes on through it.
const SAVES = {
  slide: {
    fore: [
      [1, { hip: [7, -34], chest: [10, -55, 3], out: [25, -6.2, 4], push: [-13, -7, -6], hand: [17, 8, -21], free: [4, -6, 20], twist: 1.5, stance: 0.9, turn: 2.05, tip: -1.9, lean: 0.08 }],
      [2, { hip: [14, -28], chest: [22, -48, 5], out: [41, -6.2, 5], push: [-15, -6, -7], hand: [25, 14, -10], free: [-8, -6, 18], twist: 1, stance: 0.65, turn: 1.8, tip: -1.1, lean: 0.25 }],
      [3, { hip: [20, -22], chest: [32, -42, 6], out: [53, -6.2, 5], push: [-15, -5.4, -8], hand: [26, 8, 8], free: [-20, -8, 8], twist: 0.35, stance: 0.25, turn: 1.5, tip: 0.2, lean: 0.4 }],
      [4, { hip: [22, -20.5], chest: [33, -41, 8], out: [56, -6.2, 5], push: [-13, -5, -9], hand: [23, -4, 22], free: [-24, -10, -2], twist: -0.1, stance: -0.05, turn: 1.15, tip: 1.3, lean: 0.38 }],
      [5.5, { hip: [23, -20.5], chest: [30, -42, 9], out: [57, -6.2, 5], push: [-11, -5, -10], hand: [14, -7, 26], free: [-24, -10, -8], twist: -0.35, stance: -0.2, turn: 0.75, tip: 1.3, lean: 0.25 }],
      [7.5, { hip: [22, -23], chest: [25, -45, 9], out: [53, -6.2, 5], push: [-7, -5, -9], hand: [6, -7, 25], free: [-20, -2, -4], twist: -0.45, stance: -0.25, turn: 0.3, tip: 1, lean: 0.12 }],
      [12, { hip: [13, -31], chest: [15, -53, 8], out: [33, -6.2, 4], push: [-8, -10, -4], hand: [-3, 3, 19], free: [-10, 8, 16], twist: -0.3, stance: -0.1, turn: -0.7, tip: 0.5, lean: 0 }],
    ],
    back: [
      [1, { hip: [6, -34], chest: [8, -55, 4], out: [23, -6.2, 9], push: [-13, -7, -7], hand: [11, 9, -15], free: [13, 4, -15], twist: 2.0, stance: 1.35, turn: 2.05, tip: -1.9, lean: 0.05 }],
      [2, { hip: [14, -28], chest: [21, -48, 5], out: [39, -6.2, 9], push: [-15, -6, -8], hand: [22, 14, -6], free: [-2, 2, -17], twist: 1.7, stance: 1.25, turn: 1.8, tip: -1, lean: 0.2 }],
      [3, { hip: [21, -22.5], chest: [33, -42, 5], out: [51, -6.2, 8], push: [-15, -5.4, -8], hand: [25, 7, 10], free: [-15, -3, -17], twist: 1.25, stance: 1, turn: 1.5, tip: 0.2, lean: 0.35 }],
      [4, { hip: [23, -20.5], chest: [33, -41, 7], out: [54, -6.2, 8], push: [-13, -5, -9], hand: [25, -5, 21], free: [-21, -8, -15], twist: 0.95, stance: 0.85, turn: 1.15, tip: 1.2, lean: 0.33 }],
      [5.5, { hip: [24, -20.5], chest: [30, -42, 7], out: [55, -6.2, 8], push: [-11, -5, -10], hand: [17, -9, 25], free: [-23, -9, -13], twist: 0.7, stance: 0.7, turn: 0.8, tip: 1.1, lean: 0.22 }],
      [7.5, { hip: [22, -23], chest: [25, -45, 7], out: [51, -6.2, 7], push: [-8, -5, -9], hand: [9, -9, 25], free: [-22, -3, -7], twist: 0.45, stance: 0.5, turn: 0.45, tip: 0.9, lean: 0.08 }],
      [10, { hip: [16, -28], chest: [19, -50, 8], out: [35, -11, 11], push: [-3, -5.4, -7], hand: [5, 0, 23], free: [-14, 4, 6], twist: 0.2, stance: 0.3, turn: 0.45, tip: 0.8, lean: 0.04 }],
      [13, { hip: [10, -33], chest: [12, -55, 8], out: [12, -13, 13], push: [4, -6.2, -5], hand: [0, 5, 22], free: [-6, 8, 18], twist: 0.05, stance: 0.1, turn: 0.4, tip: 0.7, lean: 0 }],
      [15.5, { hip: [5, -36], chest: [6, -58, 8], out: [-8, -8, 7], push: [10, -6.2, -3], hand: [-2, 7, 20], free: [-3, 8, 20], twist: 0, stance: 0, turn: 0.5, tip: 0.6, lean: 0 }],
    ],
  },
  dive: {
    fore: [
      [1, { hip: [7, -30], chest: [14, -49, 5], out: [23, -6.2, 4], push: [-15, -8, -6], hand: [17, 9, -20], free: [4, 0, 19], twist: 1.3, stance: 0.8, turn: 2.0, tip: -1.8, lean: 0.12 }],
      [2, { hip: [11, -32], chest: [25, -46, 6], out: [14, -9, 2], push: [-17, -17, -7], hand: [25, 14, -10], free: [6, 6, 17], twist: 0.85, stance: 0.55, turn: 1.8, tip: -1, lean: 0.3, prone: 0.15 }],
      [3, { hip: [15, -33], chest: [35, -41, 6], out: [-7, -16, -1], push: [-17, -31, -8], hand: [25, 6, 5], free: [9, 13, 15], twist: 0.35, stance: 0.3, turn: 1.5, tip: 0.2, lean: 0.5, prone: 0.4 }],
      [4, { hip: [19, -28], chest: [41, -33, 8], out: [-4, -20, -2], push: [-13, -33, -8], hand: [32, 2, 14], free: [12, 14, 12], twist: 0, stance: 0.2, turn: 1.35, tip: 0.8, lean: 0.5, prone: 0.6 }],
      [6.3, { hip: [26, -16], chest: [47, -17, 8], out: [0, -20, -3], push: [-6, -29, -7], hand: [35, 1, 14], free: [14, 11, 10], twist: -0.1, stance: 0.1, turn: 1.3, tip: 0.8, lean: 0.45, prone: 0.8 }],
      [8.5, { hip: [31, -9.5], chest: [53, -13, 8], out: [-4, -6, -4], push: [0, -17, -8], hand: [35, 3, 13], free: [9, 8, 13], twist: 0, stance: 0.1, turn: 1.3, tip: 0.8, lean: 0.35, prone: 0.85 }],
      [12, { hip: [31, -11], chest: [49, -23, 8], out: [2, -5.5, -3], push: [-3, -5.5, -8], hand: [27, 15, 15], free: [5, 19, 15], twist: 0.1, stance: 0.1, turn: 1.2, tip: 0.8, lean: 0.25, prone: 0.6 }],
      [16, { hip: [25, -21], chest: [35, -39, 10], out: [39, -6.2, 11], push: [-2, -5, -8], hand: [12, 16, 17], free: [3, 28, 13], twist: 0.2, stance: 0.2, turn: 1, tip: 0.6, lean: 0.1, prone: 0.1 }],
      [20, { hip: [12, -32], chest: [15, -53, 9], out: [24, -6.2, 5], push: [-9, -6.2, -4], hand: [-1, 6, 18], free: [-9, 5, 18], twist: 0, stance: 0, turn: 0, tip: 0.6, lean: 0 }],
    ],
    back: [
      [1, { hip: [7, -30], chest: [13, -49, 5], out: [22, -6.2, 9], push: [-15, -8, -6], hand: [11, 10, -14], free: [12, 5, -14], twist: 1.8, stance: 1.2, turn: 2.0, tip: -1.8, lean: 0.1 }],
      [2, { hip: [11, -32], chest: [25, -46, 6], out: [12, -15, 4], push: [-16, -10, -7], hand: [21, 14, -5], free: [3, 8, -15], twist: 1.3, stance: 0.9, turn: 1.8, tip: -1, lean: 0.28, prone: 0.15 }],
      [3, { hip: [15, -33], chest: [35, -41, 6], out: [-8, -31, 0], push: [-17, -18, -8], hand: [25, 6, 8], free: [-4, 13, -12], twist: 1.1, stance: 0.6, turn: 1.5, tip: 0.2, lean: 0.45, prone: 0.45 }],
      [4, { hip: [19, -28], chest: [41, -33, 7], out: [-5, -32, 0], push: [-12, -21, -8], hand: [23, 2, 20], free: [6, 14, -8], twist: 0.95, stance: 0.45, turn: 1.2, tip: 1.3, lean: 0.45, prone: 0.62 }],
      [6.3, { hip: [26, -16], chest: [47, -17, 7], out: [-1, -29, 0], push: [-6, -19, -7], hand: [17, 1, 24], free: [14, 11, -4], twist: 0.75, stance: 0.3, turn: 0.95, tip: 1.6, lean: 0.42, prone: 0.8 }],
      [8.5, { hip: [31, -9.5], chest: [53, -13, 7], out: [0, -17, 0], push: [-4, -6, -8], hand: [16, 3, 22], free: [12, 8, -5], twist: 0.6, stance: 0.2, turn: 0.9, tip: 1.4, lean: 0.35, prone: 0.85 }],
      [12, { hip: [31, -11], chest: [49, -23, 7], out: [2, -5.5, 2], push: [-3, -5.5, -8], hand: [16, 15, 16], free: [5, 19, -3], twist: 0.4, stance: 0.2, turn: 1.1, tip: 1, lean: 0.25, prone: 0.6 }],
      [16, { hip: [25, -21], chest: [35, -39, 10], out: [-2, -5, -4], push: [39, -6.2, 8], hand: [12, 16, 17], free: [3, 28, 6], twist: 0.2, stance: 0.3, turn: 1, tip: 0.6, lean: 0.1, prone: 0.1 }],
      [20, { hip: [12, -32], chest: [15, -53, 9], out: [-9, -6.2, 2], push: [24, -6.2, 0], hand: [-1, 9, 20], free: [-6, 8, 20], twist: 0.1, stance: 0.1, turn: 0.6, tip: 0.8, lean: 0 }],
    ],
  },
};
const LUNGES = [[1, 0.3], [3, 1], [5, 1], [12, 0]];
const REACH = [[1, 0], [2, 0.4], [3, 1], [4, 0.35], [5.5, 0]]; // how much of the arm in a save goes to the ball at each frame
const SAVED = { slide: [[1, 0.9], [2, 1], [12, 1], [19.5, 0]], dive: [[1, 0.9], [2, 1], [16.5, 1], [22, 0]] }; // how much of a save there is at each frame

// The racket up and back, before the ball is there: the start of the loop that the stroke swings through.
const LOADED = {
  fore: { chest: [5, -58, 0], r: [22, -45, -13], l: [11, -62, 19], turn: 1.3, tip: -0.1, twist: 1.45, dip: 0.15, grip: 1, tuck: 1 },
  back: { chest: [-3, -58, 1], r: [-24, -62, -3], l: [-24, -66, -4], both: 0.7, turn: -0.9, tip: -0.6, twist: -1.8, dip: 0.12 },
  back2: { chest: [-3, -57, 1], r: [-25, -59, -4], l: [-25, -63, -4], both: 1, turn: -1, tip: -0.6, twist: -1.8, dip: -0.15 },
  smash: { chest: [4, -58, -3], r: [27, -73, -16], l: [-12, -88, 12], turn: 0.3, tip: -0.2, twist: 1.05, dip: 0.1, grip: 1 },
};
// The same on the run: the racket trails low behind, from where it swings round to the ball.
const TRAILED = {
  fore: { r: [23, -42, -12], l: [9, -60, 19] },
  back: { r: [-14, -47, -12], l: [-16, -52, -13], turn: -1.75, tip: -1.5 },
};
// What a winner does, as [frame, pose] in order, and then stands in the last one. The arm is bent, so that the forearm and the racket point at the net.
// leap is [first frame, last frame, height] of a jump, and spin how far the whole body is turned.
const PROUD = { ...base, r: [23, -46, 11], l: [-15, -42, 4], turn: 0.9, tip: 2, grip: 1, chin: 0.25, happy: true };
const PULLED = { hip: [0, -36, -3], chest: [1, -56, 9], fr: [14, -6.2, -5], fl: [-13, -6.2, 7], l: [-11, -52, 21], r: [23, -36, 19], twist: 0.35, nod: 0.3 };
const COCKED = { hip: [0, -41, -1], chest: [-1, -63, 3], fr: [14, -6.2, -5], fl: [-13, -6.2, 7], l: [-17, -80, 13], r: [23, -43, 13], twist: -0.4 };
export const CHEERS = {
  // Three pulls of the fist, the last one held.
  fist: { keys: [[1, {}], [5, COCKED], [8, PULLED], [13, PULLED], [17, COCKED], [20, PULLED], [25, PULLED], [29, COCKED], [32, PULLED], [44, PULLED], [58, { l: [-14, -68, 15] }]] },
  // A leap with a punch at the sky, one knee up, and a low fist after the landing.
  jump: {
    leap: [7, 21, 21],
    keys: [
      [1, {}], [6, { hip: [0, -31, -4], chest: [0, -51, 7], fr: [10, -6.2, -4], fl: [-10, -6.2, 5], l: [-17, -36, -5], r: [23, -31, 16], nod: 0.2 }],
      [11, { chest: [-1, -67, 0], fr: [9, -8, -12], fl: [-8, -25, 13], l: [-23, -97, 3], r: [26, -48, 9], twist: -0.45, chin: 0.45 }],
      [17, { chest: [-1, -67, 0], fr: [9, -8, -9], fl: [-8, -18, 11], l: [-23, -95, 3], r: [26, -47, 9], twist: -0.4, chin: 0.4 }],
      [23, { ...PULLED, hip: [0, -31, -3], chest: [0, -51, 9] }], [30, COCKED], [33, PULLED], [46, PULLED], [60, { l: [-14, -68, 15] }],
    ],
  },
  // A deep bow to the stands, and the racket lifted to thank them.
  bow: {
    keys: [
      [1, {}], [12, { l: [-33, -66, 6], r: [31, -53, 12], chin: 0.4 }],
      [26, { hip: [0, -42, -6], chest: [0, -56, 13], l: [-4, -49, 21], r: [25, -36, 20], nod: 1 }], [38, { hip: [0, -42, -6], chest: [0, -56, 13], l: [-4, -49, 21], r: [25, -36, 20], nod: 1 }],
      [54, { r: [20, -88, 12], chin: 0.45 }],
    ],
  },
  // A finger at the temple, and then at the sky.
  point: {
    keys: [
      [1, {}], [9, { l: [-17, -87, 7], twist: -0.25, chin: 0 }], [34, { l: [-17, -87, 7], twist: -0.25, chin: 0.1, head: 0.08 }], [46, { l: [-22, -97, 3], twist: -0.1, chin: 0.6 }],
    ],
  },
  // One turn on the spot, and a wave.
  spin: {
    wave: 40,
    keys: [
      [1, { spin: 0 }], [8, { spin: -0.35, hip: [0, -39], chest: [0, -61, 2], l: [-22, -60, 12], r: [23, -42, 12], twist: 0.4 }],
      [28, { spin: 2 * Math.PI, hip: [0, -44], chest: [0, -67], fr: [5, -6.2, 0], fl: [-5, -6.2, 0], l: [-20, -96, 4], r: [27, -49, 12], chin: 0.35 }], [38, { spin: 2 * Math.PI, l: [-20, -97, 8], chin: 0.3 }],
    ],
  },
  // Gathers low, then opens up with both fists tight and a roar.
  roar: {
    keys: [
      [1, {}], [9, { hip: [0, -34, -3], chest: [0, -54, 10], fr: [12, -6.2], fl: [-12, -6.2], l: [-8, -47, 21], r: [22, -36, 19], nod: 0.8 }],
      [14, { hip: [0, -37, 2], chest: [0, -59, -2], fr: [17, -6.2], fl: [-17, -6.2], l: [-28, -56, 12], r: [26, -50, 14], chin: 0.6 }], [40, { hip: [0, -38, 2], chest: [0, -60, -1], fr: [17, -6.2], fl: [-17, -6.2], l: [-28, -54, 12], r: [26, -49, 14], chin: 0.5 }],
      [54, { l: [-14, -68, 15] }],
    ],
  },
  // As if nothing had happened: a look round and a small nod.
  still: { keys: [[1, { happy: false }], [16, { happy: false, twist: 0.25, chin: 0.1 }], [32, { happy: false, twist: -0.2, chin: 0.1 }], [44, { happy: false, nod: 0.35 }], [54, { happy: false, chin: 0.12 }]] },
};

function cheer({ keys, leap, wave = Infinity }, frame, time) {
  const next = keys.findIndex(([at]) => at >= frame), [[from, a], [to, b]] = next <= 0 ? [keys.at(next), keys.at(next)] : [keys[next - 1], keys[next]];
  const part = to > from ? (frame - from) / (to - from) : 0, k = part * part * (3 - 2 * part), breath = 0.8 * Math.sin(time / 13);
  const pose = blend({ ...PROUD, ...a }, { ...PROUD, ...b }, k);
  pose.spin = between(a.spin ?? 0, b.spin ?? 0, k);
  let up = 0;
  if (leap) {
    const [start, end, high] = leap, way = clamp((frame - start) / (end - start), 0, 1);
    up = 4 * high * way * (1 - way);
  }
  for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l']) pose[joint] = plus(pose[joint], [0, -up - (joint[0] === 'f' || joint === 'hip' ? 0 : breath)]);
  if (frame > wave) pose.l = plus(pose.l, [6 * Math.sin((frame - wave) / 5), 0]);
  return pose;
}
const LOW = { ...base, hip: [0, -19, -4], chest: [0, -41, 3], fr: [8, -6.2], fl: [-8, -6.2], r: [11, -27, 14], l: [-11, -27, 14], squat: 0.75 };
const SEATED = { ...base, hip: [0, -26, -2], chest: [0, -48, 0], fr: [6, -8, 16], fl: [-6, -8, 16], r: [8, -29, 13], l: [-8, -29, 13] };
export const CREW = {
  kid: LOW,
  umpire: SEATED,
};
const LOSE = { ...base, hip: [0, -41], chest: [0, -62.5], fr: [7, -6.2], fl: [-7, -6.2], r: [20, -41, 9], l: [-13, -39, 4], turn: 2, tip: 2, grip: 1, nod: 0.7, head: 0.06, sad: true };
const RUN = 13; // frames of a full stride of both legs

const between = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * k));
export const stance_of = ({ stance, twist }) => stance ?? twist * 0.4; // how far the hips are turned
// How far the head turns with the shoulders by itself, and the turn of its own that makes it look at `angle`.
export const FOLLOWS = 0.35;
// A server looks up along the free arm, side-on like the chest.
export const gaze_at = (angle, { twist }, left, label) => label === 'toss' ? twist * (1 - FOLLOWS) : clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1) * (left ? 1 : -1) - twist * FOLLOWS;
export function blend(from, to, k) {
  const pose = { ...to };
  for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l', 'turn', 'tip', 'twist', 'dip', 'head', 'chin', 'nod', 'open', 'faces']) pose[joint] = between(from[joint], to[joint], k);
  pose.stance = between(stance_of(from), stance_of(to), k);
  for (const more of ['way', 'stride', 'both', 'prone', 'grip', 'tuck', 'saved']) if (from[more] || to[more]) pose[more] = between(from[more] ?? 0, to[more] ?? 0, k);
  return pose;
}

// to is the direction of the run: 0 is ahead, a quarter turn is sideways and a half turn backwards, with the eyes still on the game.
function run(frame, to) {
  const phase = ((frame - 1) / RUN) * 2 * Math.PI;
  const bounce = Math.abs(Math.sin(phase)) * 4.5;
  const [way, ahead] = [Math.sin(to), Math.cos(to)];
  const stride = 20 - 8 * Math.max(0, -ahead); // shorter steps backwards
  const leg = (at, wide) => {
    const along = 3 * Math.abs(way) + stride * Math.cos(at);
    return [way * along + ahead * wide, -6.2 - Math.max(0, -Math.sin(at)) * 17 - Math.max(0, -Math.cos(at)) * 6, ahead * along - way * wide];
  };
  const swing = Math.cos(phase), k = (way + 1) / 2, twist = way * 0.85 + 0.2 * swing;
  const arm = (left, right) => between(left, right, k);
  // The elbow stays by the side, and the forearm carries the racket low, to where the run goes, or at the ball on the way back.
  const chest = [way * 10, -56 - bounce, 5 * Math.abs(ahead) + 5 * ahead], [px, pz] = [way + 0.25 * Math.abs(ahead), Math.abs(ahead)];
  return {
    ...base, hip: [0, -35.5 - bounce], chest, fr: leg(phase, 5), fl: leg(phase + Math.PI, -5), way, stride: 1,
    r: plus(chest, [12 * Math.cos(twist) + 13 * px - 3 * swing * way, 15 + 5 * Math.max(0, way) + 2 * swing, -12 * Math.sin(twist) + 13 * pz - 3 * swing * ahead]), l: arm([-26 - 11 * swing, -52 - bounce - 6 * swing, 4 + 11 * swing * ahead], [2 + 14 * swing, -48 - bounce - 6 * swing, 13 + 11 * swing * ahead]),
    turn: Math.atan2(px, 0.3), tip: pz / Math.hypot(px, 0.3), grip: 1, tuck: 1, twist, stance: way * 1.1 + 0.18 * swing, gaze: -way * 0.35, head: way * 0.08,
  };
}

export const plus = (a, b, k = 1) => [0, 1, 2].map((i) => (a[i] ?? 0) + (b[i] ?? 0) * k);
// A value at a frame, from [frame, value] in order. The curve goes through every value without a corner, as a limb does not change its
// speed at once, and never beyond the values on both sides (a monotone cubic).
function ramp(points, frame) {
  const next = points.findIndex(([at]) => at >= frame);
  if (next <= 0) return points.at(next)[1];
  const [from, a] = points[next - 1], [to, b] = points[next], [before, z] = points[next - 2] ?? [], [after, c] = points[next + 1] ?? [];
  const long = to - from, k = (frame - from) / long;
  const curve = (z, a, b, c) => {
    const slope = (b - a) / long;
    const bend = (other) => (other * slope > 0 ? (2 * other * slope) / (other + slope) : 0);
    const start = before === undefined ? slope : bend((a - z) / (from - before)), end = after === undefined ? slope : bend((c - b) / (after - to));
    return a + (b - a) * k * k * (3 - 2 * k) + long * k * (1 - k) * (start * (1 - k) - end * k);
  };
  return typeof a === 'number' ? curve(z, a, b, c) : [0, 1, 2].map((i) => curve(z?.[i] ?? 0, a[i] ?? 0, b[i] ?? 0, c?.[i] ?? 0));
}

export const HEAD_AT = 39.6; // from the hand to the middle of the strings
const shaft = ({ turn, tip }) => {
  const long = Math.hypot(1, tip);
  return [Math.sin(turn) / long, -Math.cos(turn) / long, tip / long];
};
// The two ends of the strings, for the trail of a swing.
export const strings = (pose) => [22, 57].map((up) => plus(pose.r, shaft(pose), up));

export const is_overhead = (name) => name === 'smash' || name === 'strike';

// A serve or a smash, with the swing for the side its shot goes to. aim is as in follow. Halfway between the two the racket would point up.
export const overhead = (frame, aim, name = 'smash') => pose_at(aim > 0.04 ? `${name}_out` : name, frame);

// How much of the lunge, and of the arm's own reach, there is at each frame of a stroke.
const BODY = [[1, 0.6], [3, 1], [6, 1], [8, 0.85], [11, 0.5], [15, 0.12], [18, 0]];
const DRIVES = ['fore', 'fore_lasso', 'fore_jump', 'fore_wide'];
const RISE = [[1, 0.6], [3, 1], [4.5, 0.6], [7, 0], [18, 0]]; // the same for bent knees that push up hard through the ball
const LEAP = [[1, 0], [3, 1], [4, 0.95], [7, 0]]; // the jump to a ball above the reach
const ARM = [[1, 0.45], [3, 1], [5, 0.5], [7.5, 0.15], [11, 0]];

// How far the body still has to go for the hand to get there, as an arm is only so long.
const REACHES = 27;
function short_of(chest, twist, hand) {
  const gap = plus(hand, plus(chest, [12 * Math.cos(twist), 0, -12 * Math.sin(twist)]), -1), far = Math.hypot(...gap);
  return far > REACHES ? gap.map((v) => (v * Math.min(45, far - REACHES)) / far) : [0, 0, 0];
}

// Bends a stroke so that the racket meets the ball at (x, z), h above the ground: a long step for a wide ball, bent knees for a
// low one, a hop for a high one, and room for the arm when it comes at the body.
export function meet(pose, label, frame, { x, h, z, save = null, dive = 0 }) {
  const smash = is_overhead(label), way = label.startsWith('fore') || smash ? 1 : -1;
  const body = ramp(BODY, frame), arm = ramp(smash ? REACH : ARM, frame); // after an overhead the arm must be free to stretch out
  const hit = { ...base, ...STROKES[label].find(([at]) => at === 3)[1] };
  const far = Math.max(0, x * way);
  // The arms need room, so the player steps away from a ball that is too near, and points the racket ahead at one that comes at the body.
  const room = smash ? 0 : clamp((way > 0 ? 70 : 54) - far, 0, way > 0 ? 46 : 34), jammed = smash ? 0 : clamp(24 - far, 0, 24) / 24;
  const wide = smash ? 0 : clamp((far - 52) / 42, 0, 1), tight = smash ? 0 : clamp((42 - far - room) / 42, 0, 1);
  const low = smash ? 0 : 0.8 * clamp((44 - h) / 34, 0, 1), high = smash ? 0 : clamp((h - 88) / 45, 0, 1);
  let leap = smash ? -clamp(h - 148, 0, 20) : -9 * high - 26 * clamp((h - 112) / 45, 0, 1);
  const jumps = label.startsWith('smash') ? clamp(x - 40, 0, 24) : 0; // a smash also jumps to a ball far out, with the legs
  const side = smash ? clamp((x - 16) * 0.35, -9, 12) + jumps : 0;
  const hip = [way * ((way > 0 ? 14 : 20) * wide - 3 * tight - room) + side * 0.6 + jumps * 0.35, 9 * wide + 19 * low * (1 - 0.6 * wide)];
  const chest = [way * (23 * wide - 7 * tight - room) + side, 12 * wide + 24 * low * (1 - 0.6 * wide), 9 * low + 3 * wide];
  // The outer foot steps to a ball on the forehand. On the backhand the racket's foot crosses over in front.
  const out = way > 0 ? [28 * wide - room, 0, -2 * wide] : [-38 * wide + room, 0, wide];
  const push = way > 0 ? [2 * wide - room, -3 * wide, -4 * wide] : [13 * wide + room, -3 * wide, -5 * wide];
  for (const foot of [out, push]) foot[0] += jumps * 0.85;

  // What is left between the racket and the ball is for the arm and the wrist.
  const turned = { turn: hit.turn + (smash ? 0 : way * clamp((58 - h) / 75, -0.6, 0.45)), tip: hit.tip + (way > 0 ? 0 : 1.2) * jammed };
  // On a forehand the arm and the racket make one line from the shoulder to the ball, or nearly so.
  if (way > 0 && !smash) {
    const [dx, dy] = [far - hit.chest[0] - chest[0] - 12, -h - hit.chest[1] - chest[1] - leap];
    turned.turn = between(turned.turn, Math.atan2(dx, -dy), 0.7 * (1 - jammed));
  }
  // Overhead the ball is met in front of the body, never behind it.
  const hand = plus([smash ? clamp(x, -30, 68) : way * far, -h, clamp(z, hit.r[2] + (smash ? 5 : -6), hit.r[2] + 22)], shaft(turned), -HEAD_AT);
  if (smash) {
    hand[1] = clamp(hand[1], hit.r[1] - 6 + leap, hit.r[1] + 14);
    leap += Math.max(0, hand[1] - hit.r[1]); // to a lower ball the jump is lower, and the arm as long
  }
  if (!smash) {
    const [dx, dy, dz] = short_of(plus(plus(hit.chest, chest), [0, leap]), hit.twist, hand), down = Math.max(0, dy);
    leap += Math.min(0, dy);
    for (const [joint, k] of [[chest, 1], [hip, 0.65], [out, 0.6], [push, 0.6]]) joint[0] += dx * k;
    for (const [joint, k] of [[chest, 1], [hip, 0.6]]) [joint[1], joint[2]] = [joint[1] + down * k, (joint[2] ?? 0) + dz * k];
  }
  const jump = leap * ramp(LEAP, frame);
  const up = DRIVES.includes(label) ? (body - ramp(RISE, frame)) * (1 - wide) : 0;
  const rest = plus(plus(hand, hit.r, -1), plus(chest, [0, leap]), -1);
  // Feet that come back from a long step leave the ground.
  const back = frame > 11 && frame < 20 ? 6 * wide * Math.sin(((frame - 11) / 9) * Math.PI) : 0;
  const met = {
    ...pose,
    hip: plus(plus(pose.hip, hip, body), [0, -hip[1] * up]), chest: plus(plus(pose.chest, chest, body), [0, -chest[1] * up]),
    fr: plus(plus(pose.fr, out, body), [0, way > 0 ? -back : 0]), fl: plus(plus(pose.fl, push, body), [0, way < 0 ? -back / 2 : 0]),
    r: plus(plus(plus(pose.r, chest, body), rest, arm), [0, -chest[1] * up]),
    l: plus(plus(plus(pose.l, chest, body), [-way * 4, -5, -4], wide * body), [0, -chest[1] * up]),
    // A backhand at full stretch is played with one hand.
    both: (pose.both ?? 0) * (1 - clamp(wide * 1.6 - 0.5, 0, 1) * body),
    turn: pose.turn + (turned.turn - hit.turn) * arm, tip: pose.tip + (turned.tip - hit.tip) * arm,
    head: pose.head + way * 0.1 * wide * body,
  };
  if (jump) for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l']) met[joint] = plus(met[joint], [0, jump]);
  if (jump > 0) for (const foot of ['fr', 'fl']) met[foot][1] = Math.min(met[foot][1], -6.2); // and no lower than the ground
  const need = save && !smash ? how_far({ x: far, h, dive }) * ramp(SAVED[save], frame) : 0;
  return need ? rescue(met, SAVES[save], frame, need, way, { hand, ...turned }) : met;
}

// A shot down the line, or away from the body, goes on after its ball instead of round the body: the hands, from the chest, and the turns.
const LINE = {
  fore: [
    [3, { r: [32, 9, 12], turn: 1.35, tip: 0.4, twist: 0.15, stance: -0.35 }], [4.5, { r: [27, -6, 27], turn: 1.05, tip: 0.9, twist: -0.2, stance: -0.65 }],
    [7, { r: [12, -14, 26], turn: 0.25, tip: 0.2, twist: -0.65, stance: -0.85 }], [10, { r: [-9, -12, 16], turn: -0.65, tip: -0.35, twist: -1, stance: -0.85 }], [14, { r: [-5, 3, 16], turn: -1.1, tip: 0.3, twist: -0.4, stance: -0.25 }],
  ],
  // The long arm goes far out after the ball first, and then sweeps down round the body.
  fore_wide: [
    [3, { r: [32, 9, 12], turn: 1.35, tip: 0.4, twist: 0.15, stance: -0.35 }], [4.5, { r: [27, -3, 28], turn: 1.15, tip: 1.1, twist: -0.25, stance: -0.75 }],
    [7, { r: [10, -4, 31], turn: 0.3, tip: 1.5, twist: -0.8, stance: -1 }], [10, { r: [-18, 9, 9], turn: -1.8, tip: -0.4, twist: -1.3, stance: -1 }], [14, { r: [-9, 6, 14], turn: -1.5, tip: 0.1, twist: -0.6, stance: -0.35 }],
  ],
  back: [
    [3, { r: [-23, 6, 17], turn: -1.5, tip: 0.25, twist: -1.15, stance: -0.75 }], [4.5, { r: [-20, -6, 22], turn: -0.95, tip: 0.8, twist: -0.95, stance: -0.65 }],
    [7, { r: [-13, -21, 20], turn: -0.4, tip: 0.6, twist: -0.75, stance: -0.5 }], [10, { r: [-4, -20, 21], turn: -0.1, tip: 0.4, twist: -0.45, stance: -0.3 }], [14, { r: [8, 2, 18], turn: -0.1, tip: 0.4, twist: 0, stance: 0 }],
  ],
  back2: [
    [3, { r: [-21, 7, 16], turn: -1.5, tip: 0.3, twist: -0.95, stance: -0.45 }], [4.5, { r: [-17, -4, 23], turn: -0.95, tip: 0.9, twist: -0.65, stance: -0.2 }],
    [7, { r: [-9, -15, 25], turn: -0.3, tip: 0.8, twist: -0.3, stance: 0 }], [10, { r: [1, -14, 24], turn: 0.1, tip: 0.5, twist: 0, stance: 0.1 }], [14, { r: [5, 3, 19], turn: 0, tip: 0.4, twist: 0.2, stance: 0.1 }],
  ],
};
const ALONG = [[3, 0], [4.5, 1], [10, 1], [14, 0.6], [18, 0]];
// aim is as in follow. A shot across the court keeps its own finish.
// So does a ball that comes at the body, which is only blocked. x is where it is met.
export function straight(pose, name, frame, aim, x = 99) {
  const [label, style] = name.split('_'), keys = style === 'lasso' || style === 'cut' || style === 'volley' ? null : LINE[name] ?? LINE[label];
  const k = keys ? ramp(ALONG, frame) * clamp(Math.max(1 + (label === 'fore' ? aim : -aim) / 0.45, (30 - Math.abs(x)) / 12), 0, 1) : 0;
  if (!k) return pose;
  const at = (part) => ramp(keys.map(([when, key]) => [when, key[part]]), frame), r = plus(pose.chest, at('r'));
  const to = { r, turn: at('turn'), tip: at('tip'), twist: at('twist'), stance: at('stance') }, out = { ...pose };
  if (pose.both) to.l = between(pose.l, plus(r, shaft(to), 6.4), Math.min(1, pose.both));
  for (const part in to) out[part] = between(part === 'stance' ? stance_of(pose) : pose[part], to[part], k);
  return out;
}

// How much of the body, and of the arms, is turned to where the shot goes at each frame of a stroke.
// The hips point there first. The arms swing from the other side of that line, meet the ball where it is, and go on along the line.
const HIPS = [[1, 0.6], [3, 0.85], [4, 0.95], [7, 1], [11, 0.8], [18, 0]], SHOULDERS = [[1, 0.5], [3, 0.6], [4.8, 0.85], [7, 1], [11, 0.9], [18, 0]], ARMS = [[1, 0.7], [3, 0], [5.5, 0.5], [8, 0.65], [11, 0.5], [17, 0]];
// A serve or a smash goes after its ball at once, where it really flies: aim makes more of its direction than there is.
export const AIM = 1.6;
const AFTER = [[1, 0.7], [3, 0], [4, 1 / AIM], [6, 1 / AIM], [8, 0.65], [11, 0.5], [17, 0]];
const FACING = [[1, 0.7], [3, 0.3], [4.5, 0]]; // how much the body still faces the way the ball came from

// Turns a stroke to where its shot is meant to go, and then went, and before the hit also to where the ball comes from.
// aim and from are these directions: 0 is straight ahead, and they grow towards the racket's side.
// In a save it is the arm that turns, as the legs are stretched out.
export function follow(pose, frame, aim, from = 0, over = false) {
  return stretched(aim || from ? turned_to(pose, frame, aim, from, over) : pose, frame, aim);
}

// Right after the hit the arm goes on after the ball, and does not fold up in front of the chest.
const LONG = 22, AFTER_HIT = [[3, 0], [5, 1], [6.5, 1], [10, 0]];
function stretched(pose, frame, aim) {
  const k = ramp(AFTER_HIT, frame) * (1 - Math.min(1, pose.both ?? 0)) * (1 - (pose.saved ?? 0));
  if (!k) return pose;
  const { r, chest, twist } = pose, short = Math.max(0, LONG - Math.hypot(...plus(r, plus(chest, [11.4 * Math.cos(twist), 1.6, -11.4 * Math.sin(twist)]), -1)));
  return short ? { ...pose, r: plus(r, [Math.sin(aim / AIM), 0, Math.cos(aim / AIM)], 1.3 * short * k) } : pose;
}

function turned_to(pose, frame, aim, from, over) {
  const { saved = 0 } = pose;
  const facing = from * ramp(FACING, frame);
  const [hips, shoulders, arms] = [[HIPS, 1 - 0.7 * saved], [SHOULDERS, 1 - 0.3 * saved], [ARMS, 1 + 0.5 * saved]].map(([points, k]) => k * (aim * ramp(points === ARMS && over ? AFTER : points, frame) + (points === ARMS ? 0 : facing)));
  const [s, c] = [Math.sin(arms), Math.cos(arms)];
  const round = ([x, y, z = 0]) => [x * c + z * s, y, z * c - x * s];
  const chest = plus(pose.chest, [7 * shoulders, 0, 0]);
  const hand = (to) => plus(plus(round(plus(to, pose.chest, -1)), pose.chest), [7 * arms, 0, 0]);
  // The racket goes round with the arm.
  const [x, y, z] = round(shaft(pose)), turn = Math.atan2(x, -y);
  return {
    ...pose, ...(over && { faces: aim / AIM }), hip: plus(pose.hip, [3.5 * hips, 0, 0]), chest, r: hand(pose.r), l: hand(pose.l),
    stance: stance_of(pose) + 0.8 * hips, twist: pose.twist + shoulders,
    turn: turn + Math.round((pose.turn - turn) / (2 * Math.PI)) * 2 * Math.PI, tip: z / Math.hypot(x, y),
  };
}

// How much of a save a ball needs, from 0 to 1: only one far to the side that is not too high, or a dive.
export const how_far = ({ x, h, dive }) => dive ? 1 : clamp((Math.abs(x) - 74) / 12, 0, 1) * clamp((92 - h) / 14, 0, 1);

function rescue(pose, sides, frame, need, way, { hand, turn, tip }) {
  const keys = sides[way > 0 ? 'fore' : 'back'], arm = ramp(REACH, frame);
  const at = (joint) => ramp(keys.map(([when, key]) => [when, key[joint] ?? 0]), frame);
  const aside = ([x, y, z]) => [x * way, y, z];
  // The body goes on towards a ball that is out of the arm's reach.
  const [, there] = keys.find(([when]) => when === 3), miss = short_of(aside(there.chest), way * there.twist, hand), k = ramp(LUNGES, frame);
  const chest = plus(aside(at('chest')), miss, k), [out, push] = ['out', 'push'].map((foot) => plus(aside(at(foot)), [miss[0], 0, 0], 0.5 * k));
  const body = {
    ...pose, hip: plus(aside(at('hip')), miss, 0.6 * k), chest, fr: out, fl: push,
    r: between(plus(chest, aside(at('hand'))), hand, arm), l: plus(chest, aside(at('free'))),
    turn: between(way * at('turn'), turn, arm), tip: between(at('tip'), tip, arm),
    twist: way * at('twist'), stance: way * at('stance'), head: way * at('lean'), dip: 0, prone: at('prone'),
  };
  return { ...blend(pose, body, need), both: (pose.both ?? 0) * (1 - need), effort: true, saved: need };
}

// The racket's hand on its way from a to b, round the front of the chest and not through it.
export function round_front(a, b, chest, k) {
  const [[from, near], [to, far]] = [a, b].map((hand) => {
    const [x, , z] = plus(hand, chest, -1), angle = Math.atan2(z, x);
    return [angle < -Math.PI / 2 ? angle + 2 * Math.PI : angle, Math.hypot(x, z)]; // 0 is to the racket's side, and it grows over the front
  });
  const angle = between(from, to, k), out = between(near, far, k);
  return [chest[0] + out * Math.cos(angle), between(a[1], b[1], k), chest[2] + out * Math.sin(angle)];
}

// A player who waits or runs turns the shoulders and takes the racket back before the ball is there. ready is from -1, the backhand, to 1.
// over is how sure it is that the ball comes down from above, for which the free hand points at it. For a volley the racket goes back only a little.
export function prepare(pose, ready, backhand, over = 0, volley = 0) {
  const k = Math.min(1, Math.abs(ready)) * (volley && !over ? 0.55 : 0.95);
  if (k < 0.02) return pose;
  const side = { ...base, ...LOADED[ready > 0 ? 'fore' : backhand] };
  const to = blend(blend(side, { ...side, ...TRAILED[ready > 0 ? 'fore' : 'back'] }, volley ? 0 : pose.stride ?? 0), { ...base, ...LOADED.smash }, over);
  // On the run the hips stay with the legs.
  const moved = plus(pose.chest, to.chest, -1), stance = between(stance_of(pose), between(Math.sign(ready), 1, over) * 0.55, k * (1 - (pose.stride ?? 0)));
  const out = { ...pose, stance, both: (to.both ?? 0) * k, chin: between(pose.chin, 0.5, k * over) };
  out.l = between(pose.l, plus(to.l, moved), k);
  out.r = round_front(pose.r, plus(to.r, moved), pose.chest, k);
  for (const part of ['turn', 'tip', 'dip', 'grip', 'tuck']) out[part] = between(pose[part] ?? 0, to[part] ?? 0, k);
  out.twist = clamp(between(pose.twist, to.twist, k), stance - 1.3, stance + 1.3);
  return out;
}

// Each part of a stroke on its own, as ramp takes it.
const tracks = memo((label) => {
  const keys = STROKES[label].map(([at, key]) => [at, { ...base, ...key, stance: stance_of({ ...base, ...key }) }]);
  return [...new Set(keys.flatMap(([, key]) => Object.keys(key)))].map((part) => [part, keys.map(([at, key]) => [at, key[part] ?? 0])]);
});

// The pose at a frame of an animation, which may lie between two steps. time counts steps, for a player who stands still.
// heading is the direction of a run, if it is known.
export function pose_at(label, frame, time = 0, heading = null) {
  const breath = Math.sin(time / 13);
  if (label === 'right' || label === 'left') return run(frame, heading ?? (label === 'right' ? 1 : -1) * (Math.PI / 2));
  if (label === 'wait') {
    const sway = Math.sin(time / 3.6), down = Math.abs(sway) * 1.8;
    const [x, , z] = READY.chest;
    return {
      ...READY, hip: [sway * 2.2, READY.hip[1] + down, READY.hip[2]], chest: [x + sway * 2.6, READY.chest[1] + down, z], fr: [READY.fr[0], -6.2 - 2.4 * Math.max(0, -sway), 3], fl: [READY.fl[0], -6.2 - 2.4 * Math.max(0, sway), -3],
      r: [READY.r[0] + sway * 2.6, READY.r[1] + down, READY.r[2]], l: [READY.l[0] + sway * 2.6, READY.l[1] + down, READY.l[2]],
    };
  }
  if (label === 'serve') return { ...base, ...STROKES.toss[0][1] };
  if (CHEERS[label]) return cheer(CHEERS[label], frame, time);
  // The head shakes slowly, and the weight goes from foot to foot.
  if (label === 'lose') {
    const sway = Math.sin(time / 16), no = Math.sin(time / 5) * Math.max(0, Math.sin(time / 32));
    return { ...LOSE, hip: [4 * sway, -40.5], chest: [5 * sway, LOSE.chest[1] - breath * 1.2, 5], r: [20 + 5 * sway, -41, 9 + 2 * sway], l: [-13 + 5 * sway, -38, 4 - 3 * sway], twist: 0.3 * no, head: LOSE.head + 0.2 * no };
  }
  if (label === 'win') {
    const pump = Math.sin(time / 12), rise = 1 + 1.5 * pump;
    return { ...PROUD, head: 0.05, hip: [0, -43 - rise * 0.6], chest: [0, -66 - rise], r: [23, -46 - rise, 11 + 2 * pump], l: [-20, -88 - 7 * pump - rise, 9], twist: 0.15 * pump };
  }
  const keys = STROKES[label];
  if (!keys) return { ...STAND, hip: [0, -43 - breath * 0.25], chest: [0, -66 - breath * 0.5], r: [24, -62 - breath * 0.5, 9], l: [-13, -46 - breath * 0.4, 2], turn: 0.16 + Math.sin(time / 17) * 0.03 };
  return Object.fromEntries(tracks(label).map(([part, points]) => [part, ramp(points, frame)]));
}
