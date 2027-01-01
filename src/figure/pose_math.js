// A pose is the joints of a figure in its own frame, for src/figure/hero.js: x grows towards the racket's side, y = 0 is the ground and z
// goes the way it faces, so that one set serves both ends of the court.
import { clamp } from "../util.js";

export const base = {
  hip: [0, -43],
  chest: [0, -66], // the middle of the hips and of the shoulders
  fr: [6.4, -6.2],
  fl: [-9.4, -6.2], // the ankles, on the racket's side and on the other
  r: [24, -62, 9],
  l: [-13, -46, 2],
  turn: 0.16, // the racket hand, the free hand, and how far the racket is turned from upright
  tip: 0.18, // how far the racket leans ahead
  open: 0, // how far the strings look up
  faces: 0.3, // and to the racket's side
  twist: 0, // how far the shoulders are turned to the racket's side
  dip: 0, // how far the shoulder of the racket hangs below the other one
  head: 0, // how far the head leans
  chin: 0.12, // how far the face is lifted
  nod: 0, // how far the head hangs
};
export const between = (a, b, k) =>
  typeof a === "number"
    ? a + (b - a) * k
    : [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * k);
export const stance_of = ({ stance, twist }) => stance ?? twist * 0.4; // how far the hips are turned
// How far the head turns with the shoulders by itself, and the turn of its own that makes it look at `angle`.
export const FOLLOWS = 0.35;
// A server looks up along the free arm, side-on like the chest.
export const gaze_at = (angle, { twist }, left, label) =>
  label === "toss"
    ? twist * (1 - FOLLOWS)
    : clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1) *
        (left ? 1 : -1) -
      twist * FOLLOWS;

export function blend(from, to, k) {
  const pose = { ...to };

  for (const joint in base) pose[joint] = between(from[joint], to[joint], k);
  pose.stance = between(stance_of(from), stance_of(to), k);
  for (const more of [
    "way",
    "stride",
    "both",
    "prone",
    "grip",
    "tuck",
    "saved",
  ])
    if (from[more] || to[more])
      pose[more] = between(from[more] ?? 0, to[more] ?? 0, k);

  return pose;
}

export const plus = (a, b, k = 1) =>
  [0, 1, 2].map((i) => (a[i] ?? 0) + (b[i] ?? 0) * k);

// A value at a frame, from [frame, value] in order. The curve goes through every value without a corner, as a limb does not change its
// speed at once, and never beyond the values on both sides (a monotone cubic).
export function ramp(points, frame) {
  const next = points.findIndex(([at]) => at >= frame);

  if (next <= 0) return points.at(next)[1];
  const [from, a] = points[next - 1],
    [to, b] = points[next],
    [before, z] = points[next - 2] ?? [],
    [after, c] = points[next + 1] ?? [];
  const long = to - from,
    k = (frame - from) / long;

  const curve = (z, a, b, c) => {
    const slope = (b - a) / long;
    const bend = (other) =>
      other * slope > 0 ? (2 * other * slope) / (other + slope) : 0;
    const start =
        before === undefined ? slope : bend((a - z) / (from - before)),
      end = after === undefined ? slope : bend((c - b) / (after - to));

    return (
      a +
      (b - a) * k * k * (3 - 2 * k) +
      long * k * (1 - k) * (start * (1 - k) - end * k)
    );
  };

  return typeof a === "number"
    ? curve(z, a, b, c)
    : [0, 1, 2].map((i) =>
        curve(z?.[i] ?? 0, a[i] ?? 0, b[i] ?? 0, c?.[i] ?? 0),
      );
}

export const HEAD_AT = 39.6; // from the hand to the middle of the strings

export const shaft = ({ turn, tip }) => {
  const long = Math.hypot(1, tip);

  return [Math.sin(turn) / long, -Math.cos(turn) / long, tip / long];
};

// The two ends of the strings, for the trail of a swing.
export const strings = (pose) =>
  [22, 57].map((up) => plus(pose.r, shaft(pose), up));
