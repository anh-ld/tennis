// Celebrations after a game.
import { clamp } from "../util.js";
import { base, between, blend, plus } from "./pose_math.js";

// [frame, pose], holds the last. Bent arm: racket points at the net. leap: [first frame, last frame, height]. spin:
// body turn.
export const PROUD = {
  ...base,
  r: [23, -46, 11],
  l: [-15, -42, 4],
  turn: 0.9,
  tip: 2,
  grip: 1,
  chin: 0.25,
  happy: true,
};
const PULLED = {
  hip: [0, -36, -3],
  chest: [1, -56, 9],
  fr: [14, -6.2, -5],
  fl: [-13, -6.2, 7],
  l: [-11, -52, 21],
  r: [23, -36, 19],
  twist: 0.35,
  nod: 0.3,
};
const COCKED = {
  hip: [0, -41, -1],
  chest: [-1, -63, 3],
  fr: [14, -6.2, -5],
  fl: [-13, -6.2, 7],
  l: [-17, -80, 13],
  r: [23, -43, 13],
  twist: -0.4,
};

export const CHEERS = {
  // 3 fist pulls, holds the last.
  fist: {
    keys: [
      [1, {}],
      [5, COCKED],
      [8, PULLED],
      [13, PULLED],
      [17, COCKED],
      [20, PULLED],
      [25, PULLED],
      [29, COCKED],
      [32, PULLED],
      [44, PULLED],
      [58, { l: [-14, -68, 15] }],
    ],
  },
  // Leap, sky punch, 1 knee up, then a low fist.
  jump: {
    leap: [7, 21, 21],
    keys: [
      [1, {}],
      [
        6,
        {
          hip: [0, -31, -4],
          chest: [0, -51, 7],
          fr: [10, -6.2, -4],
          fl: [-10, -6.2, 5],
          l: [-17, -36, -5],
          r: [23, -31, 16],
          nod: 0.2,
        },
      ],
      [
        11,
        {
          chest: [-1, -67, 0],
          fr: [9, -8, -12],
          fl: [-8, -25, 13],
          l: [-23, -97, 3],
          r: [26, -48, 9],
          twist: -0.45,
          chin: 0.45,
        },
      ],
      [
        17,
        {
          chest: [-1, -67, 0],
          fr: [9, -8, -9],
          fl: [-8, -18, 11],
          l: [-23, -95, 3],
          r: [26, -47, 9],
          twist: -0.4,
          chin: 0.4,
        },
      ],
      [23, { ...PULLED, hip: [0, -31, -3], chest: [0, -51, 9] }],
      [30, COCKED],
      [33, PULLED],
      [46, PULLED],
      [60, { l: [-14, -68, 15] }],
    ],
  },
  // Deep bow, racket raised.
  bow: {
    keys: [
      [1, {}],
      [12, { l: [-33, -66, 6], r: [31, -53, 12], chin: 0.4 }],
      [
        26,
        {
          hip: [0, -42, -6],
          chest: [0, -56, 13],
          l: [-4, -49, 21],
          r: [25, -36, 20],
          nod: 1,
        },
      ],
      [
        38,
        {
          hip: [0, -42, -6],
          chest: [0, -56, 13],
          l: [-4, -49, 21],
          r: [25, -36, 20],
          nod: 1,
        },
      ],
      [54, { r: [20, -88, 12], chin: 0.45 }],
    ],
  },
  // Finger to temple, then sky.
  point: {
    keys: [
      [1, {}],
      [9, { l: [-17, -87, 7], twist: -0.25, chin: 0 }],
      [34, { l: [-17, -87, 7], twist: -0.25, chin: 0.1, head: 0.08 }],
      [46, { l: [-22, -97, 3], twist: -0.1, chin: 0.6 }],
    ],
  },
  // 1 turn and a wave.
  spin: {
    wave: 40,
    keys: [
      [1, { spin: 0 }],
      [
        8,
        {
          spin: -0.35,
          hip: [0, -39],
          chest: [0, -61, 2],
          l: [-22, -60, 12],
          r: [23, -42, 12],
          twist: 0.4,
        },
      ],
      [
        28,
        {
          spin: 2 * Math.PI,
          hip: [0, -44],
          chest: [0, -67],
          fr: [5, -6.2, 0],
          fl: [-5, -6.2, 0],
          l: [-20, -96, 4],
          r: [27, -49, 12],
          chin: 0.35,
        },
      ],
      [38, { spin: 2 * Math.PI, l: [-20, -97, 8], chin: 0.3 }],
    ],
  },
  // Crouch, then both fists up and a roar.
  roar: {
    keys: [
      [1, {}],
      [
        9,
        {
          hip: [0, -34, -3],
          chest: [0, -54, 10],
          fr: [12, -6.2],
          fl: [-12, -6.2],
          l: [-8, -47, 21],
          r: [22, -36, 19],
          nod: 0.8,
        },
      ],
      [
        14,
        {
          hip: [0, -37, 2],
          chest: [0, -59, -2],
          fr: [17, -6.2],
          fl: [-17, -6.2],
          l: [-28, -56, 12],
          r: [26, -50, 14],
          chin: 0.6,
        },
      ],
      [
        40,
        {
          hip: [0, -38, 2],
          chest: [0, -60, -1],
          fr: [17, -6.2],
          fl: [-17, -6.2],
          l: [-28, -54, 12],
          r: [26, -49, 14],
          chin: 0.5,
        },
      ],
      [54, { l: [-14, -68, 15] }],
    ],
  },
  // Nothing happened: look round, nod.
  still: {
    keys: [
      [1, { happy: false }],
      [16, { happy: false, twist: 0.25, chin: 0.1 }],
      [32, { happy: false, twist: -0.2, chin: 0.1 }],
      [44, { happy: false, nod: 0.35 }],
      [54, { happy: false, chin: 0.12 }],
    ],
  },
};

export function cheer({ keys, leap, wave = Infinity }, frame, time) {
  const next = keys.findIndex(([at]) => at >= frame),
    [[from, a], [to, b]] =
      next <= 0 ? [keys.at(next), keys.at(next)] : [keys[next - 1], keys[next]];
  const part = to > from ? (frame - from) / (to - from) : 0,
    k = part * part * (3 - 2 * part),
    breath = 0.8 * Math.sin(time / 13);
  const pose = blend({ ...PROUD, ...a }, { ...PROUD, ...b }, k);

  pose.spin = between(a.spin ?? 0, b.spin ?? 0, k);
  let up = 0;

  if (leap) {
    const [start, end, high] = leap,
      way = clamp((frame - start) / (end - start), 0, 1);

    up = 4 * high * way * (1 - way);
  }

  for (const joint of ["hip", "chest", "fr", "fl", "r", "l"])
    pose[joint] = plus(pose[joint], [
      0,
      -up - (joint[0] === "f" || joint === "hip" ? 0 : breath),
    ]);
  if (frame > wave)
    pose.l = plus(pose.l, [6 * Math.sin((frame - wave) / 5), 0]);

  return pose;
}
