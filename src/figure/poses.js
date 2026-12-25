// How the players stand and move, as joints for src/figure/hero.js, in the player's own frame: x grows towards the racket's side,
// y = 0 is the ground and z goes the way they face, so that one set serves both ends of the court. The frames are those of the original's
// animations, so a drawing is always in step with the match. Drawing only.
import { clamp } from '../util.js';

const base = {
  hip: [0, -43], chest: [0, -66], // the middle of the hips and of the shoulders
  fr: [6.4, -6.2], fl: [-9.4, -6.2], // the ankles, on the racket's side and on the other
  r: [24, -62, 9], l: [-13, -46, 2], turn: 0.16, // the racket hand, the free hand, and how far the racket is turned from upright
  tip: 0.18, // how far the racket leans ahead
  twist: 0, // how far the shoulders are turned to the racket's side
  head: 0, // how far the head leans
  chin: 0.12, // how far the face is lifted
  nod: 0, // how far the head hangs
};
const STAND = { ...base, akimbo: true, twist: -0.12 };
const CHEER = { ...base, r: [23, -89, 5], l: [-18.5, -72, 9], turn: 0.3, head: 0.05 };
const READY = { ...base, hip: [0, -38.5, -3], chest: [0, -59.5, 7], fr: [14, -6.2, 3], fl: [-14, -6.2, -3], r: [6, -48, 21], l: [-3, -52, 24], turn: -0.7, tip: 0.6 };

// [frame, pose] in order. The strokes meet the ball at frame 3. back is a backhand with one hand, and back2 with both.
const LAND = { hip: [0, -36, -1], chest: [0, -57, 6], fr: [16, -6.2, 2], fl: [-15, -6.2, -1] };
const STROKES = {
  fore: [
    [1, { hip: [4, -36], chest: [6, -57, -1], fr: [17, -6.2, -7], fl: [-9, -8, 9], r: [22, -52, -17], l: [9, -62, 19], turn: 2.2, tip: -0.75, twist: 1.4, stance: 0.8, head: -0.06 }],
    [3, { hip: [1, -42], chest: [1, -65, 5], fr: [13, -10, -8], fl: [-11, -6.2, 6], r: [29, -57, 16], l: [-15, -62, 8], turn: 1.45, tip: 0.25, twist: 0.1, stance: 0.1, head: 0.05 }],
    [4.5, { hip: [-1, -46], chest: [-2, -69, 6], fr: [12, -14, -12], fl: [-10, -10, 5], r: [12, -76, 26], l: [-20, -60, -1], turn: 0.4, tip: 0.6, twist: -0.6, stance: -0.3 }],
    [7, { hip: [-2, -47], chest: [-5, -70, 5], fr: [7, -20, -17], fl: [-11, -9, 6], r: [-17, -82, 10], l: [-21, -58, -7], turn: -1.4, tip: -0.6, twist: -1.25, stance: -0.8 }],
    [10, { hip: [-2, -38], chest: [-5, -60, 5], fr: [9, -8, 10], fl: [-14, -6.2, -3], r: [-20, -70, 3], l: [-18, -52, -5], turn: -2.1, tip: -0.8, twist: -1.35, stance: -0.7 }],
    [14, { ...LAND, r: [-6, -54, 18], l: [-13, -48, 13], turn: -1.2, tip: 0.3, twist: -0.4 }],
    [18, READY],
  ],
  back: [
    [1, { hip: [-4, -36], chest: [-6, -57, 1], fr: [-1, -6.2, 12], fl: [-16, -6.2, -8], r: [-20, -48, -4], l: [-20, -58, -8], turn: -2.3, tip: -0.65, twist: -1.55, stance: -1.1, head: 0.05 }],
    [3, { hip: [-1, -40], chest: [-3, -63, 5], fr: [3, -6.2, 12], fl: [-15, -9, -8], r: [-18, -56, 21], l: [-21, -62, -6], turn: -1.45, tip: 0.25, twist: -0.8, stance: -0.7, head: -0.05 }],
    [4.5, { hip: [0, -44], chest: [-1, -67, 4], fr: [5, -7, 11], fl: [-15, -13, -12], r: [4, -78, 26], l: [-23, -62, -13], turn: -0.2, tip: 0.5, twist: -0.1, stance: -0.4 }],
    [7, { hip: [1, -46], chest: [2, -69, 2], fr: [7, -8, 9], fl: [-13, -17, -16], r: [28, -93, 9], l: [-25, -64, -15], turn: 0.5, tip: -0.3, twist: 0.5, stance: 0, chin: 0.25 }],
    [10, { hip: [1, -42], chest: [3, -65, 1], fr: [9, -6.2, 7], fl: [-13, -9, -10], r: [31, -88, 2], l: [-24, -58, -12], turn: 1, tip: -0.5, twist: 0.6, stance: 0.1 }],
    [14, { ...LAND, r: [18, -54, 15], l: [-12, -49, 14], turn: 0.3, tip: 0.3, twist: 0.3 }],
    [18, READY],
  ],
  back2: [
    [1, { hip: [-4, -35], chest: [-6, -56, 1], fr: [-1, -6.2, 12], fl: [-16, -6.2, -8], r: [-20, -46, -5], l: [-21, -52, -7], both: 1, turn: -2.3, tip: -0.6, twist: -1.55, stance: -1.1, head: 0.04 }],
    [3, { hip: [0, -40], chest: [-1, -62, 5], fr: [3, -6.2, 12], fl: [-14, -10, -8], r: [-13, -54, 21], l: [-15, -57, 19], both: 1, turn: -1.5, tip: 0.3, twist: -0.4, stance: -0.5, head: -0.05 }],
    [4.5, { hip: [1, -45], chest: [0, -67, 5], fr: [5, -9, 11], fl: [-12, -14, -11], r: [5, -70, 26], l: [2, -73, 24], both: 1, turn: -0.4, tip: 0.6, twist: 0.4, stance: 0 }],
    [7, { hip: [2, -46], chest: [2, -69, 3], fr: [7, -8, 9], fl: [-8, -18, -15], r: [19, -84, 9], l: [15, -86, 9], both: 1, turn: 0.9, tip: -0.7, twist: 1.2, stance: 0.6, head: 0.03 }],
    [10, { hip: [2, -39], chest: [4, -61, 3], fr: [11, -6.2, 3], fl: [-11, -8, 7], r: [19, -78, 0], l: [15, -80, 1], both: 1, turn: 1.4, tip: -1, twist: 1.35, stance: 0.8 }],
    [14, { ...LAND, r: [12, -55, 17], l: [5, -57, 17], both: 0.5, turn: 0.1, tip: 0.2, twist: 0.4 }],
    [18, READY],
  ],
  smash: [
    [1, { hip: [1, -45, 3], chest: [5, -67, -4], fr: [9, -10, -6], fl: [-9, -7, 5], r: [20, -76, -16], l: [-13, -97, 9], turn: 2.7, tip: -0.7, twist: 1, stance: 0.8, head: 0.1, chin: 0.5 }],
    [3, { hip: [0, -57, 1], chest: [-1, -80, 5], fr: [10, -21, -14], fl: [-8, -20, -3], r: [12, -108, 12], l: [-15, -72, 14], turn: 0.05, tip: 0.3, twist: 0, stance: 0.2, head: 0.1, chin: 0.4 }],
    [5, { hip: [-1, -54, -4], chest: [-5, -73, 9], fr: [12, -25, -19], fl: [-8, -17, 7], r: [-3, -78, 30], l: [-14, -58, 10], turn: -0.9, tip: 1.1, twist: -0.7, stance: -0.3, chin: 0.1 }],
    [8, { hip: [-2, -38, -2], chest: [-7, -56, 11], fr: [9, -22, -20], fl: [-8, -6.2, 9], r: [-21, -42, 13], l: [-16, -48, 4], turn: -2.6, tip: 0.4, twist: -1.15, stance: -0.6 }],
    [12, { ...LAND, r: [-12, -46, 17], l: [-14, -49, 12], turn: -1.9, tip: 0.3, twist: -0.6 }],
    [17, READY],
  ],
  toss: [
    [1, { hip: [0, -42], chest: [-1, -65], fr: [8, -6.2, -4], fl: [-10, -6.2, 4], r: [8, -50, 16], l: [-3, -50, 18], turn: -0.7, tip: 0.6, twist: 0.5 }],
    [4, { hip: [2, -39], chest: [3, -61.5], fr: [9, -6.2, -5], fl: [-10, -6.2, 5], r: [23, -48, -8], l: [-11, -66, 18], turn: 2.3, tip: -0.4, twist: 0.9, chin: 0.25 }],
    [8, { hip: [-1, -36, 5], chest: [4, -57, -3], fr: [6, -8, -5], fl: [-10, -7, 5], r: [23, -68, -13], l: [-12, -88, 10], turn: 0.4, tip: -0.5, twist: 1.05, stance: 0.8, head: 0.12, chin: 0.55 }],
  ],
};
// How some players finish. Each starts and meets the ball as the stroke it comes from.
const finish = (label, ...keys) => [...STROKES[label].slice(0, 2), ...keys, ...STROKES[label].slice(-2)];
// The racket whips up and round over the head.
STROKES.fore_lasso = finish('fore',
  [4.5, { hip: [-1, -45], chest: [-1, -68, 4], fr: [12, -12, -11], fl: [-11, -9, 6], r: [19, -92, 21], l: [-21, -62, 2], turn: 0.5, tip: 0.3, twist: -0.3, stance: -0.2, chin: 0.2 }],
  [7, { hip: [0, -44], chest: [2, -67, 0], fr: [11, -13, -13], fl: [-12, -7, 7], r: [7, -103, 5], l: [-23, -64, 2], turn: -1.35, tip: -0.5, twist: -0.45, stance: -0.3, chin: 0.3 }],
  [10, { hip: [1, -40], chest: [4, -62, 0], fr: [11, -7, -6], fl: [-13, -6.2, 5], r: [15, -96, -4], l: [-22, -56, 4], turn: -2.2, tip: -1.1, twist: -0.1, stance: -0.2, chin: 0.2 }]);
// Both feet off the ground, with everything thrown at the ball.
STROKES.fore_jump = finish('fore',
  [4.5, { hip: [-1, -55], chest: [-2, -78, 7], fr: [12, -25, -16], fl: [-9, -20, 5], r: [10, -84, 27], l: [-24, -72, -3], turn: 0.2, tip: 0.6, twist: -0.8, stance: -0.4 }],
  [7, { hip: [-3, -56], chest: [-6, -79, 6], fr: [8, -33, -20], fl: [-11, -19, 8], r: [-21, -86, 9], l: [-24, -66, -10], turn: -1.7, tip: -0.7, twist: -1.5, stance: -1 }],
  [10, { hip: [-3, -36], chest: [-6, -57, 7], fr: [10, -10, 13], fl: [-15, -6.2, -4], r: [-22, -62, 2], l: [-19, -50, -7], turn: -2.3, tip: -0.7, twist: -1.5, stance: -0.8 }]);
STROKES.back2_jump = finish('back2',
  [4.5, { hip: [1, -54], chest: [0, -76, 6], fr: [6, -20, 11], fl: [-12, -25, -13], r: [6, -80, 26], l: [3, -83, 24], both: 1, turn: -0.3, tip: 0.6, twist: 0.5, stance: 0.1 }],
  [7, { hip: [3, -55], chest: [4, -78, 4], fr: [8, -18, 8], fl: [-8, -32, -18], r: [21, -91, 6], l: [17, -93, 6], both: 1, turn: 1.1, tip: -0.8, twist: 1.4, stance: 0.9 }],
  [10, { hip: [3, -36], chest: [5, -57, 5], fr: [12, -6.2, 2], fl: [-12, -9, 9], r: [20, -72, -1], l: [16, -74, 0], both: 1, turn: 1.5, tip: -1, twist: 1.45, stance: 0.9 }]);
// A long arm that swings all the way round, far from the body.
STROKES.fore_wide = finish('fore',
  [4.5, { hip: [0, -43], chest: [1, -66, 5], fr: [13, -9, -9], fl: [-10, -7, 6], r: [21, -72, 24], l: [-25, -70, 6], turn: 0.9, tip: 0.6, twist: -0.4, stance: -0.1 }],
  [7, { hip: [-1, -44], chest: [-3, -67, 4], fr: [11, -12, -13], fl: [-11, -8, 6], r: [-22, -72, 21], l: [-27, -74, -5], turn: -1.3, tip: 0.1, twist: -1.1, stance: -0.5 }],
  [10, { hip: [-1, -39], chest: [-3, -61, 5], fr: [12, -7, 3], fl: [-14, -6.2, -3], r: [-30, -62, 4], l: [-25, -62, -4], turn: -1.7, tip: -0.7, twist: -1.3, stance: -0.6 }]);
// The body in a save at full stretch, with x towards the ball. out is the foot on that side and push the other one.
// hand and free are how far the racket's hand and the other one are from the chest.
const SAVES = {
  slide: [
    [1, { hip: [10, -33], chest: [19, -54, 5], out: [30, -6.2, 3], push: [-12, -7, -5], hand: [24, 8, 4], free: [-22, -6, -4] }],
    [3, { hip: [20, -21], chest: [33, -41, 6], out: [55, -6.2, 5], push: [-15, -5.4, -7], hand: [26, 14, 6], free: [-24, -12, -6] }],
    [8, { hip: [24, -18.5], chest: [32, -40, 5], out: [58, -6.2, 5], push: [-11, -5, -8], hand: [22, -10, 10], free: [-24, -6, 0] }],
    [12, { hip: [18, -28], chest: [23, -50, 6], out: [40, -6.2, 4], push: [-6, -6.2, -5], hand: [12, 4, 16], free: [-14, 8, 12] }],
  ],
  dive: [
    [1, { hip: [12, -36], chest: [25, -53, 5], out: [20, -7, 3], push: [-10, -13, -7], hand: [24, 8, 4], free: [-12, 4, 10] }],
    [3, { hip: [18, -36], chest: [39, -45, 6], out: [-9, -23, -5], push: [-16, -34, -9], hand: [27, 8, 5], free: [8, 14, 14] }],
    [5.5, { hip: [25, -17], chest: [47, -19, 6], out: [-5, -14, -4], push: [-11, -26, -8], hand: [27, 6, 5], free: [10, 11, 13] }],
    [8.5, { hip: [28, -8.5], chest: [50, -10.5, 6], out: [-7, -5, -4], push: [-9, -13, -8], hand: [25, 2, 6], free: [6, 4, 14] }],
    [12, { hip: [23, -17], chest: [36, -35, 8], out: [32, -6.2, 13], push: [-7, -4.6, -8], hand: [14, 16, 14], free: [2, 28, 14] }],
    [15.5, { hip: [12, -31], chest: [16, -52, 8], out: [24, -6.2, 5], push: [-9, -6.2, -4], hand: [-4, 6, 16], free: [-10, 4, 18] }],
  ],
};
const SAVED = [[1, 0.6], [3, 1], [12, 1], [19.5, 0]]; // how much of a save there is at each frame

// The racket up and back, before the ball is there: the start of the loop that the stroke swings through.
const LOADED = {
  fore: { chest: [5, -58, 0], r: [23, -71, -13], l: [11, -62, 19], turn: 0.5, tip: -0.7, twist: 1.45 },
  back: { chest: [-5, -58, 1], r: [-17, -62, -3], l: [-19, -66, -4], both: 0.7, turn: -1, tip: -0.7, twist: -1.5 },
  back2: { chest: [-5, -57, 1], r: [-20, -60, -4], l: [-20, -64, -4], both: 1, turn: -1.2, tip: -0.7, twist: -1.5 },
};
const FIST = { ...base, r: [20, -44, 6], l: [-12, -70, 15], turn: 1.9, tip: 0.3, twist: -0.25, happy: true };
const LOW = { ...base, hip: [0, -19, -4], chest: [0, -41, 3], fr: [8, -6.2], fl: [-8, -6.2], r: [11, -27, 14], l: [-11, -27, 14], squat: 0.75 };
const SEATED = { ...base, hip: [0, -26, -2], chest: [0, -48, 0], fr: [6, -8, 16], fl: [-6, -8, 16], r: [8, -29, 13], l: [-8, -29, 13] };
export const CREW = {
  kid: LOW,
  umpire: SEATED,
};
const LOSE = { ...base, hip: [0, -41], chest: [0, -62.5], fr: [7, -6.2], fl: [-7, -6.2], r: [14, -40, 3], l: [-13, -39, 4], turn: 2.8, tip: 0.25, nod: 0.7, head: 0.06, sad: true };
const RUN = 13; // frames of a full stride of both legs

const between = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * k));
export const stance_of = ({ stance, twist }) => stance ?? twist * 0.4; // how far the hips are turned
// How far the head turns with the shoulders by itself, and the turn of its own that makes it look at `angle`.
export const FOLLOWS = 0.35;
export const gaze_at = (angle, { twist }, left) => clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1) * (left ? 1 : -1) - twist * FOLLOWS;
export function blend(from, to, k) {
  const pose = { ...to };
  for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l', 'turn', 'tip', 'twist', 'head', 'chin', 'nod']) pose[joint] = between(from[joint], to[joint], k);
  pose.stance = between(stance_of(from), stance_of(to), k);
  for (const more of ['way', 'stride', 'both']) if (from[more] || to[more]) pose[more] = between(from[more] ?? 0, to[more] ?? 0, k);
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
  const swing = Math.cos(phase), k = (way + 1) / 2;
  const arm = (left, right) => between(left, right, k);
  return {
    ...base, hip: [0, -37 - bounce], chest: [way * 10, -57.5 - bounce, 5 * Math.abs(ahead) + 5 * ahead], fr: leg(phase, 4), fl: leg(phase + Math.PI, -4), way, stride: 1,
    r: arm([2 + 9 * swing, -49 - bounce - 3 * swing, 15], [30 + 6 * swing, -51 - bounce - 4 * swing, 5]), l: arm([-28 + 10 * swing, -52 - bounce - 5 * swing, 4], [2 + 14 * swing, -48 - bounce - 6 * swing, 13]),
    turn: arm(-0.1 + 0.12 * swing, 0.95 + 0.1 * swing), tip: 0.3, twist: way * 0.85, stance: way * 1.1, gaze: -way * 0.35, head: way * 0.08,
  };
}

const plus = (a, b, k = 1) => [0, 1, 2].map((i) => (a[i] ?? 0) + (b[i] ?? 0) * k);
// A value at a frame, from [frame, value] in order.
function ramp(points, frame) {
  const next = points.findIndex(([at]) => at >= frame);
  if (next <= 0) return points.at(next)[1];
  const [[from, a], [to, b]] = [points[next - 1], points[next]];
  return between(a, b, (frame - from) / (to - from));
}

export const HEAD_AT = 39.6; // from the hand to the middle of the strings
const shaft = ({ turn, tip }) => {
  const long = Math.hypot(1, tip);
  return [Math.sin(turn) / long, -Math.cos(turn) / long, tip / long];
};
// The two ends of the strings, for the trail of a swing.
export const strings = (pose) => [22, 57].map((up) => plus(pose.r, shaft(pose), up));

// How much of the lunge, and of the arm's own reach, there is at each frame of a stroke.
const BODY = [[1, 0.6], [3, 1], [6, 1], [8, 0.85], [11, 0.5], [15, 0.12], [18, 0]];
const ARM = [[1, 0.45], [3, 1], [5, 0.5], [7.5, 0.15], [11, 0]];

// Bends a stroke so that the racket meets the ball at (x, z), h above the ground: a long step for a wide ball, bent knees for a
// low one, a hop for a high one, and room for the arm when it comes at the body.
export function meet(pose, label, frame, { x, h, z, save = null }) {
  const smash = label === 'smash', way = label.startsWith('fore') || smash ? 1 : -1;
  const body = ramp(BODY, frame), arm = ramp(ARM, frame);
  const hit = { ...base, ...STROKES[label].find(([at]) => at === 3)[1] };
  const far = Math.max(0, x * way);
  const wide = smash ? 0 : clamp((far - 52) / 42, 0, 1), tight = smash ? 0 : clamp((42 - far) / 42, 0, 1);
  const low = smash ? 0 : 0.8 * clamp((44 - h) / 34, 0, 1), high = smash ? 0 : clamp((h - 88) / 45, 0, 1);
  const lift = -9 * high, side = smash ? clamp((x - 16) * 0.35, -9, 12) : 0;
  const hip = [way * ((way > 0 ? 14 : 20) * wide - 3 * tight) + side * 0.6, 9 * wide + 9 * low * (1 - 0.4 * wide) + lift];
  const chest = [way * (23 * wide - 7 * tight) + side, 12 * wide + 12 * low * (1 - 0.4 * wide) + lift, 5 * low + 3 * wide];
  // The outer foot steps to a ball on the forehand. On the backhand the racket's foot crosses over in front.
  const out = way > 0 ? [28 * wide, lift, -2 * wide] : [-47 * wide, lift, wide];
  const push = way > 0 ? [2 * wide, lift - 3 * wide, -4 * wide] : [13 * wide, lift - 3 * wide, -5 * wide];

  // What is left between the racket and the ball is for the arm and the wrist.
  const turned = { turn: hit.turn + (smash ? 0 : way * clamp((58 - h) / 75, -0.6, 0.45)), tip: hit.tip };
  const hand = plus([smash ? clamp(x, -30, 55) : way * far, -h, clamp(z, hit.r[2] - 6, hit.r[2] + 22)], shaft(turned), -HEAD_AT);
  if (smash) hand[1] = clamp(hand[1], hit.r[1] - 6, hit.r[1] + 14);
  const rest = plus(plus(hand, hit.r, -1), chest, -1);
  // Feet that come back from a long step leave the ground.
  const back = frame > 11 && frame < 20 ? 6 * wide * Math.sin(((frame - 11) / 9) * Math.PI) : 0;
  const met = {
    ...pose,
    hip: plus(pose.hip, hip, body), chest: plus(pose.chest, chest, body),
    fr: plus(plus(pose.fr, out, body), [0, way > 0 ? -back : 0]), fl: plus(plus(pose.fl, push, body), [0, way < 0 ? -back / 2 : 0]),
    r: plus(plus(pose.r, chest, body), rest, arm),
    l: plus(plus(pose.l, chest, body), [-way * 4, -5, -4], wide * body),
    // A backhand at full stretch is played with one hand.
    both: (pose.both ?? 0) * (1 - clamp(wide * 1.6 - 0.5, 0, 1) * body),
    turn: pose.turn + (turned.turn - hit.turn) * arm,
    head: pose.head + way * 0.1 * wide * body,
  };
  const need = save && !smash ? how_far({ x: far, h }) * ramp(SAVED, frame) : 0;
  return need ? rescue(met, SAVES[save], frame, need, way, { hand, ...turned }, arm) : met;
}

// How much of a save a ball needs, from 0 to 1: only one far to the side that is not too high.
export const how_far = ({ x, h }) => clamp((Math.abs(x) - 74) / 12, 0, 1) * clamp((92 - h) / 14, 0, 1);

function rescue(pose, keys, frame, need, way, { hand, turn, tip }, arm) {
  const next = keys.findIndex(([at]) => at >= frame);
  const [[from, a], [to, b]] = next <= 0 ? [keys.at(next), keys.at(next)] : [keys[next - 1], keys[next]];
  const at = (joint) => between(a[joint], b[joint], to > from ? (frame - from) / (to - from) : 0);
  const aside = ([x, y, z]) => [x * way, y, z];
  const chest = aside(at('chest')), [out, push] = [aside(at('out')), aside(at('push'))];
  const body = {
    ...pose, hip: aside(at('hip')), chest, fr: way > 0 ? out : push, fl: way > 0 ? push : out,
    r: between(plus(chest, aside(at('hand'))), hand, arm), l: plus(chest, aside(at('free'))),
    turn: between(way * 1.5, turn, arm), tip: between(0.2, tip, arm), twist: way * 0.35, stance: way * 0.25, head: way * 0.5,
  };
  return { ...blend(pose, body, need), both: (pose.both ?? 0) * (1 - need), effort: true };
}

// A player who waits or runs turns the shoulders and takes the racket back before the ball is there. ready is from -1, the backhand, to 1.
export function prepare(pose, ready, backhand) {
  const k = Math.min(1, Math.abs(ready)) * 0.95;
  if (k < 0.02) return pose;
  const to = { ...base, ...LOADED[ready > 0 ? 'fore' : backhand] };
  const moved = plus(pose.chest, to.chest, -1), stance = stance_of(pose);
  const out = { ...pose, stance, both: (to.both ?? 0) * k };
  for (const hand of ['r', 'l']) out[hand] = between(pose[hand], plus(to[hand], moved), k);
  for (const part of ['turn', 'tip']) out[part] = between(pose[part], to[part], k);
  out.twist = clamp(between(pose.twist, to.twist, k), stance - 1.3, stance + 1.3);
  return out;
}

// The pose at a frame of an animation, which may lie between two steps. time counts steps, for a player who stands still.
// heading is the direction of a run, if it is known.
export function pose_at(label, frame, time = 0, heading = null) {
  const breath = Math.sin(time / 13);
  if (label === 'right' || label === 'left') return run(frame, heading ?? (label === 'right' ? 1 : -1) * (Math.PI / 2));
  if (label === 'wait') {
    const sway = Math.sin(time / 3.6), down = Math.abs(sway) * 1.8;
    const [x, , z] = READY.chest;
    return {
      ...READY, hip: [sway * 2.2, READY.hip[1] + down, READY.hip[2]], chest: [x + sway * 2.6, READY.chest[1] + down, z], fr: [14, -6.2 - 2.4 * Math.max(0, -sway), 3], fl: [-14, -6.2 - 2.4 * Math.max(0, sway), -3],
      r: [6 + sway * 2.6, READY.r[1] + down, READY.r[2]], l: [-3 + sway * 2.6, READY.l[1] + down, READY.l[2]],
    };
  }
  if (label === 'serve') return { ...base, ...STROKES.toss[0][1] };
  if (label === 'fist') {
    const pump = Math.max(0, Math.sin(time / 3.5));
    return { ...FIST, chest: [0, FIST.chest[1] + pump], l: [-12, -70 + 7 * pump, 15] };
  }
  if (label === 'lose') return { ...LOSE, chest: [0, LOSE.chest[1] - breath * 0.6] };
  if (label === 'win') {
    const pump = Math.sin(time / 5), rise = Math.max(0, pump) * 1.6;
    return { ...CHEER, happy: true, hip: [0, -43 - rise * 0.6], chest: [0, -66 - rise], r: [23, -89 - pump - rise, 5], l: [-18.5, -72 - 1.8 * pump - rise, 9] };
  }
  const keys = STROKES[label];
  if (!keys) return { ...STAND, hip: [0, -43 - breath * 0.25], chest: [0, -66 - breath * 0.5], r: [24, -62 - breath * 0.5, 9], l: [-13, -46 - breath * 0.4, 2], turn: 0.16 + Math.sin(time / 17) * 0.03 };
  const next = keys.findIndex(([at]) => at >= frame);
  if (next <= 0) return { ...base, ...keys.at(next)[1] };
  const [[from, a], [to, b]] = [keys[next - 1], keys[next]];
  return blend({ ...base, ...a }, { ...base, ...b }, (frame - from) / (to - from));
}
