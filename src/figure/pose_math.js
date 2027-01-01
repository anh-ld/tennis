// A pose = joints for hero.js. x: racket side, y = 0: ground, z: facing. Works for both court ends.
import { clamp } from "../util.js";

export const base = {
  hip: [0, -43],
  chest: [0, -66], // middle of hips, of shoulders
  fr: [6.4, -6.2],
  fl: [-9.4, -6.2], // ankles: racket side, other
  r: [24, -62, 9],
  l: [-13, -46, 2],
  turn: 0.16, // racket hand, free hand, racket turn from upright
  tip: 0.18, // racket lean ahead
  open: 0, // strings up
  faces: 0.3, // strings to the racket side
  twist: 0, // shoulder turn to the racket side
  dip: 0, // racket shoulder drop
  head: 0, // head lean
  chin: 0.12, // face up
  nod: 0, // head down
};
export const between = (a, b, k) =>
  typeof a === "number"
    ? a + (b - a) * k
    : [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * k);
export const stance_of = ({ stance, twist }) => stance ?? twist * 0.4; // hip turn
// Share of shoulder turn the head follows, and the extra turn to look at `angle`.
export const FOLLOWS = 0.35;
// Server looks up the free arm, side-on.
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

// Value at a frame from [frame, value] points. Smooth, no overshoot (monotone cubic).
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

export const HEAD_AT = 39.6; // hand to middle of strings

export const shaft = ({ turn, tip }) => {
  const long = Math.hypot(1, tip);

  return [Math.sin(turn) / long, -Math.cos(turn) / long, tip / long];
};

// Both ends of the strings, for the swing trail.
export const strings = (pose) =>
  [22, 57].map((up) => plus(pose.r, shaft(pose), up));
