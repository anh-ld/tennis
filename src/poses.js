// How the players stand and move, as joints for src/hero.js, in the player's own frame: x grows towards the racket's side,
// y = 0 is the ground and z goes the way they face, so that one set serves both ends of the court. The frames are those of the original's
// animations, so a drawing is always in step with the match. Drawing only.
const base = {
  hip: [0, -43], chest: [0, -66], // the middle of the hips and of the shoulders
  fr: [6.4, -6.2], fl: [-9.4, -6.2], // the ankles, on the racket's side and on the other
  r: [24, -62, 9], l: [-13, -46, 2], turn: 0.16, // the racket hand, the free hand, and how far the racket is turned from upright
  tip: 0.18, // how far the racket leans ahead
  twist: 0, // how far the shoulders are turned to the racket's side
  head: 0, // how far the head leans
};
const STAND = { ...base, akimbo: true, twist: -0.12 }; // a hand on the hip
const CHEER = { ...base, r: [23, -89, 5], l: [-18.5, -72, 9], turn: 0.3, head: 0.05 };
const READY = { ...base, hip: [0, -39.5], chest: [0, -61.5], fr: [13, -6.2], fl: [-13, -6.2], r: [5, -47, 15], l: [-4, -52, 17], turn: -0.75, tip: 0.5 };

// [frame, pose] in order. The strokes meet the ball at frame 3.
const STROKES = {
  fore: [
    [1, { hip: [3, -40], chest: [4, -62], fr: [15, -6.2, -5], fl: [-9, -6.2, 5], r: [27, -58, -9], l: [-6, -62, 17], turn: 1.9, tip: -0.5, twist: 1.1, head: -0.05 }],
    [3, { hip: [1, -41], chest: [1, -64], fr: [14, -6.2, -3], fl: [-13, -6.2, 5], r: [27, -56, 11], l: [-20, -60, 8], turn: 1.45, tip: 0.2, twist: 0.3, head: 0.05 }],
    [5, { hip: [-2, -42], chest: [-3, -65], fr: [14, -7, -4], fl: [-13, -6.2, 5], r: [10, -70, 21], l: [-21, -57, 1], turn: 0.2, tip: 0.4, twist: -0.35 }],
    [7.5, { hip: [-3, -43], chest: [-5, -66], fr: [11, -9, -5], fl: [-12, -6.2, 5], r: [-12, -74, 14], l: [-20, -54, -2], turn: -1.1, tip: -0.2, twist: -0.8 }],
    [11, { hip: [-3, -43], chest: [-5, -66], fr: [10, -8, -4], fl: [-11, -6.2, 4], r: [-15, -75, 9], l: [-19, -52, -2], turn: -1.7, tip: -0.7, twist: -0.9 }],
    [15, { hip: [-2, -42], chest: [-3, -65], fr: [10, -6.2], fl: [-12, -6.2, 2], r: [-7, -62, 15], l: [-14, -52, 6], turn: -1.4, tip: 0, twist: -0.5 }],
    [21, READY],
  ],
  back: [
    [1, { hip: [-3, -39], chest: [-5, -61], fr: [4, -6.2, 6], fl: [-15, -6.2, -4], r: [-18, -55, 9], l: [-20, -57, 5], turn: -1.9, tip: -0.5, twist: -1.2, head: 0.05 }],
    [3, { hip: [-2, -40], chest: [-4, -62], fr: [9, -6.2, 6], fl: [-15, -6.2, -4], r: [-16, -55, 18], l: [-18, -60, 0], turn: -1.45, tip: 0.2, twist: -0.6, head: -0.05 }],
    [5, { hip: [0, -41], chest: [-1, -64], fr: [12, -8, 5], fl: [-14, -6.2, -4], r: [2, -70, 23], l: [-20, -58, -5], turn: -0.2, tip: 0.4, twist: 0.1 }],
    [7.5, { hip: [1, -43], chest: [2, -66], fr: [13, -9, 3], fl: [-12, -6.2, -3], r: [22, -80, 11], l: [-21, -56, -7], turn: 0.7, tip: -0.1, twist: 0.6, head: 0.04 }],
    [11, { hip: [1, -43], chest: [2, -66], fr: [12, -7, 2], fl: [-11, -6.2, -2], r: [27, -76, 2], l: [-19, -54, -5], turn: 1.2, tip: -0.4, twist: 0.7 }],
    [15, { hip: [1, -42], chest: [1, -65], fr: [11, -6.2], fl: [-11, -6.2], r: [19, -60, 12], l: [-12, -52, 9], turn: 0.4, tip: 0.2, twist: 0.3 }],
    [21, READY],
  ],
  smash: [
    [1, { hip: [0, -48], chest: [3, -71], fr: [9, -13, -4], fl: [-8, -9, 4], r: [20, -84, -9], l: [-13, -97, 9], turn: 2.6, tip: -0.7, twist: 0.8, head: 0.08, chin: 0.45 }],
    [3, { hip: [-1, -51], chest: [-2, -74], fr: [9, -17, -6], fl: [-8, -12, 4], r: [13, -101, 7], l: [-17, -72, 10], turn: 0.1, tip: 0.25, twist: 0.1, head: 0.08, chin: 0.45 }],
    [5, { hip: [-2, -48], chest: [-5, -70], fr: [13, -14, -7], fl: [-8, -7, 5], r: [0, -80, 24], l: [-17, -56, 6], turn: -0.7, tip: 1, twist: -0.4, chin: 0.2 }],
    [7.5, { hip: [-2, -41], chest: [-7, -62, 4], fr: [16, -9, -7], fl: [-9, -6.2, 5], r: [-18, -50, 15], l: [-19, -56, 1], turn: -2.5, tip: 0.4, twist: -0.9 }],
    [12, { hip: [-1, -41], chest: [-5, -63], fr: [14, -6.2, -3], fl: [-11, -6.2, 3], r: [-13, -50, 15], l: [-15, -55, 8], turn: -2, tip: 0.3, twist: -0.5 }],
    [17, READY],
  ],
  toss: [
    [1, { hip: [0, -42], chest: [-1, -65], fr: [8, -6.2, -4], fl: [-10, -6.2, 4], r: [8, -50, 16], l: [-3, -50, 18], turn: -0.7, tip: 0.6, twist: 0.5 }],
    [4, { hip: [2, -40], chest: [3, -62.5], fr: [9, -6.2, -4], fl: [-10, -6.2, 4], r: [22, -46, -3], l: [-11, -64, 18], turn: 2.3, tip: -0.3, twist: 0.8, chin: 0.25 }],
    [8, { hip: [-1, -43], chest: [2, -66], fr: [6, -6.2, -4], fl: [-10, -6.2, 4], r: [24, -78, -8], l: [-13, -94, 9], turn: 0.5, tip: -0.35, twist: 0.8, head: 0.1, chin: 0.5 }],
  ],
};
// A player who has just won a point, and is not yet done with it.
const FIST = { ...base, r: [20, -44, 6], l: [-12, -70, 15], turn: 1.9, tip: 0.3, twist: -0.25, happy: true };
// The crew: a ball kid at the back wall with the hands behind the back, one who calls a ball out, one by the net, and the umpire on the chair.
const LOW = { ...base, hip: [0, -19, -4], chest: [0, -41, 3], fr: [8, -6.2], fl: [-8, -6.2], r: [11, -27, 14], l: [-11, -27, 14], squat: 0.75 };
const SEATED = { ...base, hip: [0, -26, -2], chest: [0, -48, 0], fr: [6, -8, 16], fl: [-6, -8, 16], r: [8, -29, 13], l: [-8, -29, 13] };
export const CREW = {
  back: { ...base, fr: [6, -6.2], fl: [-6, -6.2], r: [4, -44, -9], l: [-4, -44, -9] },
  out: { ...base, r: [38, -68, 3], l: [-13, -42, 3] },
  kid: LOW,
  umpire: SEATED,
};
const LOSE = { ...base, hip: [0, -41], chest: [0, -62.5], fr: [7, -6.2], fl: [-7, -6.2], r: [14, -40, 3], l: [-13, -39, 4], turn: 2.8, tip: 0.25, nod: 0.7, head: 0.06, sad: true };
const RUN = 13; // frames of a full stride of both legs

const between = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * k));
export function blend(from, to, k) {
  const pose = { ...to };
  for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l', 'turn', 'tip', 'twist', 'head']) pose[joint] = between(from[joint], to[joint], k);
  for (const more of ['chin', 'nod']) if (more in from || more in to) pose[more] = between(from[more] ?? (more === 'chin' ? 0.12 : 0), to[more] ?? (more === 'chin' ? 0.12 : 0), k);
  return pose;
}

function run(way, frame) {
  const phase = ((frame - 1) / RUN) * 2 * Math.PI;
  const bounce = Math.abs(Math.sin(phase)) * 2.6;
  const leg = (at, z) => [way * (3 + 15 * Math.cos(at)), -6.2 - Math.max(0, -Math.sin(at)) * 15, z];
  const swing = Math.cos(phase);
  return {
    ...base, hip: [0, -40 - bounce], chest: [way * 5, -62 - bounce], fr: leg(phase, -way * 4), fl: leg(phase + Math.PI, way * 4), way,
    r: way > 0 ? [25 + 2 * swing, -54 - bounce, 6] : [6 + 5 * swing, -52 - bounce, 15], l: way > 0 ? [-2 + 9 * swing, -52 - bounce, 13] : [-22 + 6 * swing, -56 - bounce, 3],
    turn: way > 0 ? 0.95 + 0.1 * swing : -0.1 + 0.12 * swing, tip: 0.3, twist: way * 0.85, stance: way * 1.1, gaze: -way * 0.35, head: way * 0.05,
  };
}

// The pose at a frame of an animation, which may lie between two steps. time counts steps, for whoever stands still.
export function pose_at(label, frame, time = 0) {
  const breath = Math.sin(time / 13);
  if (label === 'right' || label === 'left') return run(label === 'right' ? 1 : -1, frame);
  if (label === 'wait') {
    // On the toes, ready to go.
    const sway = Math.sin(time / 6), down = Math.abs(sway) * 1.2;
    return { ...READY, hip: [sway * 0.9, READY.hip[1] + down], chest: [sway * 1.2, READY.chest[1] + down], r: [5 + sway * 1.2, -47 + down, 15], l: [-4 + sway * 1.2, -52 + down, 17] };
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
